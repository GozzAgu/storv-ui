import type { Receipt } from '~/stores/receipts'
import { receiptAmountPaid, receiptSaleTotal } from '~/utils/receipt-balance'

/**
 * Shift cash-up ("Z-report"): what the till should hold in cash versus what was
 * counted, so an over/short is caught at the end of a shift instead of going
 * unnoticed. Pure functions over the already-loaded receipts list — nothing is
 * read or written here; persisting a closed shift is a separate, later step.
 *
 * "Expected cash" is the cash actually collected on today's sales. Card and
 * transfer takings are shown for context but are not in the drawer. (Prototype
 * simplification: cash is attributed by receipt date; attributing each payment by
 * its own paidAt — e.g. a balance paid today on an older sale — is a refinement.)
 */

/** Nigerian note/coin denominations, largest first. */
export const NAIRA_DENOMINATIONS = [1000, 500, 200, 100, 50, 20, 10, 5] as const

function round(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100
}

export function isCashMethod(method: string | undefined | null): boolean {
  return /cash/i.test(String(method || ''))
}

function sameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

function toDate(value: unknown): Date | null {
  if (!value) return null
  if (value instanceof Date) return value
  if (typeof value === 'object' && value !== null && 'toDate' in value) {
    try {
      return (value as { toDate: () => Date }).toDate()
    } catch {
      return null
    }
  }
  const d = new Date(value as string | number)
  return Number.isNaN(d.getTime()) ? null : d
}

function soldReceipt(r: Receipt): boolean {
  if (r.status === 'cancelled' || r.status === 'refunded') return false
  if (r.withdrawn) return false
  return r.status === 'completed' || r.status === 'balance_due'
}

/**
 * What was actually collected on a receipt: an explicit amountPaid/payments figure
 * when present, otherwise the full sale total for a completed sale (many completed
 * sales don't store amountPaid, since paid == total). A balance_due sale with no
 * recorded deposit collected nothing yet.
 */
function receiptPaidAmount(r: Receipt): number {
  const explicit = receiptAmountPaid(r)
  if (explicit > 0) return explicit
  if (r.status === 'completed') return receiptSaleTotal(r)
  return 0
}

/** Cash actually collected on one receipt (handles split and multi-payment sales). */
export function receiptCashCollected(r: Receipt): number {
  if (r.payments?.length) {
    return round(r.payments.filter((p) => isCashMethod(p.method)).reduce((s, p) => s + (p.amount || 0), 0))
  }
  if (r.splitPayments?.length) {
    return round(
      r.splitPayments.filter((p) => isCashMethod(p.method)).reduce((s, p) => s + (p.amount || 0), 0)
    )
  }
  return isCashMethod(r.paymentMethod) ? round(receiptPaidAmount(r)) : 0
}

export interface CashExpected {
  /** Cash collected today — what the drawer should hold. */
  expected: number
  /** Count of today's sales that took any cash. */
  cashSalesCount: number
  /** All takings today by method (cash included), for context. */
  byMethod: Array<{ method: string; amount: number }>
}

export function computeCashExpected(
  receipts: Receipt[],
  options?: { day?: Date }
): CashExpected {
  const day = options?.day ?? new Date()
  let expected = 0
  let cashSalesCount = 0
  const methodTotals = new Map<string, number>()

  for (const r of receipts) {
    if (!soldReceipt(r)) continue
    const d = toDate(r.date)
    if (!d || !sameLocalDay(d, day)) continue

    const cash = receiptCashCollected(r)
    if (cash > 0) {
      expected += cash
      cashSalesCount++
    }

    // Context breakdown of everything paid today.
    const paid = receiptPaidAmount(r)
    if (r.payments?.length) {
      for (const p of r.payments) {
        const label = normalizeMethod(p.method)
        methodTotals.set(label, (methodTotals.get(label) || 0) + (p.amount || 0))
      }
    } else if (r.splitPayments?.length) {
      for (const p of r.splitPayments) {
        const label = normalizeMethod(p.method)
        methodTotals.set(label, (methodTotals.get(label) || 0) + (p.amount || 0))
      }
    } else if (paid > 0) {
      const label = normalizeMethod(r.paymentMethod)
      methodTotals.set(label, (methodTotals.get(label) || 0) + paid)
    }
  }

  const byMethod = [...methodTotals.entries()]
    .map(([method, amount]) => ({ method, amount: round(amount) }))
    .filter((m) => m.amount > 0)
    .sort((a, b) => b.amount - a.amount)

  return { expected: round(expected), cashSalesCount, byMethod }
}

function normalizeMethod(method: string | undefined | null): string {
  const m = String(method || 'Cash').trim()
  if (!m) return 'Cash'
  if (isCashMethod(m)) return 'Cash'
  // Title-case a plain label.
  return m.charAt(0).toUpperCase() + m.slice(1)
}

/** Sum a denomination → count map into a cash total. */
export function countedFromDenominations(counts: Record<number, number | null | undefined>): number {
  let total = 0
  for (const denom of NAIRA_DENOMINATIONS) {
    const c = Number(counts[denom]) || 0
    if (c > 0) total += denom * c
  }
  return round(total)
}

export interface CashUpVariance {
  counted: number
  expected: number
  /** counted − expected: positive is over, negative is short, 0 is balanced. */
  difference: number
  state: 'balanced' | 'over' | 'short'
}

export function cashUpVariance(counted: number, expected: number): CashUpVariance {
  const difference = round(counted - expected)
  const state = difference === 0 ? 'balanced' : difference > 0 ? 'over' : 'short'
  return { counted: round(counted), expected: round(expected), difference, state }
}

/** A copy/paste shift report. `fmt` formats money in the store's currency. */
export function cashUpSummaryText(args: {
  storeName?: string
  staffName?: string
  day: Date
  expected: CashExpected
  variance: CashUpVariance
  fmt: (n: number) => string
}): string {
  const { storeName, staffName, day, expected, variance, fmt } = args
  const dateStr = day.toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
  const stateLine =
    variance.state === 'balanced'
      ? 'Balanced ✓'
      : variance.state === 'over'
      ? `Over by ${fmt(Math.abs(variance.difference))}`
      : `Short by ${fmt(Math.abs(variance.difference))}`

  const lines = [
    `Cash-up — ${dateStr}`,
    storeName ? `Store: ${storeName}` : '',
    staffName ? `Counted by: ${staffName}` : '',
    '',
    `Expected cash: ${fmt(variance.expected)} (${expected.cashSalesCount} cash sale${expected.cashSalesCount === 1 ? '' : 's'})`,
    `Counted cash:  ${fmt(variance.counted)}`,
    stateLine,
  ]
  if (expected.byMethod.length > 1) {
    lines.push('', 'Today by method:')
    for (const m of expected.byMethod) lines.push(`  ${m.method}: ${fmt(m.amount)}`)
  }
  return lines.filter((l) => l !== null).join('\n')
}
