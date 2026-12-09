/**
 * When the app offers "Correct price" and "Withdraw sale" on a sale. The server
 * (server/utils/sales/correct-price.ts, withdraw.ts) checks the same rules and has the last word;
 * these only keep the menus from offering something it would refuse.
 */

/** Staff (not the owner) can withdraw a sale up to this long after it was made. */
export const WITHDRAW_WINDOW_MS = 24 * 60 * 60_000

export interface CorrectableSale {
  status?: string
  paymentsV2?: boolean
  paymentSummary?: unknown
  isSwapIn?: boolean
  tradeLoanId?: string
  items?: unknown[]
  /** `stock_loan`: recorded by "mark sold" on a loan; undone from the loan, not withdrawn. */
  source?: string
  /** Money refunded so far; a sale with any refund can't be corrected or withdrawn. */
  refundedAmount?: number
  date?: Date | string | { toDate?: () => Date } | null
}

function isV2(sale: CorrectableSale): boolean {
  return sale.paymentsV2 === true || !!sale.paymentSummary
}

function hasRefund(sale: CorrectableSale): boolean {
  return (Number(sale.refundedAmount) || 0) > 0
}

function saleTime(sale: CorrectableSale): number {
  const d = sale.date
  if (!d) return 0
  if (d instanceof Date) return d.getTime()
  if (typeof d === 'object' && typeof d.toDate === 'function') return d.toDate().getTime()
  const t = new Date(d as string).getTime()
  return Number.isFinite(t) ? t : 0
}

/** Completed or outstanding sales recorded on the receipt (not through Payments). */
export function saleAllowsPriceCorrection(sale: CorrectableSale): boolean {
  return (
    (sale.status === 'completed' || sale.status === 'balance_due') &&
    !isV2(sale) &&
    !hasRefund(sale) &&
    (sale.items?.length ?? 0) > 0
  )
}

/**
 * Completed sales without a trade-in or partner loan, and for staff only within 24 hours.
 * `isOwner` lifts the time limit, as on the server.
 */
export function saleAllowsWithdrawal(
  sale: CorrectableSale,
  isOwner: boolean,
  now = Date.now()
): boolean {
  if (sale.status !== 'completed' || isV2(sale) || sale.isSwapIn || sale.tradeLoanId) return false
  if (hasRefund(sale) || sale.source === 'stock_loan') return false
  if ((sale.items?.length ?? 0) === 0) return false
  return isOwner || now - saleTime(sale) <= WITHDRAW_WINDOW_MS
}
