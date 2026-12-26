import { createError } from 'h3'
import {
  FieldValue,
  type CollectionReference,
  type DocumentReference,
  type DocumentSnapshot,
  type Firestore,
  type Transaction,
} from 'firebase-admin/firestore'
import { planHasFeature } from '~/types/subscription'
import {
  TRANSFER_MAX_LINES,
  normalizeTransferStatus,
  type TransferAction,
  type TransferApprovalFields,
  type TransferLine,
  type TransferStatus,
} from '~/types/transfers'
import { normalizeReason } from '~/utils/approval-decision'
import { MAX_FOLDER_DEPTH } from '~/utils/transfer-route'
import { sanitizeActivityDetails, type ActivityDetails } from '~/utils/activity-details'
import { decideTransferAction, isTransferAction, type TransferActor } from '~/utils/transfer-policy'
import { enforce } from '~/server/utils/approvals/enforce'
import { assertId, resolveStoreActor, type StoreActor } from '~/server/utils/sales/actor'
import { notifyTransferChange } from './notify'

export interface TransferActionInput {
  ownerUserId: unknown
  transferId: unknown
  action: unknown
  reason?: unknown
  carrier?: unknown
  trackingNumber?: unknown
}

export interface TransferActionResult {
  status: TransferStatus
  moved: number
  skipped: string[]
}

interface StoredTransfer extends TransferApprovalFields {
  folderId: string
  destinationFolderId: string
  hasSerialNumbers: boolean
  items: TransferLine[]
  sourceStoreName?: string
  destinationStoreName?: string
}

function conflict(message: string): never {
  throw createError({ statusCode: 409, message })
}

function readTransfer(snap: DocumentSnapshot): StoredTransfer {
  const data = snap.data()
  if (!data) throw createError({ statusCode: 404, message: 'Transfer not found' })
  return {
    status: normalizeTransferStatus(data.status),
    sourceStoreId: String(data.sourceStoreId ?? data.fromStoreId ?? ''),
    destinationStoreId: String(data.destinationStoreId ?? data.toStoreId ?? ''),
    createdBy: String(data.createdBy ?? ''),
    folderId: String(data.folderId ?? ''),
    destinationFolderId: String(data.destinationFolderId ?? ''),
    hasSerialNumbers: data.hasSerialNumbers === true,
    items: Array.isArray(data.items) ? (data.items as TransferLine[]) : [],
    sourceStoreName: typeof data.sourceStoreName === 'string' ? data.sourceStoreName : undefined,
    destinationStoreName:
      typeof data.destinationStoreName === 'string' ? data.destinationStoreName : undefined,
  }
}

/** The caller as seen by one branch, or null when they are not an active member there. */
async function actorIn(
  db: Firestore,
  uid: string,
  ownerId: string,
  storeId: string
): Promise<StoreActor | null> {
  if (!storeId) return null
  try {
    return await resolveStoreActor(db, uid, ownerId, storeId)
  } catch (err) {
    if ((err as { statusCode?: number }).statusCode === 404) return null
    throw err
  }
}

/** Resolves the caller against both branches; someone in neither gets 404, like any foreign id. */
async function resolveTransferActor(
  db: Firestore,
  uid: string,
  ownerId: string,
  transfer: StoredTransfer
): Promise<{
  actor: TransferActor
  plan: StoreActor['plan']
  planTerms: StoreActor['planTerms']
  displayName: string
}> {
  const [source, destination] = await Promise.all([
    actorIn(db, uid, ownerId, transfer.sourceStoreId),
    actorIn(db, uid, ownerId, transfer.destinationStoreId),
  ])
  const any = destination ?? source
  if (!any) throw createError({ statusCode: 404, message: 'Not found' })
  return {
    plan: any.plan,
    planTerms: any.planTerms,
    displayName: any.displayName,
    actor: {
      uid,
      isOwner: any.isOwner,
      isDestinationAdmin: destination?.isAdmin === true,
      isSourceMember: !any.isOwner && source !== null,
      canManageTransfers:
        any.isOwner ||
        source?.permissions.multiStoreSync.edit === true ||
        destination?.permissions.multiStoreSync.edit === true,
    },
  }
}

/** Strips fields that describe the source copy rather than the stock itself. */
function portableItemData(data: Record<string, unknown>): Record<string, unknown> {
  const {
    id: _id,
    createdBy: _createdBy,
    createdAt: _createdAt,
    updatedAt: _updatedAt,
    dateOut: _dateOut,
    isTransferred: _isTransferred,
    transferredTo: _transferredTo,
    transferredFrom: _transferredFrom,
    transferredFromFolder: _transferredFromFolder,
    transferredAt: _transferredAt,
    receivedBy: _receivedBy,
    receivedByName: _receivedByName,
    dateIn: _dateIn,
    DateIn: _DateIn,
    originalDateIn: _originalDateIn,
    transferId: _transferId,
    ...rest
  } = data
  return rest
}

const quantityOf = (data: Record<string, unknown> | undefined): number =>
  Number(data?.quantity ?? data?.Quantity ?? 0) || 0

const lineName = (line: TransferLine, data?: Record<string, unknown>) =>
  String(data?.name || data?.itemName || line.itemName || 'An item').slice(0, 120)

/** Category names from the top level down to `folderId`, read inside the transaction. */
async function readFolderPath(
  tx: Transaction,
  folders: CollectionReference,
  folderId: string
): Promise<string[]> {
  const names: string[] = []
  const seen = new Set<string>()
  let id = folderId
  while (id && names.length < MAX_FOLDER_DEPTH && !seen.has(id)) {
    seen.add(id)
    const snap = await tx.get(folders.doc(id))
    const data = snap.data()
    if (!data) break
    names.unshift(
      String(data.name || '')
        .trim()
        .slice(0, 120) || 'Unnamed category'
    )
    id = typeof data.parentId === 'string' ? data.parentId : ''
  }
  return names
}

async function readStoreName(tx: Transaction, store: DocumentReference): Promise<string> {
  const data = (await tx.get(store)).data()
  return String(data?.name || data?.branchName || '')
    .trim()
    .slice(0, 120)
}

/**
 * Moves the transfer's stock into the receiving branch in one transaction: every line either
 * moves or is reported as skipped, and the transfer's status changes with it. Lines that can no
 * longer move (sold, lent out, short) are skipped and the transfer ends `partial`; if none can
 * move nothing is written and the admin is told to reject it instead.
 */
async function receiveStock(
  tx: Transaction,
  ctx: {
    owner: DocumentReference
    transferRef: DocumentReference
    transfer: StoredTransfer
    actorUid: string
    actorName: string
  }
): Promise<TransferActionResult> {
  const { owner, transfer } = ctx
  const lines = transfer.items.filter((l) => /^[\w-]{1,128}$/.test(String(l?.itemId ?? '')))
  if (lines.length === 0) conflict('This transfer has no items to receive.')
  if (lines.length > TRANSFER_MAX_LINES) {
    conflict(`A transfer can carry at most ${TRANSFER_MAX_LINES} items. Split it and try again.`)
  }

  const sourceItems = owner
    .collection('stores')
    .doc(transfer.sourceStoreId)
    .collection('inventoryItems')
  const destStore = owner.collection('stores').doc(transfer.destinationStoreId)
  const destItems = destStore.collection('inventoryItems')

  // Reads first: Firestore transactions refuse reads after writes.
  const destFolder = await tx.get(
    destStore.collection('inventoryFolders').doc(transfer.destinationFolderId || '-')
  )
  if (!destFolder.exists) {
    conflict(
      'The destination category no longer exists. Reject this transfer and request it again.'
    )
  }
  const sourceStore = owner.collection('stores').doc(transfer.sourceStoreId)
  // The route as it stands when the stock lands, for the audit trail.
  const [sourceFolderPath, destinationFolderPath, sourceStoreName, destinationStoreName] =
    await Promise.all([
      readFolderPath(tx, sourceStore.collection('inventoryFolders'), transfer.folderId),
      readFolderPath(tx, destStore.collection('inventoryFolders'), transfer.destinationFolderId),
      readStoreName(tx, sourceStore),
      readStoreName(tx, destStore),
    ])
  const sourceSnaps = await tx.getAll(...lines.map((l) => sourceItems.doc(l.itemId)))
  const bulkNames = transfer.hasSerialNumbers
    ? []
    : [
        ...new Set(
          sourceSnaps.map((s) => String(s.data()?.name || s.data()?.itemName || '')).filter(Boolean)
        ),
      ]
  const existingByName = new Map<string, DocumentSnapshot>()
  for (const name of bulkNames) {
    const match = await tx.get(
      destItems
        .where('folderId', '==', transfer.destinationFolderId)
        .where('name', '==', name)
        .limit(1)
    )
    if (match.docs[0]) existingByName.set(name, match.docs[0])
  }

  const now = FieldValue.serverTimestamp()
  const provenance = {
    storeId: transfer.destinationStoreId,
    folderId: transfer.destinationFolderId,
    transferredFrom: transfer.sourceStoreId,
    transferredFromFolder: transfer.folderId,
    transferId: ctx.transferRef.id,
    transferredAt: now,
    updatedAt: now,
  }
  // Items belong to the store owner (owner reads filter on createdBy); keep who received them.
  const receivedStamp = {
    createdBy: owner.id,
    receivedBy: ctx.actorUid,
    receivedByName: ctx.actorName,
  }
  const moved: TransferLine[] = []
  const skipped: string[] = []
  const skip = (message: string): void => {
    skipped.push(message)
  }
  // Bulk lines that land on the same destination row add up instead of overwriting each other.
  const bulkTargets = new Map<
    string,
    { ref: DocumentReference; base: number; add: number; create?: Record<string, unknown> }
  >()

  lines.forEach((line, index) => {
    const snap = sourceSnaps[index]!
    const data = snap.data()
    const name = lineName(line, data)
    if (!data) return skip(`${name} is no longer in the sending branch`)
    if (data.dateOut) return skip(`${name} has been sold`)
    if (String(data.sellerLoanOutId ?? '').trim()) return skip(`${name} is out on a stock loan`)
    if (String(data.pendingSaleReceiptId ?? '').trim()) return skip(`${name} is held on an order`)
    if (String(data.inspectionHoldId ?? '').trim()) return skip(`${name} is waiting for inspection`)

    const quantity = Math.max(1, Math.floor(Number(line.quantity) || 1))
    if (transfer.hasSerialNumbers) {
      const ref = destItems.doc()
      tx.create(ref, {
        ...portableItemData(data),
        ...provenance,
        id: ref.id,
        // Enters this branch today; the sender's entry date is kept for reference.
        dateIn: now,
        originalDateIn: data.dateIn ?? data.DateIn ?? null,
        ...receivedStamp,
        createdAt: now,
      })
      tx.delete(snap.ref)
      moved.push({ ...line, itemName: name, quantity: 1 })
      return
    }

    const available = quantityOf(data)
    if (available < quantity) return skip(`${name}: only ${available} left to send`)
    if (available - quantity <= 0) tx.delete(snap.ref)
    else
      tx.update(snap.ref, {
        quantity: available - quantity,
        Quantity: available - quantity,
        updatedAt: now,
      })

    const key = String(data.name || data.itemName || snap.id)
    const target = bulkTargets.get(key)
    if (target) target.add += quantity
    else {
      const existing = existingByName.get(String(data.name || data.itemName || ''))
      bulkTargets.set(
        key,
        existing
          ? { ref: existing.ref, base: quantityOf(existing.data()), add: quantity }
          : {
              ref: destItems.doc(),
              base: 0,
              add: quantity,
              create: {
                ...portableItemData(data),
                dateIn: now,
                originalDateIn: data.dateIn ?? data.DateIn ?? null,
              },
            }
      )
    }
    moved.push({ ...line, itemName: name, quantity })
  })

  if (moved.length === 0) {
    conflict(`Nothing in this transfer can be received: ${skipped.join('; ')}. Reject it instead.`)
  }

  for (const t of bulkTargets.values()) {
    const qty = t.base + t.add
    if (t.create) {
      tx.create(t.ref, {
        ...t.create,
        ...provenance,
        id: t.ref.id,
        quantity: qty,
        Quantity: qty,
        ...receivedStamp,
        createdAt: now,
      })
    } else {
      tx.update(t.ref, { quantity: qty, Quantity: qty, transferredAt: now, updatedAt: now })
    }
  }

  const status: TransferStatus = skipped.length ? 'partial' : 'completed'
  tx.update(ctx.transferRef, {
    status,
    items: moved,
    itemsCount: moved.length,
    ...(skipped.length && { skippedItems: skipped.slice(0, 50) }),
    receivedAt: now,
    receivedBy: ctx.actorUid,
    receivedByName: ctx.actorName,
    sourceFolderPath,
    destinationFolderPath,
    ...(sourceStoreName && { sourceStoreName }),
    ...(destinationStoreName && { destinationStoreName }),
    // Older screens read these names.
    completedAt: now,
    completedBy: ctx.actorUid,
  })
  return { status, moved: moved.length, skipped }
}

/**
 * Runs one workflow action on a transfer. The decision is made from the transfer as read inside
 * the transaction, so two admins acting at once cannot both succeed.
 */
export async function runTransferAction(
  db: Firestore,
  uid: string,
  input: TransferActionInput
): Promise<TransferActionResult> {
  const ownerId = assertId(input.ownerUserId, 'ownerUserId')
  const transferId = assertId(input.transferId, 'transferId')
  if (!isTransferAction(input.action)) {
    throw createError({ statusCode: 400, message: 'Unknown transfer action' })
  }
  const action: TransferAction = input.action
  const reason = normalizeReason(input.reason)

  const owner = db.collection('users').doc(ownerId)
  const transferRef = owner.collection('storeTransfers').doc(transferId)
  const before = readTransfer(await transferRef.get())
  // Names are saved with each decision so the record says who approved it, even after renames.
  const { actor, plan, planTerms, displayName } = await resolveTransferActor(
    db,
    uid,
    ownerId,
    before
  )
  if (!planHasFeature(plan, 'multi_store_sync', planTerms)) {
    throw createError({
      statusCode: 403,
      message: 'Transfers between branches need the Enterprise plan.',
    })
  }

  const result = await db.runTransaction(async (tx) => {
    const transfer = readTransfer(await tx.get(transferRef))
    if (
      transfer.sourceStoreId !== before.sourceStoreId ||
      transfer.destinationStoreId !== before.destinationStoreId
    ) {
      conflict('This transfer changed while you were looking at it. Refresh and try again.')
    }
    const decision = decideTransferAction(transfer, action, actor, reason)
    enforce(decision)

    const now = FieldValue.serverTimestamp()
    switch (action) {
      case 'receive':
        return receiveStock(tx, {
          owner,
          transferRef,
          transfer,
          actorUid: uid,
          actorName: displayName,
        })
      case 'dispatch':
        tx.update(transferRef, {
          status: decision.to,
          // `approved*` kept for screens and reports that predate the receiving step.
          dispatchedAt: now,
          dispatchedBy: uid,
          dispatchedByName: displayName,
          approvedAt: now,
          approvedBy: uid,
        })
        break
      case 'reject':
        tx.update(transferRef, {
          status: decision.to,
          rejectedAt: now,
          rejectedBy: uid,
          rejectedByName: displayName,
          rejectionReason: reason,
        })
        break
      case 'cancel':
        tx.update(transferRef, {
          status: decision.to,
          cancelledAt: now,
          cancelledBy: uid,
          cancelledByName: displayName,
        })
        break
      case 'track':
        tx.update(transferRef, {
          carrier:
            String(input.carrier ?? '')
              .trim()
              .slice(0, 80) || null,
          trackingNumber:
            String(input.trackingNumber ?? '')
              .trim()
              .slice(0, 80) || null,
        })
        return { status: transfer.status, moved: 0, skipped: [] }
    }
    return { status: decision.to ?? transfer.status, moved: 0, skipped: [] }
  })

  await notifyTransferChange(db, {
    ownerId,
    transferId,
    actorUid: uid,
    actorName: displayName,
    action,
    transfer: before,
    reason,
    result,
  })
  if (planHasFeature(plan, 'activity_logs')) {
    await logTransferActivity(db, { owner, transferId, uid, displayName, action, result })
  }
  return result
}

/** "TR-7F3K2A", the short reference both branches see. */
function transferRefLabel(transferId: string): string {
  return `TR-${transferId
    .replace(/[^a-z0-9]/gi, '')
    .slice(-6)
    .toUpperCase()}`
}

const TRANSFER_VERB: Record<TransferAction, string> = {
  dispatch: 'Dispatched',
  receive: 'Received',
  reject: 'Rejected',
  cancel: 'Cancelled',
  track: 'Updated tracking on',
}

/**
 * One Activity entry in each branch for a transfer action, with the full route, the items and
 * who did it. Read after the change committed so it shows the final state. Never throws: the
 * transfer itself has already gone through.
 */
async function logTransferActivity(
  db: Firestore,
  input: {
    owner: DocumentReference
    transferId: string
    uid: string
    displayName: string
    action: TransferAction
    result: TransferActionResult
  }
): Promise<void> {
  try {
    const snap = await input.owner.collection('storeTransfers').doc(input.transferId).get()
    const t = snap.data()
    if (!t) return
    const ref = transferRefLabel(input.transferId)
    const sourceStoreId = String(t.sourceStoreId ?? t.fromStoreId ?? '')
    const destinationStoreId = String(t.destinationStoreId ?? t.toStoreId ?? '')
    const from = String(t.sourceStoreName || 'another branch')
    const to = String(t.destinationStoreName || 'another branch')
    const paths = (raw: unknown) =>
      Array.isArray(raw) ? raw.map((n) => String(n ?? '')).filter(Boolean) : []
    const items = (Array.isArray(t.items) ? t.items : []) as Array<Record<string, unknown>>
    const units = items.reduce((n, l) => n + (Number(l.quantity) || 1), 0)
    const verb = TRANSFER_VERB[input.action]
    const entityName = `${verb} transfer ${ref}: ${from} → ${to}${
      input.action === 'receive' ? `, ${input.result.moved} line(s) moved` : ''
    }`.slice(0, 300)
    const details: ActivityDetails = {
      facts: [
        { label: 'Transfer', value: ref },
        { label: 'Status', value: String(t.status || input.result.status).replace(/_/g, ' ') },
        { label: 'Units', value: units },
        ...(t.carrier ? [{ label: 'Carrier', value: String(t.carrier) }] : []),
        ...(t.trackingNumber
          ? [{ label: 'Tracking number', value: String(t.trackingNumber) }]
          : []),
        ...(t.rejectionReason
          ? [{ label: 'Reason', value: String(t.rejectionReason), tone: 'bad' as const }]
          : []),
        ...(input.result.skipped.length
          ? [
              {
                label: 'Not moved',
                value: input.result.skipped.join('; '),
                tone: 'warn' as const,
              },
            ]
          : []),
        ...(t.notes ? [{ label: 'Notes', value: String(t.notes) }] : []),
      ],
      route: {
        from: { branch: from, path: paths(t.sourceFolderPath) },
        to: { branch: to, path: paths(t.destinationFolderPath) },
      },
      linesLabel: input.action === 'receive' ? 'Items received' : 'Items in transfer',
      lines: items.map((l) => {
        const detail = (l.details ?? {}) as Record<string, unknown>
        const meta = [
          l.serialNumber ? `SN ${l.serialNumber}` : '',
          ...Object.entries(detail)
            .filter(([k]) => !/serial/i.test(k))
            .slice(0, 3)
            .map(([k, v]) => `${k} ${v}`),
        ]
          .filter(Boolean)
          .join(' · ')
        return {
          name: String(l.itemName || 'Item'),
          ...(meta && { meta }),
          qty: Number(l.quantity) || 1,
        }
      }),
      link: { label: 'View transfer', path: '/multi-store-sync?tab=history' },
    }
    const clean = sanitizeActivityDetails(details)
    const batch = db.batch()
    for (const storeId of new Set([sourceStoreId, destinationStoreId].filter(Boolean))) {
      const arriving = input.action === 'receive' && storeId === destinationStoreId
      batch.create(input.owner.collection('stores').doc(storeId).collection('activityLogs').doc(), {
        userId: input.uid,
        userDisplayName: input.displayName,
        action: arriving ? 'created' : 'updated',
        entityType: 'transfer',
        entityId: input.transferId,
        entityName,
        storeId,
        source: 'server',
        ...(clean && { details: clean }),
        createdAt: FieldValue.serverTimestamp(),
      })
    }
    await batch.commit()
  } catch (err) {
    console.error('[transfers] activity log failed', err instanceof Error ? err.message : err)
  }
}
