import { describe, expect, it } from 'vitest'
import type { Receipt } from '~/stores/receipts'
import { summarizeDaySales } from '~/utils/day-sales-summary'
import {
  addDaysToKey,
  addMonthsToKey,
  buildSalesHistory,
  historyAllTime,
  historyDays,
  historyMonth,
  mergeRollups,
  rollupHash,
  rollupMonthFromDays,
  rollupReceiptsByDay,
  salesDayKey,
  salesDayStart,
  salesHistoryFromReceipts,
} from '~/utils/sales-rollups'

let seq = 0
function sale(overrides: Partial<Receipt>): Receipt {
  seq += 1
  return {
    id: `r${seq}`,
    receiptNumber: `R-${seq}`,
    customerName: 'Walk-in',
    customerEmail: '',
    // Midday UTC: the same calendar day in Lagos and in any test machine's zone
    date: new Date('2026-10-17T11:00:00Z'),
    items: [],
    itemsCount: 0,
    total: 0,
    paymentMethod: 'Cash',
    status: 'completed',
    folderId: 'phones',
    itemIds: [],
    storeId: 's1',
    createdAt: new Date('2026-10-17T11:00:00Z'),
    createdBy: 'owner',
    ...overrides,
  }
}

const day = (key: string, hourUtc = 11) =>
  new Date(`${key}T${String(hourUtc).padStart(2, '0')}:00:00Z`)

const receipts: Receipt[] = [
  sale({
    total: 485000,
    paymentMethod: 'Bank Transfer',
    customerEmail: 'ada@example.com',
    items: [{ itemId: 'i1', itemName: 'iPhone 13', quantity: 1, price: 485000 }],
  }),
  sale({
    date: day('2026-10-17', 13),
    total: 25000,
    splitPayments: [
      { method: 'Cash', amount: 10000 },
      { method: 'card (pos)', amount: 15000 },
    ],
    customerPhone: '0801',
    items: [
      { itemId: 'i2', itemName: 'USB-C charger', quantity: 2, price: 8500 },
      { itemId: 'i3', itemName: 'iPhone 13 case', quantity: 1, price: 8000 },
    ],
  }),
  sale({
    total: 300000,
    status: 'balance_due',
    balanceDue: 100000,
    amountPaid: 200000,
    payments: [{ amount: 200000, method: 'Cash', paidAt: day('2026-10-17') }],
    customerEmail: 'ada@example.com',
    items: [{ itemId: 'i4', itemName: 'Galaxy S22', quantity: 1, price: 300000 }],
  }),
  sale({ total: 9000, status: 'cancelled', customerEmail: 'ada@example.com' }),
  sale({ total: 4000, status: 'pending' }),
  sale({
    date: day('2026-10-16'),
    total: 60000,
    customerEmail: 'ada@example.com',
    items: [{ itemId: 'i5', itemName: 'AirPods', quantity: 1, price: 60000 }],
  }),
  sale({
    date: day('2026-09-30'),
    total: 12000,
    customerPhone: '0801',
    items: [{ itemId: 'i2', itemName: 'USB-C charger', quantity: 1, price: 12000 }],
  }),
]

describe('sales day keys', () => {
  it('buckets by the shop-local day (Lagos is UTC+1)', () => {
    expect(salesDayKey(new Date('2026-10-17T22:59:00Z'))).toBe('2026-10-17')
    expect(salesDayKey(new Date('2026-10-17T23:00:00Z'))).toBe('2026-10-18')
    expect(salesDayKey({ seconds: Date.parse('2026-01-01T00:30:00Z') / 1000 })).toBe('2026-01-01')
    expect(salesDayKey(null)).toBeNull()
  })

  it('finds the start of a shop-local day', () => {
    expect(salesDayStart('2026-10-17').toISOString()).toBe('2026-10-16T23:00:00.000Z')
    expect(salesDayStart('2026-03-29', 'Europe/London').toISOString()).toBe(
      '2026-03-29T00:00:00.000Z'
    )
    expect(salesDayStart('2026-03-30', 'Europe/London').toISOString()).toBe(
      '2026-03-29T23:00:00.000Z'
    )
  })

  it('steps days and months across boundaries', () => {
    expect(addDaysToKey('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDaysToKey('2026-03-01', -1)).toBe('2026-02-28')
    expect(addMonthsToKey('2026-01', -2)).toBe('2025-11')
  })
})

describe('daily summaries', () => {
  it('match the Today screen figures for the same day', () => {
    const today = rollupReceiptsByDay(receipts).get('2026-10-17')!
    const summary = summarizeDaySales(receipts, {
      day: day('2026-10-17'),
      now: day('2026-10-17', 20),
      viewerUid: 'owner',
      mode: 'everyone',
      canViewStoreTotals: true,
    })
    expect(today.saleCount).toBe(summary.count)
    expect(today.sold).toBe(summary.sold)
    expect(today.collected).toBe(summary.collected)
    expect(today.owed).toBe(summary.owed)
    const tenders = Object.values(today.tenders)
      .map((t) => [t.method.toLowerCase(), t.amount])
      .sort()
    expect(tenders).toEqual(summary.tenders.map((t) => [t.method.toLowerCase(), t.amount]).sort())
  })

  it('count completed revenue, products and customers like the dashboard', () => {
    const today = rollupReceiptsByDay(receipts).get('2026-10-17')!
    expect(today.receiptCount).toBe(5)
    expect(today.completedCount).toBe(2)
    expect(today.completedRevenue).toBe(510000)
    expect(today.itemsSold).toBe(4)
    expect(today.products[rollupHash('USB-C charger')]).toEqual({
      name: 'USB-C charger',
      quantity: 2,
      revenue: 17000,
    })
    // Cancelled sales don't count towards customers; contact details are never stored raw
    expect(today.customers[rollupHash('ada@example.com')]).toBe(2)
    expect(JSON.stringify(today)).not.toContain('ada@example.com')
  })
})

describe('adding summaries up', () => {
  const days = rollupReceiptsByDay(receipts)

  it('gives the same totals whichever way they are grouped', () => {
    const october = rollupMonthFromDays('2026-10', days.values())
    const allAtOnce = mergeRollups('month', 'all', days.values())
    const byMonth = mergeRollups('month', 'all', [
      october,
      rollupMonthFromDays('2026-09', days.values()),
    ])
    expect(october.completedRevenue).toBe(570000)
    expect(byMonth.completedRevenue).toBe(allAtOnce.completedRevenue)
    expect(byMonth.customers).toEqual(allAtOnce.customers)
    expect(byMonth.products).toEqual(allAtOnce.products)
  })

  it('finds returning customers across months', () => {
    const all = mergeRollups('month', 'all', days.values())
    const counts = Object.values(all.customers)
    expect(counts.length).toBe(2)
    expect(counts.filter((n) => n > 1).length).toBe(2)
  })
})

describe('history from summaries and live sales', () => {
  const stored = rollupReceiptsByDay(receipts)
  const storedMonths = ['2026-09', '2026-10'].map((m) => rollupMonthFromDays(m, stored.values()))

  it('never counts a sale twice at the live boundary', () => {
    // Live sales from the 17th on; a stale stored copy of the 17th must be ignored
    const history = buildSalesHistory({
      detailFrom: '2026-10-01',
      liveFrom: '2026-10-17',
      storedMonths,
      storedDays: [...stored.values()],
      liveReceipts: receipts.filter((r) => salesDayKey(r.date)! >= '2026-10-17'),
    })
    const fromReceipts = salesHistoryFromReceipts(receipts, '2026-10-01')
    expect(historyAllTime(history)).toEqual(historyAllTime(fromReceipts))
    expect(historyMonth(history, '2026-09').completedRevenue).toBe(12000)
    expect(historyMonth(history, '2026-10').completedRevenue).toBe(570000)
    expect(historyDays(history, '2026-10-16', '2026-10-17').completedRevenue).toBe(60000)
  })

  it('picks up a sale that only the live list has seen yet', () => {
    const fresh = sale({ date: day('2026-10-17', 15), total: 1000 })
    const history = buildSalesHistory({
      detailFrom: '2026-10-01',
      liveFrom: '2026-10-17',
      storedMonths,
      storedDays: [...stored.values()],
      liveReceipts: [...receipts, fresh].filter((r) => salesDayKey(r.date)! >= '2026-10-17'),
    })
    expect(historyAllTime(history).completedRevenue).toBe(583000)
  })
})
