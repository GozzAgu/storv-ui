import { describe, expect, it } from 'vitest'
import type { Receipt } from '~/stores/receipts'
import type { StockWriteOff } from '~/types/stock-write-offs'
import type { Expense } from '~/types/expenses'
import { validateExpenseInput } from '~/types/expenses'
import { buildProfitLoss, percentChange, profitLossBreakdown } from '~/utils/profit-loss'
import {
  currentPeriod,
  profitLossPeriodRange,
  stepPeriod,
  weeksOfMonth,
} from '~/utils/profit-loss-period'

const NOW = new Date(2026, 11, 16, 14, 0) // 16 Dec 2026

function sale(
  day: [number, number],
  status: Receipt['status'],
  items: Array<Partial<Receipt['items'][number]>>,
  extra: Partial<Receipt> = {}
): Receipt {
  return {
    id: Math.random().toString(36).slice(2),
    date: new Date(2026, day[0], day[1], 12),
    status,
    items: items.map((line, i) => ({ itemId: `i${i}`, quantity: 1, price: 0, ...line })),
    total: items.reduce((s, l) => s + (l.price ?? 0) * (l.quantity ?? 1), 0),
    ...extra,
  } as unknown as Receipt
}

function writeOff(day: [number, number], costValue: number | null): StockWriteOff {
  return { createdAt: new Date(2026, day[0], day[1], 9).toISOString(), costValue } as StockWriteOff
}

function expense(spentOn: string, category: Expense['category'], amount: number): Expense {
  return {
    id: spentOn + category + amount,
    storeId: 's1',
    category,
    amount,
    spentOn,
    note: '',
    createdByName: '',
    createdAt: null,
    updatedByName: '',
    updatedAt: null,
  }
}

describe('profit and loss periods', () => {
  it('splits a month into Monday–Sunday weeks cut at its edges', () => {
    // December 2026 starts on a Tuesday
    const weeks = weeksOfMonth(2026, 11)
    expect(weeks.map((w) => [w.start.getDate(), w.end.getDate()])).toEqual([
      [1, 7],
      [7, 14],
      [14, 21],
      [21, 28],
      [28, 1],
    ])
    expect(weeks[4]!.end).toEqual(new Date(2027, 0, 1))
  })

  it('gives a month, its weeks and the month before', () => {
    const r = profitLossPeriodRange(currentPeriod('month', NOW), NOW)
    expect(r.start).toEqual(new Date(2026, 11, 1))
    expect(r.end).toEqual(new Date(2027, 0, 1))
    expect(r.label).toBe('December 2026')
    expect(r.previous.label).toBe('November 2026')
    expect(r.unit).toBe('Week')
    expect(r.buckets.map((b) => b.short)).toEqual([
      '1–6 Dec',
      '7–13 Dec',
      '14–20 Dec',
      '21–27 Dec',
      '28–31 Dec',
    ])
  })

  it('gives this week, its days, and the week before across a month edge', () => {
    const w = currentPeriod('week', NOW)
    expect(w.week).toBe(2)
    const r = profitLossPeriodRange(w, NOW)
    expect(r.label).toBe('Week 3 · 14–20 Dec 2026')
    expect(r.buckets).toHaveLength(7)
    expect(r.buckets[0]!.short).toBe('Mon 14')

    const first = profitLossPeriodRange({ view: 'week', year: 2026, month: 11, week: 0 }, NOW)
    // November 2026 starts on a Sunday, so it has six weeks
    expect(first.previous.label).toBe('Week 6 · 30 Nov 2026')
  })

  it('gives a whole year by month, and the year before', () => {
    const r = profitLossPeriodRange({ view: 'year', year: 2025, month: 0, week: 0 }, NOW)
    expect(r.start).toEqual(new Date(2025, 0, 1))
    expect(r.end).toEqual(new Date(2026, 0, 1))
    expect(r.previous.label).toBe('2024')
    expect(r.buckets).toHaveLength(12)
  })

  it('keeps the last few months ending this month', () => {
    const q = profitLossPeriodRange(currentPeriod('last_3_months', NOW), NOW)
    expect(q.start).toEqual(new Date(2026, 9, 1))
    expect(q.previous.start).toEqual(new Date(2026, 6, 1))
    expect(q.label).toBe('Oct – Dec 2026')
  })

  it('steps across months and years', () => {
    expect(stepPeriod({ view: 'month', year: 2026, month: 0, week: 0 }, -1)).toMatchObject({
      year: 2025,
      month: 11,
    })
    expect(stepPeriod({ view: 'week', year: 2026, month: 11, week: 0 }, -1)).toMatchObject({
      month: 10,
      week: 5,
    })
    expect(stepPeriod({ view: 'week', year: 2026, month: 11, week: 4 }, 1)).toMatchObject({
      year: 2027,
      month: 0,
      week: 0,
    })
    expect(stepPeriod({ view: 'year', year: 2026, month: 5, week: 0 }, 1).year).toBe(2027)
  })
})

describe('buildProfitLoss', () => {
  const receipts = [
    // Discounted: listed at 12,000, sold for 10,000, cost 6,000
    sale([11, 3], 'completed', [
      { price: 10000, quantity: 1, unitCost: 6000, hasDiscount: true, discountAmount: 2000 },
    ]),
    // Two units, cost from the product
    sale([11, 5], 'completed', [{ itemId: 'known', price: 3000, quantity: 2 }]),
    // On credit, 1,000 paid of 5,000; no cost anywhere
    sale([11, 7], 'balance_due', [{ itemId: 'mystery', price: 5000 }], { amountPaid: 1000 }),
    // Partly refunded: the kept line still counts, the refund is informational
    sale([11, 8], 'completed', [{ price: 4000, unitCost: 1000 }], { refundedAmount: 2500 }),
    // Fully refunded and cancelled sales don't count
    sale([11, 9], 'refunded', [{ price: 9000, unitCost: 1000 }]),
    sale([11, 10], 'cancelled', [{ price: 9000, unitCost: 1000 }]),
    // Outside the month
    sale([10, 30], 'completed', [{ price: 99999, unitCost: 1 }]),
  ]
  const lookup = (id: string) => (id === 'known' ? ({ id, unitCost: 1000 } as never) : null)

  const s = buildProfitLoss(
    {
      receipts,
      writeOffs: [writeOff([11, 4], 1500), writeOff([11, 6], null), writeOff([10, 1], 7000)],
      expenses: [
        expense('2026-12-01', 'rent', 20000),
        expense('2026-12-15', 'power_fuel', 3000),
        expense('2026-12-20', 'power_fuel', 2000),
        expense('2026-11-30', 'rent', 20000),
        expense('2027-01-01', 'rent', 20000),
      ],
      itemLookup: lookup,
    },
    new Date(2026, 11, 1),
    new Date(2027, 0, 1)
  )

  it('adds up sales, discounts and cost of goods from counted sales only', () => {
    expect(s.salesCount).toBe(4)
    expect(s.sales).toBe(10000 + 6000 + 5000 + 4000)
    expect(s.discounts).toBe(2000)
    expect(s.grossSales).toBe(27000)
    expect(s.costOfGoods).toBe(6000 + 2000 + 1000)
    expect(s.grossProfit).toBe(25000 - 9000)
    expect(s.uncostedUnits).toBe(1)
  })

  it('reports output VAT as a memo from counted sales, not touching profit', () => {
    const vatStatement = buildProfitLoss(
      {
        receipts: [
          sale([11, 3], 'completed', [{ price: 10750, unitCost: 4000 }], { vatAmount: 750 }),
          sale([11, 5], 'balance_due', [{ price: 21500 }], { vatAmount: 1500, amountPaid: 0 }),
          sale([11, 9], 'refunded', [{ price: 10750 }], { vatAmount: 750 }),
        ],
        writeOffs: [],
        expenses: [],
      },
      new Date(2026, 11, 1),
      new Date(2027, 0, 1)
    )
    expect(vatStatement.outputVat).toBe(2250)
    // VAT is a liability, so gross profit is still sales minus cost of goods.
    expect(vatStatement.grossProfit).toBe(vatStatement.sales - vatStatement.costOfGoods)
  })

  it('takes off stock losses at cost and expenses by category', () => {
    expect(s.stockLosses).toBe(1500)
    expect(s.stockLossCount).toBe(2)
    expect(s.uncostedLossCount).toBe(1)
    expect(s.expenses).toEqual([
      { category: 'rent', label: 'Rent', amount: 20000, count: 1 },
      { category: 'power_fuel', label: 'Power & fuel', amount: 5000, count: 2 },
    ])
    expect(s.totalExpenses).toBe(25000)
    expect(s.netProfit).toBe(16000 - 1500 - 25000)
    expect(s.netMargin).toBeCloseTo((-10500 / 25000) * 100)
  })

  it('reports refunds and money still owed for information', () => {
    expect(s.refunds).toBe(2500 + 9000)
    expect(s.stillOwed).toBe(4000)
  })

  it('has no margin without sales', () => {
    const empty = buildProfitLoss(
      { receipts: [], writeOffs: [], expenses: [expense('2026-12-02', 'rent', 500)] },
      new Date(2026, 11, 1),
      new Date(2027, 0, 1)
    )
    expect(empty.grossMargin).toBeNull()
    expect(empty.netProfit).toBe(-500)
  })
})

describe('profitLossBreakdown', () => {
  it('gives one row per piece of the period, in order', () => {
    const r = profitLossPeriodRange({ view: 'last_3_months', year: 2026, month: 11, week: 0 }, NOW)
    const rows = profitLossBreakdown(
      {
        receipts: [sale([10, 3], 'completed', [{ price: 1000, unitCost: 400 }])],
        writeOffs: [],
        expenses: [expense('2026-12-02', 'rent', 300)],
      },
      r.buckets
    )
    expect(rows.map((row) => row.key)).toEqual(['2026-10', '2026-11', '2026-12'])
    expect(rows[1]).toMatchObject({ sales: 1000, grossProfit: 600, netProfit: 600 })
    expect(rows[2]).toMatchObject({ totalExpenses: 300, netProfit: -300 })
  })
})

describe('percentChange and validateExpenseInput', () => {
  it('compares against the size of the earlier figure', () => {
    expect(percentChange(150, 100)).toBe(50)
    expect(percentChange(-50, -100)).toBe(50)
    expect(percentChange(10, 0)).toBeNull()
  })

  it('checks expense input', () => {
    const ok = { category: 'rent' as const, amount: 5000, spentOn: '2026-12-01', note: '' }
    expect(validateExpenseInput(ok)).toBeNull()
    expect(validateExpenseInput({ ...ok, amount: 0 })).toMatch(/how much/)
    expect(validateExpenseInput({ ...ok, category: 'x' as never })).toMatch(/category/)
    expect(validateExpenseInput({ ...ok, spentOn: '' })).toMatch(/date/)
    expect(validateExpenseInput({ ...ok, note: 'x'.repeat(301) })).toMatch(/note/)
  })
})
