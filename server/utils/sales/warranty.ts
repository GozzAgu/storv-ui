import { createError } from 'h3'
import {
  Timestamp,
  type DocumentReference,
  type DocumentSnapshot,
  type Transaction,
} from 'firebase-admin/firestore'
import {
  resolveWarrantySettings,
  serialKey,
  warrantyStatus,
  warrantyTermFor,
  type WarrantyMatch,
} from '~/utils/warranty'
import type { StoreActor } from './actor'

const MAX_FOLDER_DEPTH = 10
const FOLDER_ID = /^[\w-]{1,128}$/

type Line = Record<string, unknown>

/** Puts the warranty each line is sold with onto it. Safe to call after writes have started. */
export type WarrantyStamper = <T extends Line>(line: T, item?: Record<string, unknown>) => T

/**
 * Reads the owner's warranty lengths and the categories being sold (with their parents), inside
 * the sale's transaction and before any write. Costs no extra category reads while it is off.
 */
export async function planWarranty(
  tx: Transaction,
  store: DocumentReference,
  folderIds: Iterable<string>,
  known: {
    owner?: DocumentSnapshot
    folders?: Map<string, { name?: unknown; parentId?: unknown } | undefined>
  } = {}
): Promise<WarrantyStamper> {
  const owner = known.owner ?? (await tx.get(store.parent.parent!))
  const settings = resolveWarrantySettings(owner.data()?.storeDetails?.settings?.warranty)
  if (!settings.enabled) return (line) => line

  const folders = new Map<string, { name: string; parentId: string }>()
  let next = [...new Set(folderIds)]
  for (let depth = 0; depth < MAX_FOLDER_DEPTH && next.length; depth++) {
    const wanted = next.filter((id) => FOLDER_ID.test(id) && !folders.has(id))
    const missing = wanted.filter((id) => !known.folders?.get(id))
    const snaps = missing.length
      ? await tx.getAll(...missing.map((id) => store.collection('inventoryFolders').doc(id)))
      : []
    const loaded = new Map(snaps.map((s) => [s.id, s.data()]))
    for (const id of wanted) {
      const data = known.folders?.get(id) ?? loaded.get(id)
      folders.set(id, {
        name: String(data?.name ?? ''),
        parentId: typeof data?.parentId === 'string' ? data.parentId : '',
      })
    }
    next = [...new Set(wanted.map((id) => folders.get(id)!.parentId).filter(Boolean))]
  }

  return (line, item) => {
    const names: string[] = []
    const seen = new Set<string>()
    let id = String(line.folderId ?? item?.folderId ?? '')
    while (id && !seen.has(id) && folders.has(id)) {
      seen.add(id)
      names.push(folders.get(id)!.name)
      id = folders.get(id)!.parentId
    }
    const warranty = warrantyTermFor(settings, item, names)
    return warranty ? { ...line, warranty } : line
  }
}

/** The serials on a sale, stored on the receipt so one can be found by its serial number. */
export function receiptSerialKeys(lines: Line[]): { serialKeys?: string[] } {
  const keys = [...new Set(lines.map((l) => serialKey(l.serialNo)).filter(Boolean))]
  return keys.length ? { serialKeys: keys } : {}
}

const asDate = (value: unknown): Date | null =>
  value instanceof Timestamp ? value.toDate() : value instanceof Date ? value : null

const linesOf = (value: unknown): Line[] => (Array.isArray(value) ? (value as Line[]) : [])

/**
 * The latest sale of a serial number at the actor's branch, and whether it is still covered. Any
 * active member may check: it returns only what the person at the counter needs.
 */
export async function findWarranty(
  actor: StoreActor,
  serialRaw: unknown,
  now = new Date()
): Promise<WarrantyMatch | null> {
  const typed = typeof serialRaw === 'string' ? serialRaw.trim() : ''
  const key = serialKey(typed)
  if (key.length < 3 || key.length > 100) {
    throw createError({ statusCode: 400, message: 'Enter the full serial number' })
  }

  const receipts = actor.store.collection('receipts')
  // Sales from before serials were kept on the receipt are found through the unit itself.
  const [direct, units] = await Promise.all([
    receipts.where('serialKeys', 'array-contains', key).limit(20).get(),
    actor.store
      .collection('inventoryItems')
      .where('serialNo', 'in', [...new Set([typed, key, key.toLowerCase()])])
      .limit(5)
      .get(),
  ])
  const found = new Map<string, DocumentSnapshot>(direct.docs.map((d) => [d.id, d]))
  const olderIds = units.docs
    .map((d) => String(d.data().soldReceiptId ?? ''))
    .filter((id) => FOLDER_ID.test(id) && !found.has(id))
  for (const snap of await Promise.all(olderIds.map((id) => receipts.doc(id).get()))) {
    if (snap.exists) found.set(snap.id, snap)
  }

  const matches = [...found.values()].flatMap((snap) => {
    const receipt = snap.data() ?? {}
    const has = (line: Line) => serialKey(line.serialNo) === key
    const kept = linesOf(receipt.items).find(has)
    const line =
      kept ?? [...linesOf(receipt.refundedItems), ...linesOf(receipt.withdrawnItems)].find(has)
    const date = asDate(receipt.date)
    if (!line || !date) return []
    const status = kept ? String(receipt.status ?? '') : 'refunded'
    return [
      {
        ...warrantyStatus(
          line.warranty,
          { status, date, completedAt: asDate(receipt.completedAt) },
          now
        ),
        receiptId: snap.id,
        receiptNumber: String(receipt.receiptNumber ?? ''),
        itemName: String(line.itemName ?? 'Item'),
        serialNo: String(line.serialNo ?? typed),
        customerName: String(receipt.customerName ?? ''),
        soldAt: date.toISOString(),
      },
    ]
  })
  // A unit that was returned and sold again is answered by the sale that still stands.
  matches.sort(
    (a, b) =>
      Number(a.state === 'returned') - Number(b.state === 'returned') ||
      b.soldAt.localeCompare(a.soldAt)
  )
  return matches[0] ?? null
}
