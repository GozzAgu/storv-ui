/**
 * Daily and monthly sales summaries ("rollups").
 *
 * The dashboard used to stream every sale a shop ever made and add them up in the browser, so
 * reads, load time and memory grew with the shop's age. Instead the server keeps one small summary
 * per day and per month (`users/{owner}/stores/{store}/salesRollups`), and the app reads those for
 * anything older than its recent live window.
 *
 * Everything here is pure and shared: the server builds the stored summaries with it, and the app
 * uses the same functions for the live window and in the demo, so the numbers always agree.
 *
 * Days are bucketed by the sale's `date` (the day it was sold, which can be backdated), in the
 * shop's time zone, so a summary never depends on the time zone of whichever phone reads it.
 */
import type { Receipt } from '~/stores/receipts'
import { receiptBalanceDue, receiptSaleTotal, roundMoney } from '~/utils/receipt-balance'
import { receiptHasRefund, receiptRefundedAmount } from '~/utils/receipt-refunds'
import { collectedOn, isSale, tendersOf } from '~/utils/day-sales-summary'

/** Storvv shops are in Nigeria today; a per-store setting can replace this later. */
export const SALES_TIME_ZONE = 'Africa/Lagos'

/** Bump when the summary shape or rules change: stores rebuild their summaries on next refresh. */
export const SALES_ROLLUP_VERSION = 2

/** Months keep their best sellers only, so a month's summary stays small. */
export const ROLLUP_MONTH_PRODUCT_CAP = 300
/** A month's customer list is capped well under Firestore's 1 MiB document limit. */
export const ROLLUP_CUSTOMER_CAP = 25_000

export type SalesRollupKind = 'day' | 'month'

export interface SalesRollupProduct {
  name: string
  quantity: number
  revenue: number
}

export interface SalesRollupTender {
  method: string
  amount: number
}

export interface SalesRollupTotals {
  /** Every receipt dated in the period, whatever its status. */
  receiptCount: number
  /** Fully paid sales: what the revenue charts and "all time" count. */
  completedCount: number
  completedRevenue: number
  /** Completed and part-paid sales, as on the Today screen. */
  saleCount: number
  sold: number
  collected: number
  owed: number
  refundCount: number
  refundAmount: number
  /** Units on completed sales. */
  itemsSold: number
}

export interface SalesRollup extends SalesRollupTotals {
  kind: SalesRollupKind
  /** `YYYY-MM-DD` for a day, `YYYY-MM` for a month. */
  key: string
  version: number
  /** By payment method (lower-cased), after refunds. */
  tenders: Record<string, SalesRollupTender>
  /** Completed sales by product name, keyed by a hash of the name. */
  products: Record<string, SalesRollupProduct>
  /** Sales per identified customer, keyed by a hash of their email or phone (never stored raw). */
  customers: Record<string, number>
}

const TOTAL_FIELDS: Array<keyof SalesRollupTotals> = [
  'receiptCount',
  'completedCount',
  'completedRevenue',
  'saleCount',
  'sold',
  'collected',
  'owed',
  'refundCount',
  'refundAmount',
  'itemsSold',
]

const MONEY_FIELDS: Array<keyof SalesRollupTotals> = [
  'completedRevenue',
  'sold',
  'collected',
  'owed',
  'refundAmount',
]

// ── Dates ────────────────────────────────────────────────────────────────

export function toDateValue(value: unknown): Date | null {
  if (!value) return null
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
  const withToDate = value as { toDate?: () => Date }
  if (typeof withToDate.toDate === 'function') return withToDate.toDate()
  const withSeconds = value as { seconds?: number; _seconds?: number }
  const seconds = withSeconds.seconds ?? withSeconds._seconds
  if (typeof seconds === 'number') return new Date(seconds * 1000)
  const parsed = new Date(value as string | number)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

const formatters = new Map<string, Intl.DateTimeFormat>()

function wallClock(date: Date, timeZone: string) {
  let fmt = formatters.get(timeZone)
  if (!fmt) {
    fmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    })
    formatters.set(timeZone, fmt)
  }
  const parts: Record<string, string> = {}
  for (const part of fmt.formatToParts(date)) parts[part.type] = part.value
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  }
}

const pad = (n: number) => String(n).padStart(2, '0')

/** The shop-local day a moment falls on, as `YYYY-MM-DD`. */
export function salesDayKey(value: unknown, timeZone = SALES_TIME_ZONE): string | null {
  const date = toDateValue(value)
  if (!date) return null
  const w = wallClock(date, timeZone)
  return `${w.year}-${pad(w.month)}-${pad(w.day)}`
}

/** How far the shop's clock is ahead of UTC at a moment, in ms. */
function zoneOffsetMs(date: Date, timeZone: string): number {
  const w = wallClock(date, timeZone)
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second)
  return asUtc - Math.floor(date.getTime() / 1000) * 1000
}

/** Midnight at the start of a shop-local day, as a real moment. */
export function salesDayStart(dayKey: string, timeZone = SALES_TIME_ZONE): Date {
  const [y, m, d] = dayKey.split('-').map(Number) as [number, number, number]
  const naive = Date.UTC(y, m - 1, d)
  let at = naive - zoneOffsetMs(new Date(naive), timeZone)
  // Once more, in case the first guess landed across a clock change
  at = naive - zoneOffsetMs(new Date(at), timeZone)
  return new Date(at)
}

export function addDaysToKey(dayKey: string, days: number): string {
  const [y, m, d] = dayKey.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

export function addMonthsToKey(monthKey: string, months: number): string {
  const [y, m] = monthKey.split('-').map(Number) as [number, number]
  return new Date(Date.UTC(y, m - 1 + months, 1)).toISOString().slice(0, 7)
}

export function monthOfDay(dayKey: string): string {
  return dayKey.slice(0, 7)
}

export function firstDayOfMonth(monthKey: string): string {
  return `${monthKey}-01`
}

// ── Building summaries ───────────────────────────────────────────────────

/** A short, stable hash, so names and contact details make safe map keys. */
export function rollupHash(text: string): string {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36)
}

/** The key the dashboard uses to tell customers apart: email, else phone. */
export function receiptCustomerKey(
  receipt: Pick<Receipt, 'customerEmail' | 'customerPhone'>
): string | null {
  const key = receipt.customerEmail?.trim() || receipt.customerPhone?.trim()
  return key ? key : null
}

export function emptyRollup(kind: SalesRollupKind, key: string): SalesRollup {
  return {
    kind,
    key,
    version: SALES_ROLLUP_VERSION,
    receiptCount: 0,
    completedCount: 0,
    completedRevenue: 0,
    saleCount: 0,
    sold: 0,
    collected: 0,
    owed: 0,
    refundCount: 0,
    refundAmount: 0,
    itemsSold: 0,
    tenders: {},
    products: {},
    customers: {},
  }
}

const num = (value: unknown) => {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}

/** Adds one receipt to a summary, using the same rules as the dashboard and Today screen. */
export function addReceiptToRollup(rollup: SalesRollup, receipt: Receipt): void {
  rollup.receiptCount += 1

  if (receipt.status === 'completed') {
    rollup.completedCount += 1
    rollup.completedRevenue += receiptSaleTotal(receipt)
    for (const item of receipt.items ?? []) {
      const name = String(item.itemName ?? '')
      const quantity = num(item.quantity)
      rollup.itemsSold += quantity
      const key = rollupHash(name)
      const row = rollup.products[key] ?? { name, quantity: 0, revenue: 0 }
      row.quantity += quantity
      row.revenue += num(item.price) * quantity
      rollup.products[key] = row
    }
  }

  if (isSale(receipt)) {
    rollup.saleCount += 1
    rollup.sold += receiptSaleTotal(receipt)
    rollup.collected += collectedOn(receipt)
    if (receipt.status === 'balance_due') rollup.owed += receiptBalanceDue(receipt)
    for (const tender of tendersOf(receipt)) {
      const method = (tender.method || '').trim() || 'Other'
      const key = method.toLowerCase()
      const row = rollup.tenders[key] ?? { method, amount: 0 }
      row.amount += num(tender.amount)
      rollup.tenders[key] = row
    }
  }

  if (receiptHasRefund(receipt)) {
    rollup.refundCount += 1
    rollup.refundAmount += receiptRefundedAmount(receipt)
  }

  if (receipt.status !== 'cancelled' && receipt.status !== 'refunded') {
    const customer = receiptCustomerKey(receipt)
    if (customer) {
      const key = rollupHash(customer)
      rollup.customers[key] = (rollup.customers[key] ?? 0) + 1
    }
  }
}

function capRecord<T>(record: Record<string, T>, cap: number, score: (v: T) => number) {
  const entries = Object.entries(record)
  if (entries.length <= cap) return record
  return Object.fromEntries(entries.sort((a, b) => score(b[1]) - score(a[1])).slice(0, cap))
}

/** Rounds money and trims oversized lists; call once a summary is complete. */
export function finishRollup(rollup: SalesRollup): SalesRollup {
  for (const field of MONEY_FIELDS) rollup[field] = roundMoney(rollup[field])
  for (const row of Object.values(rollup.tenders)) row.amount = roundMoney(row.amount)
  for (const row of Object.values(rollup.products)) row.revenue = roundMoney(row.revenue)
  if (rollup.kind === 'month') {
    rollup.products = capRecord(rollup.products, ROLLUP_MONTH_PRODUCT_CAP, (p) => p.revenue)
  }
  rollup.customers = capRecord(rollup.customers, ROLLUP_CUSTOMER_CAP, (n) => n)
  return rollup
}

/** One summary per shop-local day, keyed `YYYY-MM-DD`. Receipts with no usable date are skipped. */
export function rollupReceiptsByDay(
  receipts: Receipt[],
  timeZone = SALES_TIME_ZONE
): Map<string, SalesRollup> {
  const days = new Map<string, SalesRollup>()
  for (const receipt of receipts) {
    const key = salesDayKey(receipt.date, timeZone)
    if (!key) continue
    const rollup = days.get(key) ?? emptyRollup('day', key)
    addReceiptToRollup(rollup, receipt)
    days.set(key, rollup)
  }
  for (const rollup of days.values()) finishRollup(rollup)
  return days
}

/** Adds summaries together (days into a month, months into all time). */
export function mergeRollups(
  kind: SalesRollupKind,
  key: string,
  parts: Iterable<SalesRollup>
): SalesRollup {
  const out = emptyRollup(kind, key)
  for (const part of parts) {
    for (const field of TOTAL_FIELDS) out[field] += num(part[field])
    for (const [k, t] of Object.entries(part.tenders ?? {})) {
      const row = out.tenders[k] ?? { method: t.method, amount: 0 }
      row.amount += num(t.amount)
      out.tenders[k] = row
    }
    for (const [k, p] of Object.entries(part.products ?? {})) {
      const row = out.products[k] ?? { name: p.name, quantity: 0, revenue: 0 }
      row.quantity += num(p.quantity)
      row.revenue += num(p.revenue)
      out.products[k] = row
    }
    for (const [k, n] of Object.entries(part.customers ?? {})) {
      out.customers[k] = (out.customers[k] ?? 0) + num(n)
    }
  }
  return finishRollup(out)
}

/** A month's summary from its days. */
export function rollupMonthFromDays(monthKey: string, days: Iterable<SalesRollup>): SalesRollup {
  return mergeRollups(
    'month',
    monthKey,
    [...days].filter((d) => monthOfDay(d.key) === monthKey)
  )
}

// ── Reading: summaries for the past, live sales for the recent window ───────

/**
 * Sales history as the app sees it: whole months before `detailFrom`, then one summary per day
 * from `detailFrom` on (stored days, then days built from live sales).
 */
export interface SalesHistory {
  /** First day with day-level detail; always the 1st of a month. */
  detailFrom: string
  months: Map<string, SalesRollup>
  days: Map<string, SalesRollup>
}

export function emptySalesHistory(detailFrom: string): SalesHistory {
  return { detailFrom, months: new Map(), days: new Map() }
}

/**
 * Builds the history from stored summaries plus live sales. Stored days at or after `liveFrom`
 * are dropped and rebuilt from `liveReceipts`, so a sale is never counted twice or missed at the
 * boundary.
 */
export function buildSalesHistory(input: {
  detailFrom: string
  liveFrom: string
  storedMonths: Iterable<SalesRollup>
  storedDays: Iterable<SalesRollup>
  liveReceipts: Receipt[]
  timeZone?: string
}): SalesHistory {
  const history = emptySalesHistory(input.detailFrom)
  const detailMonth = monthOfDay(input.detailFrom)
  for (const month of input.storedMonths) {
    if (month.key < detailMonth) history.months.set(month.key, month)
  }
  for (const day of input.storedDays) {
    if (day.key >= input.detailFrom && day.key < input.liveFrom) history.days.set(day.key, day)
  }
  const live = rollupReceiptsByDay(input.liveReceipts, input.timeZone)
  for (const [key, day] of live) {
    if (key >= input.liveFrom) history.days.set(key, day)
  }
  return history
}

/** Builds the whole history from sales alone (the demo, or before a store's summaries exist). */
export function salesHistoryFromReceipts(
  receipts: Receipt[],
  detailFrom: string,
  timeZone = SALES_TIME_ZONE
): SalesHistory {
  const days = rollupReceiptsByDay(receipts, timeZone)
  const byMonth = new Map<string, SalesRollup[]>()
  for (const day of days.values()) {
    const month = monthOfDay(day.key)
    const list = byMonth.get(month) ?? []
    list.push(day)
    byMonth.set(month, list)
  }
  return buildSalesHistory({
    detailFrom,
    liveFrom: detailFrom,
    storedMonths: [...byMonth].map(([key, list]) => rollupMonthFromDays(key, list)),
    storedDays: [],
    liveReceipts: receipts,
    timeZone,
  })
}

/** One month's summary, whether stored whole or made from its days. */
export function historyMonth(history: SalesHistory, monthKey: string): SalesRollup {
  if (monthKey < monthOfDay(history.detailFrom)) {
    return history.months.get(monthKey) ?? emptyRollup('month', monthKey)
  }
  return rollupMonthFromDays(
    monthKey,
    [...history.days.values()].filter((d) => monthOfDay(d.key) === monthKey)
  )
}

/** Days `from` (inclusive) to `to` (exclusive), added up. `from` must be within the detail range. */
export function historyDays(history: SalesHistory, from: string, to: string): SalesRollup {
  return mergeRollups(
    'month',
    `${from}..${to}`,
    [...history.days.values()].filter((d) => d.key >= from && d.key < to)
  )
}

/** Everything the shop has sold. */
export function historyAllTime(history: SalesHistory): SalesRollup {
  return mergeRollups('month', 'all', [...history.months.values(), ...history.days.values()])
}
