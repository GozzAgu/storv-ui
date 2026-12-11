import { createError } from 'h3'
import { WITHDRAW_WINDOW_MS } from '~/utils/sale-corrections'
import {
  FieldValue,
  Timestamp,
  type DocumentReference,
  type DocumentSnapshot,
  type Firestore,
} from 'firebase-admin/firestore'
import type { InventoryFolder } from '~/stores/inventory'
import { planHasFeature } from '~/types/subscription'
import { resolveBulkStockFieldAndValueFromMap } from '~/utils/inventory-bulk-quantity'
import { roundMoney } from '~/utils/receipt-balance'
import { folderHasSerialNumbers } from '~/utils/receipt-multi-folder'
import { syncLoyaltyBestEffort } from '~/server/utils/loyalty/sync'
import { STOCK_REMOVALS_COLLECTION } from '~/server/utils/stock-removals'
import { assertId, forbid, type StoreActor } from './actor'
import { cleanEditReason } from './edit'
import { logSaleActivity, notifyStore, receiptActivityFacts, receiptActivityLink } from './records'
import { clearSoldPriceStamp } from './sold-price'

/**
 * Withdrawing a sale that was marked sold by mistake. Different from a refund: nothing was really
 * sold, so it doesn't count as a refund in reports. The chosen lines (or all of them) go back into
 * stock where they came from, in the same transaction:
 *  - a serial unit (phone, laptop) is available again, with its sold price cleared;
 *  - a bulk row (chargers, cases) gets its count back, in the category's own stock field;
 *  - a product deleted since the sale is put back from the copy kept when it was deleted.
 *
 * A whole withdrawal leaves the sale as `cancelled` with `withdrawn: true` (so every report leaves
 * it out, and it shows as "Withdrawn"). A partial one moves the lines to `withdrawnItems` and
 * works out the new total. Money already taken is never rewritten: when the customer paid, the
 * amount to give back is kept as a negative `correctionDue` until someone settles it.
 */

export { WITHDRAW_WINDOW_MS }

function conflict(message: string, code: string): never {
  throw createError({ statusCode: 409, message, data: { code } })
}

function bad(message: string, code = 'INVALID_INPUT'): never {
  throw createError({ statusCode: 400, message, data: { code } })
}

export function canWithdrawSales(actor: StoreActor): boolean {
  return actor.isOwner || actor.permissions.receipts.withdraw === true
}

function saleTime(receipt: Record<string, unknown>): number {
  for (const key of ['date', 'createdAt']) {
    const v = receipt[key] as { toMillis?: () => number } | Date | string | undefined
    if (v && typeof (v as { toMillis?: () => number }).toMillis === 'function') {
      return (v as { toMillis: () => number }).toMillis()
    }
    if (v instanceof Date) return v.getTime()
    if (typeof v === 'string' && !Number.isNaN(Date.parse(v))) return Date.parse(v)
  }
  return 0
}

const lineQty = (line: Record<string, unknown>) =>
  Math.max(1, Math.floor(Number(line.quantity) || 1))
const lineName = (line: Record<string, unknown>) => String(line.itemName || 'A product')

/** Which lines to withdraw: the given positions, or every line when none are given. */
export function pickWithdrawLines(itemCount: number, raw: unknown): number[] {
  if (raw === undefined || raw === null || (Array.isArray(raw) && raw.length === 0)) {
    return Array.from({ length: itemCount }, (_, i) => i)
  }
  if (!Array.isArray(raw)) bad('Choose the items to withdraw')
  const picked = new Set<number>()
  for (const v of raw) {
    const i = Number(v)
    if (!Number.isInteger(i) || i < 0 || i >= itemCount) bad('That item is not on this sale')
    picked.add(i)
  }
  return [...picked].sort((a, b) => a - b)
}

/** Fields that only describe a sold unit; a unit going back on sale drops them. */
const SOLD_FIELDS = [
  'dateOut',
  'soldPrice',
  'soldReceiptId',
  'listPriceAtSale',
  'priceChangedBy',
  'priceChangedByName',
  'pendingSaleReceiptId',
  'pendingSaleAt',
]

interface RemovalCopy {
  ref: DocumentReference
  snapshot: Record<string, unknown>
}

export async function withdrawSale(
  db: Firestore,
  actor: StoreActor,
  input: { receiptId: unknown; reason: unknown; lineIndexes?: unknown; moneyTaken?: unknown },
  now = Date.now()
): Promise<{ status: 'withdrawn' | 'partly_withdrawn'; returned: number; refundDue: number }> {
  if (!canWithdrawSales(actor)) forbid('You don’t have permission to withdraw sales.')
  const receiptId = assertId(input.receiptId, 'receiptId')
  const reason = cleanEditReason(input.reason)
  if (typeof input.moneyTaken !== 'boolean') bad('Say whether the customer paid for these items')
  const moneyTaken = input.moneyTaken
  const ref = actor.store.collection('receipts').doc(receiptId)

  const result = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    if (!snap.exists) throw createError({ statusCode: 404, message: 'Receipt not found' })
    const receipt = snap.data() ?? {}

    if (receipt.paymentsV2 === true || receipt.paymentSummary) {
      conflict(
        'This sale is paid through Payments. Refund it from its Payments section instead.',
        'USE_PAYMENTS_V2'
      )
    }
    if (receipt.status === 'balance_due') {
      conflict(
        'This order isn’t paid yet. Cancel it instead; that puts its items back.',
        'USE_CANCEL'
      )
    }
    if (receipt.status !== 'completed') {
      conflict('Only completed sales can be withdrawn.', 'NOT_WITHDRAWABLE')
    }
    if (receipt.isSwapIn) {
      conflict(
        'This sale includes a trade-in. Refund it instead, so the trade-in is handled too.',
        'HAS_TRADE_IN'
      )
    }
    if (receipt.tradeLoanId) {
      conflict('This sale is part of a partner loan and can’t be withdrawn here.', 'PARTNER_LOAN')
    }
    if (receipt.source === 'stock_loan') {
      conflict(
        'This sale was recorded from a stock loan. Use Undo sold on the loan in Stock lent out instead.',
        'STOCK_LOAN_SALE'
      )
    }
    if ((Number(receipt.refundedAmount) || 0) > 0) {
      conflict(
        'Some items on this sale were already refunded. Refund the rest instead.',
        'HAS_REFUND'
      )
    }
    if (!actor.isOwner && now - saleTime(receipt) > WITHDRAW_WINDOW_MS) {
      forbid(
        'Sales older than 24 hours can only be withdrawn by the owner.',
        'WITHDRAW_WINDOW_PASSED'
      )
    }

    const items = (Array.isArray(receipt.items) ? receipt.items : []) as Record<string, unknown>[]
    if (items.length === 0) conflict('This sale has no items to withdraw.', 'NO_ITEMS')
    const picked = pickWithdrawLines(items.length, input.lineIndexes)
    const pickedSet = new Set(picked)
    const lines = picked.map((i) => items[i]!)
    const whole = picked.length === items.length

    // ---- reads (all before any write)
    const itemIds = [...new Set(lines.map((l) => String(l.itemId || '')))]
    for (const id of itemIds) assertId(id, 'itemId')
    const itemSnaps = await tx.getAll(
      ...itemIds.map((id) => actor.store.collection('inventoryItems').doc(id))
    )
    const byId = new Map(itemSnaps.map((s) => [s.id, s]))

    const removals = new Map<string, RemovalCopy>()
    for (const s of itemSnaps) {
      if (s.exists) continue
      const found = await tx.get(
        actor.store
          .collection(STOCK_REMOVALS_COLLECTION)
          .where('item.inventoryItemId', '==', s.id)
          .limit(10)
      )
      const copy = found.docs.find((d) => !d.data().restoredAt && d.data().itemSnapshot)
      if (copy) {
        removals.set(s.id, {
          ref: copy.ref,
          snapshot: copy.data().itemSnapshot as Record<string, unknown>,
        })
      }
    }

    const folderIds = [
      ...new Set(
        lines
          .map((l) => {
            const s = byId.get(String(l.itemId))
            return String(
              (s?.exists
                ? s.data()?.folderId
                : removals.get(String(l.itemId))?.snapshot.folderId) ||
                l.folderId ||
                ''
            )
          })
          .filter((id) => /^[\w-]{1,128}$/.test(id))
      ),
    ]
    const folderSnaps = folderIds.length
      ? await tx.getAll(
          ...folderIds.map((id) => actor.store.collection('inventoryFolders').doc(id))
        )
      : []
    const folders = new Map(
      folderSnaps.map((s) => [s.id, s.exists ? (s.data() as InventoryFolder) : undefined])
    )
    const customerSnaps = await tx.get(
      actor.store.collection('customers').where('receipts', 'array-contains', receiptId).limit(5)
    )

    // ---- what goes back, checked line by line before anything is written
    type Write = { ref: DocumentReference; data: Record<string, unknown>; set?: boolean }
    const writes: Write[] = []
    const bulkAdd = new Map<string, number>()
    const restoredFrom = new Map<string, RemovalCopy>()
    const nowTs = FieldValue.serverTimestamp()

    const folderOf = (itemSnap: DocumentSnapshot | undefined, line: Record<string, unknown>) => {
      const id = String(
        (itemSnap?.exists
          ? itemSnap.data()?.folderId
          : removals.get(String(line.itemId))?.snapshot.folderId) ||
          line.folderId ||
          ''
      )
      return { id, folder: folders.get(id) }
    }

    for (const line of lines) {
      const itemId = String(line.itemId)
      const itemSnap = byId.get(itemId)
      const { id: folderId, folder } = folderOf(itemSnap, line)
      const serial = folderHasSerialNumbers(folder) || typeof line.serialNo === 'string'
      const name = lineName(line)

      if (itemSnap?.exists) {
        const d = itemSnap.data() ?? {}
        if (d.pendingSaleReceiptId) conflict(`${name} is now held on another order.`, 'ITEM_HELD')
        if (d.sellerLoanOutId) conflict(`${name} is out on a stock loan.`, 'ITEM_ON_LOAN')
        if (d.inspectionHoldId) conflict(`${name} is waiting for inspection.`, 'ITEM_IN_INSPECTION')
        if (serial) {
          if (!d.dateOut) conflict(`${name} is already back in stock.`, 'ALREADY_IN_STOCK')
          if (d.soldReceiptId && d.soldReceiptId !== receiptId) {
            conflict(`${name} was sold again on another sale.`, 'SOLD_AGAIN')
          }
          writes.push({
            ref: itemSnap.ref,
            data: { dateOut: FieldValue.delete(), ...clearSoldPriceStamp(), updatedAt: nowTs },
          })
        } else {
          bulkAdd.set(itemId, (bulkAdd.get(itemId) ?? 0) + lineQty(line))
        }
        continue
      }

      // Deleted since the sale: bring it back from the copy kept when it was deleted
      const copy = removals.get(itemId)
      if (!copy) {
        conflict(
          `${name} was deleted from Inventory and there’s no saved copy to bring back. Add it again in Inventory first.`,
          'ITEM_DELETED'
        )
      }
      if (!folder) {
        conflict(
          `The category ${name} was in no longer exists. Create it again first.`,
          'NO_FOLDER'
        )
      }
      if (serial) {
        const data: Record<string, unknown> = { ...copy.snapshot }
        for (const key of SOLD_FIELDS) delete data[key]
        restoredFrom.set(itemId, copy)
        writes.push({
          ref: actor.store.collection('inventoryItems').doc(itemId),
          data: {
            ...data,
            folderId,
            storeId: actor.storeId,
            restoredFromRemovalId: copy.ref.id,
            updatedAt: nowTs,
          },
          set: true,
        })
      } else {
        restoredFrom.set(itemId, copy)
        bulkAdd.set(itemId, (bulkAdd.get(itemId) ?? 0) + lineQty(line))
      }
    }

    for (const [itemId, qty] of bulkAdd) {
      const itemSnap = byId.get(itemId)
      const line = lines.find((l) => String(l.itemId) === itemId)!
      const { id: folderId, folder } = folderOf(itemSnap, line)
      const fields = folder?.template?.fields
      if (itemSnap?.exists) {
        const stock = resolveBulkStockFieldAndValueFromMap(itemSnap.data() ?? {}, fields)
        if (!stock)
          conflict(`Couldn’t find the stock count for ${lineName(line)}.`, 'NO_STOCK_FIELD')
        writes.push({
          ref: itemSnap.ref,
          data: {
            [stock.fieldKey]: stock.value + qty,
            dateOut: FieldValue.delete(),
            updatedAt: nowTs,
          },
        })
      } else {
        const copy = restoredFrom.get(itemId)!
        const data: Record<string, unknown> = { ...copy.snapshot }
        for (const key of SOLD_FIELDS) delete data[key]
        const stock = resolveBulkStockFieldAndValueFromMap(data, fields)
        if (!stock)
          conflict(`Couldn’t find the stock count for ${lineName(line)}.`, 'NO_STOCK_FIELD')
        writes.push({
          ref: actor.store.collection('inventoryItems').doc(itemId),
          data: {
            ...data,
            [stock.fieldKey]: stock.value + qty,
            folderId,
            storeId: actor.storeId,
            restoredFromRemovalId: copy.ref.id,
            updatedAt: nowTs,
          },
          set: true,
        })
      }
    }

    // ---- money
    const oldTotal = roundMoney(Number(receipt.total) || 0)
    const paid = roundMoney(typeof receipt.amountPaid === 'number' ? receipt.amountPaid : oldTotal)
    const remaining = items.filter((_, i) => !pickedSet.has(i))
    const subtotal = roundMoney(
      remaining.reduce((sum, l) => sum + (Number(l.price) || 0) * lineQty(l), 0)
    )
    const commission = roundMoney(Number(receipt.commissionAmount) || 0)
    const folded = receipt.commissionExcluded !== true && commission > 0
    const newTotal = whole ? 0 : subtotal
    // A fully paid older sale collected the commission inside its total. The refund follows the
    // goods only, so that private amount is not handed back as if it were part of the price.
    const paidBasis =
      moneyTaken && folded && Math.abs(paid - oldTotal) < 0.01
        ? roundMoney(Math.max(0, paid - commission))
        : paid
    const nextPaid = moneyTaken ? paidBasis : Math.min(paidBasis, newTotal)
    const due = roundMoney(newTotal - nextPaid)

    const withdrawnAt = Timestamp.fromMillis(now)
    const money = {
      amountPaid: nextPaid,
      correctionDue: Math.abs(due) < 0.005 ? FieldValue.delete() : due,
    }
    const editCount = (Number(receipt.editCount) || 0) + 1
    const audit = {
      edited: true,
      editCount,
      lastEditedAt: nowTs,
      lastEditedBy: actor.uid,
      lastEditedByName: actor.displayName,
      lastEditReason: reason,
      updatedAt: nowTs,
    }

    if (whole) {
      tx.update(ref, {
        status: 'cancelled',
        withdrawn: true,
        withdrawnAt,
        withdrawnBy: actor.uid,
        withdrawnByName: actor.displayName,
        withdrawReason: reason,
        stockReturnedAt: nowTs,
        ...money,
        ...(receipt.commissionStatus === 'owed' && { commissionStatus: 'cancelled' }),
        ...audit,
      })
    } else {
      const previouslyWithdrawn = Array.isArray(receipt.withdrawnItems)
        ? receipt.withdrawnItems
        : []
      tx.update(ref, {
        items: remaining,
        itemIds: remaining.map((l) => String(l.itemId)),
        itemsCount: remaining.reduce((n, l) => n + lineQty(l), 0),
        withdrawnItems: [
          ...previouslyWithdrawn,
          ...lines.map((l) => ({
            ...l,
            withdrawnAt,
            withdrawnReason: reason,
            withdrawnBy: actor.uid,
          })),
        ],
        total: newTotal,
        commissionExcluded: true,
        ...money,
        ...audit,
      })
    }

    for (const w of writes) {
      if (w.set) tx.set(w.ref, w.data)
      else tx.update(w.ref, w.data)
    }
    for (const copy of new Set(restoredFrom.values())) {
      tx.update(copy.ref, {
        restoredAt: nowTs,
        restoredBy: actor.uid,
        restoredByName: actor.displayName,
        restoredByWithdrawalOf: receiptId,
      })
    }
    const spentDrop = roundMoney(oldTotal - newTotal)
    for (const c of customerSnaps.docs) {
      const spent = Number(c.data().totalSpent) || 0
      tx.update(c.ref, {
        totalSpent: roundMoney(Math.max(0, spent - spentDrop)),
        ...(whole && { totalOrders: Math.max(0, (Number(c.data().totalOrders) || 1) - 1) }),
        updatedAt: nowTs,
      })
    }

    tx.create(ref.collection('edits').doc(), {
      receiptId,
      storeId: actor.storeId,
      kind: 'withdrawal',
      changes: lines.map((l) => ({
        field: 'items',
        label: lineName(l),
        quantity: lineQty(l),
        from: 'Sold',
        to: 'Back in stock',
      })),
      totalFrom: oldTotal,
      totalTo: newTotal,
      moneyTaken,
      reason,
      editedBy: actor.uid,
      editedByName: actor.displayName,
      editNumber: editCount,
      editedAt: nowTs,
    })

    if (planHasFeature(actor.plan, 'activity_logs')) {
      const units = lines.reduce((n, l) => n + lineQty(l), 0)
      logSaleActivity(tx, actor, {
        action: 'updated',
        entityType: 'receipt',
        entityId: receiptId,
        entityName: `${
          whole ? 'Withdrew sale' : `Withdrew ${units} item${units === 1 ? '' : 's'} from sale`
        } #${
          receipt.receiptNumber ?? receiptId
        } (marked sold by mistake); back in stock: ${reason}`,
        details: {
          facts: [
            ...receiptActivityFacts(receipt, receiptId),
            { label: 'Result', value: whole ? 'Withdrawn' : 'Partly withdrawn', tone: 'warn' },
            ...(!whole ? [{ label: 'Total now', value: newTotal, money: true }] : []),
            ...(due < 0
              ? [{ label: 'To give back', value: -due, money: true, tone: 'warn' as const }]
              : []),
            { label: 'Customer paid', value: moneyTaken ? 'Yes' : 'No' },
            { label: 'Reason', value: reason },
          ],
          linesLabel: 'Back in stock',
          lines: lines.map((l) => ({
            name: lineName(l),
            qty: lineQty(l),
            amount: Number(l.price) || 0,
          })),
          link: receiptActivityLink(receiptId),
        },
      })
    }

    return {
      status: whole ? ('withdrawn' as const) : ('partly_withdrawn' as const),
      returned: lines.reduce((n, l) => n + lineQty(l), 0),
      refundDue: due < 0 ? -due : 0,
      receiptNumber: String(receipt.receiptNumber ?? receiptId),
    }
  })

  await notifyStore(actor.store, {
    ownerId: actor.ownerId,
    actorUid: actor.uid,
    type: 'receipt_edited',
    title: result.status === 'withdrawn' ? 'Sale withdrawn' : 'Items withdrawn from a sale',
    message: `${actor.displayName} withdrew ${result.returned} item(s) from sale #${result.receiptNumber}: ${reason}`,
    metadata: { receiptId },
  })
  await syncLoyaltyBestEffort(
    db,
    { ownerId: actor.ownerId, storeId: actor.storeId, actorUid: actor.uid },
    [receiptId]
  )
  return { status: result.status, returned: result.returned, refundDue: result.refundDue }
}
