import { describe, expect, it } from 'vitest'
import type { Receipt } from '~/stores/receipts'
import { summarizeDaySales } from '~/utils/day-sales-summary'
import {
  buildDailySummaryEmail,
  dailySummaryHeadline,
  formatSummaryDay,
  type DailySummaryBranch,
} from '~/utils/daily-summary-email'

const money = (n: number) => `₦${n.toLocaleString('en-NG')}`

function sale(at: string, total: number, extra: Partial<Receipt> = {}): Receipt {
  return {
    id: `r-${at}`,
    receiptNumber: at,
    customerName: 'Walk-in',
    customerEmail: '',
    date: new Date(at),
    items: [{ itemId: 'i1', itemName: 'iPhone 13', quantity: 1, price: total }],
    itemsCount: 1,
    total,
    paymentMethod: 'cash',
    status: 'completed',
    createdBy: 'owner',
    createdByUserName: 'Chidi',
    ...extra,
  } as Receipt
}

const lagosDay = (receipts: Receipt[], now = new Date('2026-12-11T19:00:00Z')) =>
  summarizeDaySales(receipts, {
    day: new Date('2026-12-11T12:00:00Z'),
    now,
    viewerUid: 'owner',
    mode: 'everyone',
    canViewStoreTotals: true,
    timeZone: 'Africa/Lagos',
  })

describe('day summary in Lagos time (server runs on UTC)', () => {
  it('counts a late-evening Lagos sale on that day, and a just-after-midnight one on the next', () => {
    const summary = lagosDay(
      [
        sale('2026-12-10T23:30:00Z', 1000), // 00:30 on the 11th in Lagos: counts
        sale('2026-12-11T22:30:00Z', 2000), // 23:30 on the 11th in Lagos: counts
        sale('2026-12-11T23:30:00Z', 4000), // 00:30 on the 12th in Lagos: next day
        sale('2026-12-10T22:30:00Z', 500), // 23:30 on the 10th in Lagos: yesterday
      ],
      new Date('2026-12-12T10:00:00Z')
    )
    expect(summary.count).toBe(2)
    expect(summary.sold).toBe(3000)
    expect(summary.comparison.previousSold).toBe(500)
  })
})

describe('daily summary email', () => {
  const branches: DailySummaryBranch[] = [
    { name: 'Lekki', summary: lagosDay([sale('2026-12-11T10:00:00Z', 450000)]) },
    { name: 'Ikeja', summary: lagosDay([]) },
  ]

  const email = buildDailySummaryEmail({
    businessName: 'Ada <Phones>',
    dayKey: '2026-12-11',
    branches,
    formatMoney: money,
    appUrl: 'https://app.storvv.com/dashboard/receipts',
    settingsUrl: 'https://app.storvv.com/dashboard/settings?tab=daily-summary',
  })

  it('puts the day and headline in the subject', () => {
    expect(formatSummaryDay('2026-12-11')).toBe('Fri 11 Dec')
    expect(email.subject).toBe('Ada <Phones> · Fri 11 Dec: 1 sale · ₦450,000')
  })

  it('lists busy branches and names quiet ones, with a way to turn it off', () => {
    expect(email.text).toContain('Lekki\n1 sale · ₦450,000 sold')
    expect(email.text).toContain('Best sellers: iPhone 13 (1)')
    expect(email.text).toContain('Top staff: Chidi ₦450,000')
    expect(email.text).toContain('No sales: Ikeja')
    expect(email.text).toContain('Turn it off in Settings')
  })

  it('shows VAT collected when a branch has it, and omits it otherwise', () => {
    const vatEmail = buildDailySummaryEmail({
      businessName: 'Ada Phones',
      dayKey: '2026-12-11',
      branches: [
        { name: 'Lekki', summary: lagosDay([sale('2026-12-11T10:00:00Z', 450000, { vatAmount: 31395 })]) },
      ],
      formatMoney: money,
      appUrl: 'https://app.storvv.com/dashboard/receipts',
      settingsUrl: 'https://app.storvv.com/dashboard/settings?tab=daily-summary',
    })
    expect(vatEmail.text).toContain('VAT collected: ₦31,395')
    // The default fixture has no VAT, so the line never appears.
    expect(email.text).not.toContain('VAT collected')
  })

  it('escapes shop names in the HTML', () => {
    expect(email.html).toContain('Ada &lt;Phones&gt;')
    expect(email.html).not.toContain('Ada <Phones>')
  })

  it('compares with yesterday, or says there were no sales', () => {
    const base = { count: 4, sold: 1100, collected: 1100, owed: 0, refunds: 0 }
    expect(dailySummaryHeadline({ ...base, previousSold: 1000 }, money)).toBe(
      '4 sales · ₦1,100 (up 10% on yesterday)'
    )
    expect(dailySummaryHeadline({ ...base, count: 0, sold: 0, previousSold: 900 }, money)).toBe(
      'No sales were recorded today.'
    )
  })
})
