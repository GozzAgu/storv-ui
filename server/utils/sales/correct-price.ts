import { createError } from 'h3'
import { FieldValue, Timestamp, type Firestore } from 'firebase-admin/firestore'
import { planHasFeature } from '~/types/subscription'
import { roundMoney } from '~/utils/receipt-balance'
import { discountNeedsApproval } from '~/utils/sale-pricing'
import { cleanEditReason } from './edit'
import { assertId, forbid, type StoreActor } from './actor'
import { requireApproval } from './create-sale'
import { logSaleActivity, notifyStore, receiptActivityFacts, receiptActivityLink } from './records'
import { syncLoyaltyBestEffort } from '~/server/utils/loyalty/sync'

/**
 * Correcting a price on a recorded sale, when it was typed wrong. Only staff the owner trusts with
 * it (`receipts.correctPrice`) can, a reason is required, and a cut bigger than the staff discount
 * limit needs a manager's PIN, so a correction can't be used to hand out a hidden discount.
 *
 * The server works out everything that follows from the new price: the line, the sale total, what
 * is still owed, the customer's spend and the sold price on the unit. Money already taken is never
 * rewritten: on a paid sale the difference is kept as `correctionDue` (to collect when positive,
 * to give back when negative) until someone settles it.
 */

export interface PriceCorrectionChange {
  index: number
  itemName: string
  quantity: number
  from: number
  to: number
}

export interface PriceCorrectionPlan {
  items: Record<string, unknown>[]
  changes: PriceCorrectionChange[]
  oldTotal: number
  total: number
  /** What has actually been paid so far. */
  paid: number
  /** True when a price came down by more than the staff discount limit. */
  needsApproval: boolean
  /** Money fields to write on the receipt. */
  money: Record<string, unknown>
}

function bad(message: string, code = 'INVALID_INPUT'): never {
  throw createError({ statusCode: 400, message, data: { code } })
}

function conflict(message: string, code: string): never {
  throw createError({ statusCode: 409, message, data: { code } })
}

export function canCorrectPrices(actor: StoreActor): boolean {
  return actor.isOwner || actor.permissions.receipts.correctPrice === true
}

function isPaymentsV2(receipt: Record<string, unknown>): boolean {
  return (
    receipt.paymentsV2 === true ||
    (receipt.paymentSummary !== undefined && receipt.paymentSummary !== null)
  )
}

const fmt = (n: number) => `₦${n.toLocaleString('en-NG', { maximumFractionDigits: 2 })}`

/**
 * Works out a correction against the receipt as stored. `linesRaw` is a list of
 * `{ index, price }`: the line's position on the receipt and the corrected price per unit (what the
 * customer pays for one, after any discount).
 */
export function planPriceCorrection(
  receipt: Record<string, unknown>,
  linesRaw: unknown
): PriceCorrectionPlan {
  if (isPaymentsV2(receipt)) {
    conflict(
      'This sale is paid through Payments. Refund it from its Payments section and sell it again at the right price.',
      'USE_PAYMENTS_V2'
    )
  }
  const status = String(receipt.status || '')
  if (status !== 'completed' && status !== 'balance_due') {
    conflict('Only completed or outstanding sales can have a price corrected.', 'NOT_CORRECTABLE')
  }
  // The total of a partly refunded sale can hold an amount the shop kept, which a recount from
  // the lines would lose.
  if ((Number(receipt.refundedAmount) || 0) > 0) {
    conflict(
      'Some items on this sale were refunded, so its prices can’t be corrected.',
      'HAS_REFUND'
    )
  }
  if (!Array.isArray(linesRaw) || linesRaw.length === 0)
    bad('Choose a price to correct', 'NO_CHANGES')

  const items = (Array.isArray(receipt.items) ? receipt.items : []).map((line) => ({
    ...(line as Record<string, unknown>),
  }))
  const seen = new Set<number>()
  const changes: PriceCorrectionChange[] = []
  let needsApproval = false

  for (const raw of linesRaw) {
    const entry = (raw ?? {}) as Record<string, unknown>
    const index = Number(entry.index)
    if (!Number.isInteger(index) || index < 0 || index >= items.length)
      bad('That line is not on this sale')
    if (seen.has(index)) bad('Each line can be corrected once at a time')
    seen.add(index)
    const price = roundMoney(Number(entry.price))
    if (!Number.isFinite(price) || price <= 0 || price > 1e12) bad('Enter a price above zero')

    const line = items[index]!
    const from = roundMoney(Number(line.price) || 0)
    if (Math.abs(price - from) < 0.005) continue
    const quantity = Math.max(1, Math.floor(Number(line.quantity) || 1))
    if (price < from && discountNeedsApproval(from, roundMoney(from - price))) needsApproval = true

    items[index] = {
      ...line,
      price,
      priceCorrected: true,
      // The first price recorded stays, however many corrections follow
      priceBeforeCorrection:
        typeof line.priceBeforeCorrection === 'number' ? line.priceBeforeCorrection : from,
    }
    changes.push({ index, itemName: String(line.itemName || 'Product'), quantity, from, to: price })
  }
  if (changes.length === 0) bad('Nothing has changed', 'NO_CHANGES')

  const subtotal = roundMoney(
    items.reduce(
      (sum, line) =>
        sum + (Number(line.price) || 0) * Math.max(1, Math.floor(Number(line.quantity) || 1)),
      0
    )
  )
  const credit = roundMoney(Number(receipt.swapInCredit) || 0)
  if (credit > subtotal + 0.005) {
    bad(`The trade-in credit (${fmt(credit)}) is more than the corrected price.`, 'CREDIT_TOO_HIGH')
  }
  const commission = roundMoney(Number(receipt.commissionAmount) || 0)
  const folded = receipt.commissionExcluded !== true && commission > 0
  const total = roundMoney(subtotal - credit)
  const oldTotal = roundMoney(Number(receipt.total) || 0)
  let paid = roundMoney(
    typeof receipt.amountPaid === 'number'
      ? receipt.amountPaid
      : status === 'completed'
      ? oldTotal
      : 0
  )
  if (folded && Math.abs(paid - oldTotal) < 0.01) {
    paid = roundMoney(Math.max(0, paid - commission))
  }

  let money: Record<string, unknown>
  if (status === 'balance_due') {
    if (total <= paid + 0.005) {
      conflict(
        `The deposit (${fmt(
          paid
        )}) already covers the corrected total. Cancel the order and sell it again.`,
        'DEPOSIT_COVERS_TOTAL'
      )
    }
    money = { total, commissionExcluded: true, balanceDue: roundMoney(total - paid) }
  } else {
    const due = roundMoney(total - paid)
    money = {
      total,
      commissionExcluded: true,
      amountPaid: paid,
      correctionDue: Math.abs(due) < 0.005 ? FieldValue.delete() : due,
    }
  }

  return { items, changes, oldTotal, total, paid, needsApproval, money }
}

export async function correctSalePrice(
  db: Firestore,
  actor: StoreActor,
  input: { receiptId: unknown; lines: unknown; reason: unknown; approval?: unknown }
): Promise<{ total: number; correctionDue: number; changes: PriceCorrectionChange[] }> {
  if (!canCorrectPrices(actor)) forbid('You don’t have permission to correct prices.')
  const receiptId = assertId(input.receiptId, 'receiptId')
  const reason = cleanEditReason(input.reason)
  const ref = actor.store.collection('receipts').doc(receiptId)

  // A large cut needs a manager's PIN. Checked before the transaction, because a wrong PIN is
  // recorded; the transaction then refuses if the sale changed so that approval is now needed.
  const first = await ref.get()
  if (!first.exists) throw createError({ statusCode: 404, message: 'Receipt not found' })
  const preview = planPriceCorrection(first.data() ?? {}, input.lines)
  const approvalRaw = input.approval as { approverUid?: unknown; pin?: unknown } | undefined
  let approvedBy: string | null = null
  if (preview.needsApproval) {
    approvedBy = await requireApproval(
      db,
      actor,
      approvalRaw && typeof approvalRaw.approverUid === 'string'
        ? { approverUid: approvalRaw.approverUid, pin: String(approvalRaw.pin ?? '') }
        : undefined,
      'This lowers a price by more than the staff discount limit.'
    )
  }

  const result = await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    if (!snap.exists) throw createError({ statusCode: 404, message: 'Receipt not found' })
    const receipt = snap.data() ?? {}
    const plan = planPriceCorrection(receipt, input.lines)
    if (plan.needsApproval && !approvedBy) {
      conflict('This sale changed while you were correcting it. Try again.', 'SALE_CHANGED')
    }

    // ---- reads (all before any write)
    const serialRefs = plan.changes
      .map((c) => plan.items[c.index]!)
      .filter((line) => typeof line.serialNo === 'string' && typeof line.itemId === 'string')
      .map((line) => actor.store.collection('inventoryItems').doc(String(line.itemId)))
    const serialSnaps = serialRefs.length ? await tx.getAll(...serialRefs) : []
    const customerSnaps = await tx.get(
      actor.store.collection('customers').where('receipts', 'array-contains', receiptId).limit(5)
    )

    // ---- writes
    const editCount = (Number(receipt.editCount) || 0) + 1
    const now = FieldValue.serverTimestamp()
    const diff = roundMoney(plan.total - plan.oldTotal)
    tx.update(ref, {
      items: plan.items,
      ...plan.money,
      priceCorrected: true,
      edited: true,
      editCount,
      lastEditedAt: now,
      lastEditedBy: actor.uid,
      lastEditedByName: actor.displayName,
      lastEditReason: reason,
      updatedAt: now,
    })
    tx.create(ref.collection('edits').doc(), {
      receiptId,
      storeId: actor.storeId,
      kind: 'price_correction',
      changes: plan.changes.map((c) => ({
        field: `items.${c.index}.price`,
        label: c.itemName,
        quantity: c.quantity,
        from: c.from,
        to: c.to,
      })),
      totalFrom: plan.oldTotal,
      totalTo: plan.total,
      reason,
      ...(approvedBy && approvedBy !== actor.uid && { approvedBy }),
      editedBy: actor.uid,
      editedByName: actor.displayName,
      editNumber: editCount,
      editedAt: now,
    })
    // The unit's sold price follows the receipt, so Inventory and profit figures stay right
    for (const s of serialSnaps) {
      if (!s.exists || s.data()?.soldReceiptId !== receiptId) continue
      const line = plan.items.find((l) => l.itemId === s.id)
      if (line) tx.update(s.ref, { soldPrice: line.price, updatedAt: now })
    }
    for (const c of customerSnaps.docs) {
      const spent = Number(c.data().totalSpent) || 0
      tx.update(c.ref, { totalSpent: roundMoney(Math.max(0, spent + diff)), updatedAt: now })
    }

    const correctionDue =
      typeof plan.money.correctionDue === 'number' ? (plan.money.correctionDue as number) : 0
    if (planHasFeature(actor.plan, 'activity_logs')) {
      logSaleActivity(tx, actor, {
        action: 'updated',
        entityType: 'receipt',
        entityId: receiptId,
        entityName: `Corrected ${
          plan.changes.length === 1 ? 'a price' : `${plan.changes.length} prices`
        } on sale #${receipt.receiptNumber ?? receiptId}: ${reason}`,
        details: {
          facts: [
            ...receiptActivityFacts(receipt, receiptId),
            { label: 'Total was', value: plan.oldTotal, money: true },
            {
              label: 'Total now',
              value: plan.total,
              money: true,
              tone: diff < 0 ? 'warn' : 'good',
            },
            ...(correctionDue > 0
              ? [{ label: 'To collect', value: correctionDue, money: true, tone: 'warn' as const }]
              : correctionDue < 0
              ? [
                  {
                    label: 'To give back',
                    value: -correctionDue,
                    money: true,
                    tone: 'warn' as const,
                  },
                ]
              : []),
            { label: 'Reason', value: reason },
            ...(approvedBy && approvedBy !== actor.uid
              ? [{ label: 'Manager approval', value: 'Approved with PIN', tone: 'good' as const }]
              : []),
          ],
          linesLabel: 'Prices corrected',
          lines: plan.changes.map((c) => ({
            name: c.itemName,
            qty: c.quantity,
            amount: c.to,
            was: c.from,
            note: `Corrected by ${actor.displayName}`,
          })),
          link: receiptActivityLink(receiptId),
        },
      })
    }
    return {
      total: plan.total,
      correctionDue,
      changes: plan.changes,
      receiptNumber: String(receipt.receiptNumber ?? receiptId),
      lowered: diff < 0,
    }
  })

  // The owner hears about every correction made by someone else, and always when a price drops
  if (!actor.isOwner || result.lowered) {
    await notifyStore(actor.store, {
      ownerId: actor.ownerId,
      actorUid: actor.uid,
      type: 'receipt_edited',
      title: result.lowered ? 'Price lowered on a sale' : 'Price corrected on a sale',
      message: `${actor.displayName} corrected sale #${result.receiptNumber}: ${reason}`,
      metadata: { receiptId },
    })
  }
  // Points follow what the customer actually pays
  await syncLoyaltyBestEffort(
    db,
    { ownerId: actor.ownerId, storeId: actor.storeId, actorUid: actor.uid },
    [receiptId]
  )
  return { total: result.total, correctionDue: result.correctionDue, changes: result.changes }
}

/**
 * Settles the difference a price correction left on a paid sale: the extra was collected, or the
 * overpayment given back. Recorded as a payment line (negative for money given back).
 */
export async function settleCorrection(
  db: Firestore,
  actor: StoreActor,
  input: { receiptId: unknown; method?: unknown }
): Promise<{ settled: number }> {
  if (
    !actor.isOwner &&
    actor.permissions.receipts.correctPrice !== true &&
    actor.permissions.receipts.refund !== true
  ) {
    forbid('You don’t have permission to settle this.')
  }
  const receiptId = assertId(input.receiptId, 'receiptId')
  const method =
    (typeof input.method === 'string' ? input.method.trim().slice(0, 60) : '') || 'Cash'
  const ref = actor.store.collection('receipts').doc(receiptId)

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    if (!snap.exists) throw createError({ statusCode: 404, message: 'Receipt not found' })
    const receipt = snap.data() ?? {}
    const due = roundMoney(Number(receipt.correctionDue) || 0)
    if (!due) conflict('There is nothing to settle on this sale.', 'NOTHING_TO_SETTLE')
    const payments = Array.isArray(receipt.payments) ? [...receipt.payments] : []
    payments.push({
      amount: due,
      method,
      paidAt: Timestamp.now(),
      recordedBy: actor.uid,
      kind: due > 0 ? 'correction_collected' : 'correction_refunded',
    })
    tx.update(ref, {
      amountPaid: roundMoney((Number(receipt.amountPaid) || 0) + due),
      correctionDue: FieldValue.delete(),
      payments,
      updatedAt: FieldValue.serverTimestamp(),
    })
    if (planHasFeature(actor.plan, 'activity_logs')) {
      logSaleActivity(tx, actor, {
        action: 'updated',
        entityType: 'receipt',
        entityId: receiptId,
        entityName: `${due > 0 ? 'Collected' : 'Gave back'} ${fmt(
          Math.abs(due)
        )} (${method}) after a price correction on sale #${receipt.receiptNumber ?? receiptId}`,
        details: {
          facts: [
            ...receiptActivityFacts(receipt, receiptId),
            { label: due > 0 ? 'Collected' : 'Given back', value: Math.abs(due), money: true },
            { label: 'Method', value: method },
          ],
          link: receiptActivityLink(receiptId),
        },
      })
    }
    return { settled: due }
  })
}
