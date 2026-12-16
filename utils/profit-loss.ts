import type { InventoryItem } from '~/stores/inventory'
import type { Receipt } from '~/stores/receipts'
import type { StockWriteOff } from '~/types/stock-write-offs'
import {
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LABELS,
  toDayKey,
  type Expense,
  type ExpenseCategory,
} from '~/types/expenses'
import { receiptLineRevenue, resolveItemUnitCost } from '~/utils/inventory-item-cost'
import { receiptDiscountTotal } from '~/utils/receipt-discounts'
import { receiptRefundedAmount } from '~/utils/receipt-refunds'
import { receiptAmountPaid, roundMoney } from '~/utils/receipt-balance'

/**
 * Profit and loss for a branch over any stretch of days (see utils/profit-loss-period.ts):
 *
 *   sales before discounts − discounts = sales
 *   sales − cost of goods sold         = gross profit
 *   gross profit − stock losses − expenses = net profit
 *
 * A sale counts on the day it was made, including sales still waiting on a balance (the goods
 * have left the shop). Partial refunds already come off the sale's lines, and fully refunded or
 * cancelled sales don't count, so refunds are shown for information only.
 */

export function receiptSoldAt(receipt: Pick<Receipt, 'date'>): Date | null {
  const raw = receipt.date as unknown
  if (!raw) return null
  if (raw instanceof Date) return raw
  if (typeof raw === 'object' && raw !== null && 'toDate' in raw) {
    const fn = (raw as { toDate: unknown }).toDate
    if (typeof fn === 'function') return fn.call(raw) as Date
  }
  const parsed = new Date(raw as string | number)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

/** Sales that count towards profit: made and not withdrawn. */
export function countsAsSale(receipt: Pick<Receipt, 'status'>): boolean {
  return receipt.status === 'completed' || receipt.status === 'balance_due'
}

const inRange = (t: number, start: Date, end: Date) => t >= start.getTime() && t < end.getTime()

function dayInRange(day: string, start: Date, end: Date): boolean {
  return day >= toDayKey(start) && day < toDayKey(end)
}

export interface ProfitLossInput {
  receipts: Receipt[]
  writeOffs: StockWriteOff[]
  expenses: Expense[]
  itemLookup?: (itemId: string) => InventoryItem | null | undefined
}

export interface ExpenseLine {
  category: ExpenseCategory
  label: string
  amount: number
  count: number
}

export interface ProfitLossStatement {
  salesCount: number
  /** What the lines would have sold for without discounts. */
  grossSales: number
  discounts: number
  /** What customers were charged for the goods (after discounts and partial refunds). */
  sales: number
  costOfGoods: number
  grossProfit: number
  /** Gross profit as a share of sales, or null with no sales. */
  grossMargin: number | null
  stockLosses: number
  stockLossCount: number
  /** Written-off stock with no recorded cost, so not in the total. */
  uncostedLossCount: number
  expenses: ExpenseLine[]
  totalExpenses: number
  netProfit: number
  netMargin: number | null
  /** Money already given back on sales in the period (already off `sales`). */
  refunds: number
  /** Of `sales`, still owed by customers. */
  stillOwed: number
  /** Units sold with no unit cost on the sale or the product: their cost counts as 0. */
  uncostedUnits: number
  /**
   * Output VAT contained in the period's sales. A memo figure: it is money owed to the tax
   * authority, not revenue or profit, so it does not feed into any total above.
   */
  outputVat: number
}

export function buildProfitLoss(
  input: ProfitLossInput,
  start: Date,
  end: Date
): ProfitLossStatement {
  let salesCount = 0
  let sales = 0
  let discounts = 0
  let costOfGoods = 0
  let refunds = 0
  let stillOwed = 0
  let uncostedUnits = 0
  let outputVat = 0

  for (const receipt of input.receipts) {
    const at = receiptSoldAt(receipt)
    if (!at || !inRange(at.getTime(), start, end)) continue
    refunds += receiptRefundedAmount(receipt)
    if (!countsAsSale(receipt)) continue
    salesCount += 1
    sales += receiptLineRevenue(receipt)
    outputVat += Number(receipt.vatAmount) || 0
    discounts += receiptDiscountTotal(receipt)
    for (const line of receipt.items ?? []) {
      const qty = line.quantity || 1
      let unitCost: number | undefined
      if (typeof line.unitCost === 'number' && line.unitCost >= 0) unitCost = line.unitCost
      else unitCost = resolveItemUnitCost(input.itemLookup?.(line.itemId) ?? null)
      if (unitCost === undefined) uncostedUnits += qty
      else costOfGoods += unitCost * qty
    }
    if (receipt.status === 'balance_due') {
      const total = Number(receipt.total) || 0
      stillOwed += Math.max(0, total - receiptAmountPaid(receipt))
    }
  }

  let stockLosses = 0
  let stockLossCount = 0
  let uncostedLossCount = 0
  for (const w of input.writeOffs) {
    if (!w.createdAt) continue
    const t = new Date(w.createdAt).getTime()
    if (!inRange(t, start, end)) continue
    stockLossCount += 1
    if (w.costValue === null) uncostedLossCount += 1
    else stockLosses += w.costValue
  }

  const byCategory = new Map<ExpenseCategory, ExpenseLine>()
  for (const e of input.expenses) {
    if (!dayInRange(e.spentOn, start, end)) continue
    const line = byCategory.get(e.category) ?? {
      category: e.category,
      label: EXPENSE_CATEGORY_LABELS[e.category],
      amount: 0,
      count: 0,
    }
    line.amount += e.amount
    line.count += 1
    byCategory.set(e.category, line)
  }
  const expenses = EXPENSE_CATEGORIES.flatMap((c) => {
    const line = byCategory.get(c)
    return line ? [{ ...line, amount: roundMoney(line.amount) }] : []
  }).sort((a, b) => b.amount - a.amount)
  const totalExpenses = roundMoney(expenses.reduce((sum, l) => sum + l.amount, 0))

  sales = roundMoney(sales)
  costOfGoods = roundMoney(costOfGoods)
  stockLosses = roundMoney(stockLosses)
  const grossProfit = roundMoney(sales - costOfGoods)
  const netProfit = roundMoney(grossProfit - stockLosses - totalExpenses)
  const margin = (value: number) => (sales > 0 ? (value / sales) * 100 : null)

  return {
    salesCount,
    grossSales: roundMoney(sales + discounts),
    discounts: roundMoney(discounts),
    sales,
    costOfGoods,
    grossProfit,
    grossMargin: margin(grossProfit),
    stockLosses,
    stockLossCount,
    uncostedLossCount,
    expenses,
    totalExpenses,
    netProfit,
    netMargin: margin(netProfit),
    refunds: roundMoney(refunds),
    stillOwed: roundMoney(stillOwed),
    uncostedUnits,
    outputVat: roundMoney(outputVat),
  }
}

/** One row of the breakdown: a month, week or day of the period. */
export interface ProfitLossBreakdownRow {
  key: string
  label: string
  short: string
  start: Date
  sales: number
  grossProfit: number
  stockLosses: number
  totalExpenses: number
  netProfit: number
}

/** The figures for each piece of a period, in the order given (oldest first). */
export function profitLossBreakdown(
  input: ProfitLossInput,
  buckets: Array<{ key: string; label: string; short: string; start: Date; end: Date }>
): ProfitLossBreakdownRow[] {
  return buckets.map((b) => {
    const s = buildProfitLoss(input, b.start, b.end)
    return {
      key: b.key,
      label: b.label,
      short: b.short,
      start: b.start,
      sales: s.sales,
      grossProfit: s.grossProfit,
      stockLosses: s.stockLosses,
      totalExpenses: s.totalExpenses,
      netProfit: s.netProfit,
    }
  })
}

/** Percentage change from `before` to `now`, or null when there is nothing to compare. */
export function percentChange(now: number, before: number): number | null {
  if (!Number.isFinite(now) || !Number.isFinite(before) || before === 0) return null
  return ((now - before) / Math.abs(before)) * 100
}
