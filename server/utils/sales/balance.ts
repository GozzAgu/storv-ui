import { createError } from 'h3'
import { FieldValue, Timestamp, type Firestore } from 'firebase-admin/firestore'
import { planHasFeature } from '~/types/subscription'
import { computeBalanceDue, isBalanceFullyPaid, roundMoney } from '~/utils/receipt-balance'
import { planStockCommit } from '~/server/utils/payments/link-stock'
import { assertId, forbid, type StoreActor } from './actor'
import {
  logSaleActivity,
  receiptActivityFacts,
  receiptActivityLines,
  receiptActivityLink,
} from './records'
import { planHoldRelease, planStockReturn } from './stock'
import { parseHeldItemIds, planInspectionHolds } from '~/server/utils/inspection-holds'

/**
 * Balance-due payments, cancels and refunds. These used to be client writes guarded only by
 * field lists; now the amounts, the status change and the stock move happen in one transaction.
 */

function bad(message: string, code = 'INVALID_INPUT'): never {
  throw createError({ statusCode: 400, message, data: { code } })
}
function conflict(message: string, code: string): never {
  throw createError({ statusCode: 409, message, data: { code } })
}

export function canCloseSales(actor: StoreActor): boolean {
  return (
    actor.isOwner ||
    actor.permissions.receipts.refund === true ||
    actor.permissions.receipts.edit === true
  )
}

function isV2(receipt: Record<string, unknown>): boolean {
  return receipt.paymentsV2 === true || (receipt.paymentSummary !== undefined && receipt.paymentSummary !== null)
}

/** Records part of what a customer owes on a (non Payments V2) balance-due sale. */
export async function recordBalancePayment(
  db: Firestore,
  actor: StoreActor,
  input: { receiptId: unknown; amount: unknown; method: unknown }
): Promise<{ completed: boolean; amountPaid: number; balanceDue: number }> {
  if (!actor.isOwner && !actor.permissions.receipts.create) {
    forbid('You don’t have permission to record payments.')
  }
  const receiptId = assertId(input.receiptId, 'receiptId')
  const amount = roundMoney(Number(input.amount))
  if (!Number.isFinite(amount) || amount <= 0) bad('Payment amount must be greater than zero')
  const method = (typeof input.method === 'string' ? input.method.trim().slice(0, 60) : '') || 'Cash'
  const ref = actor.store.collection('receipts').doc(receiptId)

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    if (!snap.exists) throw createError({ statusCode: 404, message: 'Receipt not found' })
    const receipt = snap.data() ?? {}
    if (isV2(receipt)) conflict('Record this payment from the sale’s Payments section.', 'USE_PAYMENTS_V2')
    if (receipt.status !== 'balance_due') conflict('This sale is not awaiting payment.', 'NOT_BALANCE_DUE')

    const total = Number(receipt.total) || 0
    const prevPaid = typeof receipt.amountPaid === 'number' ? receipt.amountPaid : 0
    const newPaid = roundMoney(prevPaid + amount)
    if (newPaid > total + 0.01) bad('Payment exceeds the amount owed')
    const completed = isBalanceFullyPaid(total, newPaid)

    // Completing commits the held stock; read it before writing anything.
    const stock = completed
      ? await planStockCommit(tx, actor.store, receiptId, { ...receipt, status: 'completed' }, { write: true })
      : null

    const payments = Array.isArray(receipt.payments) ? [...receipt.payments] : []
    payments.push({ amount, method, paidAt: Timestamp.now(), recordedBy: actor.uid })
    tx.update(ref, {
      amountPaid: newPaid,
      balanceDue: completed ? 0 : computeBalanceDue(total, newPaid),
      payments,
      updatedAt: FieldValue.serverTimestamp(),
      ...(completed && {
        status: 'completed',
        paymentMethod: method,
        completedAt: FieldValue.serverTimestamp(),
        stockCommittedAt: FieldValue.serverTimestamp(),
        ...(stock?.issues.length && { stockIssues: stock.issues }),
      }),
    })
    stock?.apply(tx)
    if (planHasFeature(actor.plan, 'activity_logs')) {
      logSaleActivity(tx, actor, {
        action: 'updated',
        entityType: 'receipt',
        entityId: receiptId,
        entityName: `Payment of ${amount.toLocaleString()} (${method}) on ${receipt.receiptNumber || receiptId}${
          completed ? ': paid in full, stock released' : ''
        }`,
        details: {
          facts: [
            ...receiptActivityFacts(receipt, receiptId),
            { label: 'Payment', value: amount, money: true, tone: 'good' },
            { label: 'Method', value: method },
            { label: 'Paid so far', value: newPaid, money: true },
            {
              label: 'Still owed',
              value: completed ? 0 : computeBalanceDue(total, newPaid),
              money: true,
            },
            ...(completed
              ? [{ label: 'Result', value: 'Paid in full; items released as sold', tone: 'good' as const }]
              : []),
            ...(stock?.issues.length
              ? [{ label: 'Stock issues', value: `${stock.issues.length} line(s) need checking`, tone: 'warn' as const }]
              : []),
          ],
          linesLabel: 'Items on this sale',
          lines: receiptActivityLines(receipt),
          link: receiptActivityLink(receiptId),
        },
      })
    }
    return { completed, amountPaid: newPaid, balanceDue: completed ? 0 : computeBalanceDue(total, newPaid) }
  })
}

/**
 * Cancels a balance-due order and frees its items. Needs the refund grant: cancelling after a
 * deposit is taken is how money would go missing. Payments V2 sales are closed by its service
 * first (it refuses while money is held), then their holds are released here.
 */
export async function cancelBalanceDue(
  db: Firestore,
  actor: StoreActor,
  input: { receiptId: unknown; reason?: unknown }
): Promise<void> {
  if (!canCloseSales(actor)) forbid('You don’t have permission to cancel orders.')
  const receiptId = assertId(input.receiptId, 'receiptId')
  const reason = typeof input.reason === 'string' ? input.reason.trim().slice(0, 500) : ''
  const ref = actor.store.collection('receipts').doc(receiptId)

  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    if (!snap.exists) throw createError({ statusCode: 404, message: 'Receipt not found' })
    const receipt = snap.data() ?? {}
    const v2 = isV2(receipt)
    if (v2 ? receipt.status !== 'cancelled' : receipt.status !== 'balance_due') {
      conflict(
        v2 ? 'Close this sale from its Payments section first.' : 'Only outstanding orders can be cancelled.',
        'NOT_CANCELLABLE'
      )
    }
    if (receipt.holdReleasedAt) return
    const plan = await planHoldRelease(tx, actor.store, receiptId, receipt)
    tx.update(ref, {
      ...(!v2 && { status: 'cancelled', balanceDue: 0 }),
      ...(reason && !v2 && { cancelReason: reason }),
      holdReleasedAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    })
    plan.apply(tx)
    if (planHasFeature(actor.plan, 'activity_logs')) {
      logSaleActivity(tx, actor, {
        action: 'updated',
        entityType: 'receipt',
        entityId: receiptId,
        entityName: `Cancelled order ${receipt.receiptNumber || receiptId}; ${plan.count} item(s) released${
          reason ? `: ${reason}` : ''
        }`,
        details: {
          facts: [
            ...receiptActivityFacts(receipt, receiptId),
            ...(typeof receipt.amountPaid === 'number' && receipt.amountPaid > 0
              ? [{ label: 'Deposit taken', value: receipt.amountPaid, money: true, tone: 'warn' as const }]
              : []),
            { label: 'Items released', value: plan.count },
            ...(reason ? [{ label: 'Reason', value: reason }] : []),
          ],
          linesLabel: 'Items released back to stock',
          lines: receiptActivityLines(receipt),
          link: receiptActivityLink(receiptId),
        },
      })
    }
  })
}

/**
 * Refunds a completed sale and returns its stock, once. Payments V2 sales are closed by its
 * service first; this then returns their stock.
 */
export async function refundSale(
  db: Firestore,
  actor: StoreActor,
  input: { receiptId: unknown; reason?: unknown; heldItemIds?: unknown }
): Promise<{ inspectionHoldIds: string[] }> {
  if (!canCloseSales(actor)) forbid('You don’t have permission to refund sales.')
  const receiptId = assertId(input.receiptId, 'receiptId')
  const reason = typeof input.reason === 'string' ? input.reason.trim().slice(0, 500) : ''
  const heldItemIds = parseHeldItemIds(input.heldItemIds)
  assertHoldReason(heldItemIds, reason)
  const ref = actor.store.collection('receipts').doc(receiptId)

  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    if (!snap.exists) throw createError({ statusCode: 404, message: 'Receipt not found' })
    const receipt = snap.data() ?? {}
    const v2 = isV2(receipt)
    if (receipt.stockReturnedAt) {
      return { inspectionHoldIds: (receipt.inspectionHoldIds as string[] | undefined) ?? [] }
    }
    if (v2 ? receipt.status !== 'refunded' : receipt.status !== 'completed') {
      conflict(
        v2 ? 'Close this sale from its Payments section first.' : 'Only completed sales can be refunded.',
        'NOT_REFUNDABLE'
      )
    }
    if (receipt.tradeLoanId) conflict('Partner-loan sales are settled with the partner.', 'PARTNER_LOAN_SALE')
    // "Needs checking" lines wait for inspection instead of going back on sale. Plan both first.
    const holds = await planInspectionHolds(tx, actor, {
      receiptId,
      receipt,
      heldItemIds,
      complaint: reason,
    })
    const plan = await planStockReturn(tx, actor.store, receipt, holds.itemIds)
    tx.update(ref, {
      ...(holds.count > 0 && { inspectionHoldIds: holds.ids, inspectionPending: true }),
      ...(!v2 && {
        status: 'refunded',
        notes: reason ? `Returned: ${reason}` : 'Returned',
        ...(reason && { refundReason: reason }),
      }),
      stockReturnedAt: FieldValue.serverTimestamp(),
      refundedBy: actor.uid,
      updatedAt: FieldValue.serverTimestamp(),
    })
    plan.apply(tx)
    holds.apply(tx)
    if (planHasFeature(actor.plan, 'activity_logs')) {
      const heldNote = holds.count ? `, ${holds.count} held for inspection` : ''
      logSaleActivity(tx, actor, {
        action: 'updated',
        entityType: 'receipt',
        entityId: receiptId,
        entityName: `Refunded ${receipt.receiptNumber || receiptId}; ${plan.count} item(s) back in stock${heldNote}${
          reason ? `: ${reason}` : ''
        }`,
        details: {
          facts: [
            ...receiptActivityFacts(receipt, receiptId),
            { label: 'Refunded', value: Number(receipt.total) || 0, money: true, tone: 'bad' },
            { label: 'Paid by', value: String(receipt.paymentMethod || 'Not recorded') },
            { label: 'Back in stock', value: `${plan.count} item(s)` },
            ...(holds.count ? [{ label: 'Held for inspection', value: `${holds.count} item(s)` }] : []),
            ...(reason ? [{ label: 'Reason', value: reason }] : []),
          ],
          linesLabel: 'Items returned',
          lines: receiptActivityLines(receipt),
          link: receiptActivityLink(receiptId),
        },
      })
    }
    return { inspectionHoldIds: holds.ids }
  })
}

/** Held lines need the customer's complaint, so whoever inspects knows what to look for. */
export function assertHoldReason(heldItemIds: string[], reason: string): void {
  if (heldItemIds.length && reason.trim().length < 3) {
    throw createError({
      statusCode: 400,
      message: 'Write what the customer said is wrong, so whoever checks it knows what to look for.',
      data: { code: 'HOLD_REASON_REQUIRED' },
    })
  }
}

/**
 * Payments V2: once its service marks a balance-due sale completed, commit the held stock on the
 * server (it used to be the client's job). Safe to call more than once.
 */
export async function commitCompletedSaleStock(
  db: Firestore,
  ownerId: string,
  storeId: string,
  receiptId: string
): Promise<void> {
  const store = db.collection('users').doc(ownerId).collection('stores').doc(storeId)
  const ref = store.collection('receipts').doc(receiptId)
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    const receipt = snap.data()
    // Only a held (balance-due) sale that just completed: completedAt is set when it does. A sale
    // paid in full at the till already took its stock and must never be committed again.
    if (!receipt || receipt.status !== 'completed' || receipt.stockCommittedAt) return
    if (!receipt.completedAt) return
    const plan = await planStockCommit(tx, store, receiptId, receipt, { write: true })
    tx.update(ref, {
      stockCommittedAt: FieldValue.serverTimestamp(),
      ...(plan.issues.length && { stockIssues: plan.issues }),
    })
    plan.apply(tx)
  })
}
