import { roundMoney } from '~/utils/receipt-balance'

/**
 * Refunding some of a sale: which lines (and how many of each) come back, what they are worth,
 * and what the sale looks like afterwards. Shared by the refund dialog and the server
 * (server/utils/sales/balance.ts), so both agree on the amount.
 *
 * A partial refund keeps the sale "completed" with a smaller total, so every report that sums
 * completed sales is net of the refund without knowing about it. The returned lines move to
 * `refundedItems`, each refund is kept in `refunds`, and `refundedAmount` adds them up for the
 * refund figures in reports.
 */

/** One line coming back: its position on the sale and how many units of it. */
export interface RefundLinePick {
  index: number
  quantity: number
}

export interface RefundableLine {
  quantity?: unknown
  price?: unknown
}

/** One refund on a sale, as kept in `receipt.refunds` (written by the server only). */
export interface ReceiptRefundEntry {
  /** A Firestore Timestamp on the server copy, a Date on the client. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- Timestamp | Date | string
  at: any
  by?: string
  byName?: string
  /** Money given back to the customer. */
  amount: number
  /** What the returned lines sold for; more than `amount` when the shop kept part of it. */
  linesValue: number
  /** How the money went back (Cash, Transfer...). */
  method?: string
  reason?: string
  /** True when this refund returned everything left on the sale. */
  whole?: boolean
  items: Array<{ name: string; quantity: number }>
}

export function refundLineQuantity(line: RefundableLine): number {
  return Math.max(1, Math.floor(Number(line.quantity) || 1))
}

/**
 * Reads the lines to refund. Nothing given means every line in full. Returns an error message
 * instead of throwing, so the server can wrap it in its own HTTP error.
 */
export function parseRefundPicks(
  items: readonly RefundableLine[],
  raw: unknown
): { ok: true; picks: RefundLinePick[] } | { ok: false; message: string } {
  if (raw === undefined || raw === null || (Array.isArray(raw) && raw.length === 0)) {
    return {
      ok: true,
      picks: items.map((line, index) => ({ index, quantity: refundLineQuantity(line) })),
    }
  }
  if (!Array.isArray(raw)) return { ok: false, message: 'Choose the items to refund' }
  if (raw.length > items.length) return { ok: false, message: 'That item is not on this sale' }
  const seen = new Set<number>()
  const picks: RefundLinePick[] = []
  for (const entry of raw) {
    const e = (entry ?? {}) as Record<string, unknown>
    const index = Number(e.index)
    if (!Number.isInteger(index) || index < 0 || index >= items.length) {
      return { ok: false, message: 'That item is not on this sale' }
    }
    if (seen.has(index)) return { ok: false, message: 'Each item can be chosen once' }
    seen.add(index)
    const max = refundLineQuantity(items[index]!)
    const quantity = e.quantity === undefined ? max : Number(e.quantity)
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > max) {
      return { ok: false, message: `Refund between 1 and ${max} of that item` }
    }
    picks.push({ index, quantity })
  }
  return { ok: true, picks: picks.sort((a, b) => a.index - b.index) }
}

/** Every line, every unit: the whole sale comes back. */
export function isWholeRefund(
  items: readonly RefundableLine[],
  picks: readonly RefundLinePick[]
): boolean {
  return (
    items.length > 0 &&
    picks.length === items.length &&
    picks.every((p) => p.quantity === refundLineQuantity(items[p.index]!))
  )
}

/** What the chosen units sold for (line prices are already after any discount). */
export function refundLinesValue(
  items: readonly RefundableLine[],
  picks: readonly RefundLinePick[]
): number {
  return roundMoney(
    picks.reduce((sum, p) => sum + (Number(items[p.index]?.price) || 0) * p.quantity, 0)
  )
}

/**
 * Splits the sale's lines into what comes back and what stays. A line partly returned (3
 * chargers, 1 back) appears in both, with the quantities split.
 */
export function splitRefundLines<T extends RefundableLine>(
  items: readonly T[],
  picks: readonly RefundLinePick[]
): { returned: T[]; remaining: T[] } {
  const byIndex = new Map(picks.map((p) => [p.index, p.quantity]))
  const returned: T[] = []
  const remaining: T[] = []
  items.forEach((line, index) => {
    const back = byIndex.get(index) ?? 0
    const qty = refundLineQuantity(line)
    if (back > 0) returned.push({ ...line, quantity: back })
    if (qty - back > 0) remaining.push({ ...line, quantity: qty - back })
  })
  return { returned, remaining }
}

interface RefundedSale {
  status?: string
  total?: number
  refundedAmount?: number
}

/**
 * Money refunded on a sale so far. Sales refunded before partial refunds existed have no
 * `refundedAmount`; their whole total was refunded.
 */
export function receiptRefundedAmount(sale: RefundedSale): number {
  if (typeof sale.refundedAmount === 'number' && sale.refundedAmount > 0) {
    return roundMoney(sale.refundedAmount)
  }
  return sale.status === 'refunded' ? roundMoney(Number(sale.total) || 0) : 0
}

/** Any refund at all, whole or partial. */
export function receiptHasRefund(sale: RefundedSale): boolean {
  return receiptRefundedAmount(sale) > 0 || sale.status === 'refunded'
}

/** Still completed, with some items refunded. */
export function isPartlyRefunded(sale: RefundedSale): boolean {
  return sale.status === 'completed' && receiptRefundedAmount(sale) > 0
}

/**
 * Takes partial refunds off a completed sale's payment split, so the day's "by payment method"
 * shows what stayed in the till. Each refund comes off its own method first; anything left (or a
 * method the sale wasn't paid by) comes off the largest tender.
 */
export function tendersAfterRefunds<T extends { method: string; amount: number }>(
  tenders: readonly T[],
  refunds: ReadonlyArray<Pick<ReceiptRefundEntry, 'amount' | 'method' | 'whole'>> | undefined
): T[] {
  const out = tenders.map((t) => ({ ...t }))
  for (const refund of refunds ?? []) {
    if (refund.whole) continue
    let left = roundMoney(Number(refund.amount) || 0)
    const key = (refund.method || '').trim().toLowerCase()
    const own = out.find((t) => t.method.trim().toLowerCase() === key)
    const order = [own, ...[...out].sort((a, b) => b.amount - a.amount)].filter(
      (t): t is (typeof out)[number] => !!t
    )
    for (const tender of order) {
      if (left <= 0) break
      const take = Math.min(left, tender.amount)
      tender.amount = roundMoney(tender.amount - take)
      left = roundMoney(left - take)
    }
  }
  return out.filter((t) => t.amount > 0.005)
}
