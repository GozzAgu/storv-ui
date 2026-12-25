// @vitest-environment node
import { readFileSync, writeFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { jsPDF } from 'jspdf'
import type { AnalyticsReportSnapshot } from '~/utils/analytics-report-export'
import { niceCeiling, renderAnalyticsPdf } from '~/utils/analytics-report-pdf'
import { formatAxisMoney } from '~/utils/format-money'

const naira = (n: number) =>
  new Intl.NumberFormat('en-NG', {
    style: 'currency',
    currency: 'NGN',
    minimumFractionDigits: n % 1 ? 2 : 0,
  }).format(n)

const load = (weight: string) =>
  readFileSync(`public/fonts/receipt/PlusJakartaSans-${weight}.ttf`).toString('base64')
const fonts = { regular: load('Regular'), semibold: load('SemiBold'), bold: load('Bold') }

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const products: Array<[string, number, number]> = [
  ['CRV Honda', 1, 17_000_000],
  ['XPS Dell', 10, 6_300_000],
  ['Iphone 16 Apple', 6, 4_150_000],
  ['Hisense 204', 10, 3_495_000],
  ['Reno X', 1, 350_000],
  ['Zara Trousers', 9, 333_000],
  ['Iphone 12 Apple', 1, 300_000],
  ['Jack & Jones Trouser', 4, 148_000],
  ['Primark Hoody', 3, 60_000],
  ['Iphone 16 Silicon Cases', 7, 49_000],
]

function report(overrides: Partial<AnalyticsReportSnapshot> = {}): AnalyticsReportSnapshot {
  return {
    periodLabel: 'Last 12 months',
    previousPeriodLabel: 'previous 12 months',
    selectedPeriod: 'monthly',
    businessName: 'Onitsha',
    formatCurrency: naira,
    formatReturnDate: () => 'Dec 3, 2026, 02:15 PM',
    formatAxis: (n) => formatAxisMoney(n, '₦'),
    totalRevenue: 32_192_000,
    revenueChange: 18.4,
    totalSales: 53,
    totalOrders: 29,
    averageOrderValue: 1_110_068.97,
    lowStockCount: 0,
    repeatPurchaseRate: 20,
    refundedCount: 1,
    refundAmount: 700_000,
    refundRate: 3.7,
    revenueTrend: months.map((label, i) => ({
      label,
      value: [0, 0, 350, 900, 0, 1200, 2400, 1900, 3100, 17500, 2842, 2000][i]! * 1000,
    })),
    topProducts: products.map(([name, quantity, revenue]) => ({ name, quantity, revenue })),
    paymentMethods: [
      { label: 'Transfer', count: 15, revenue: 24_100_000 },
      { label: 'Cash', count: 9, revenue: 5_900_000 },
      { label: 'Card', count: 3, revenue: 1_492_000 },
    ],
    topCustomers: ['Tunde', 'Tọ́pẹ́ Adébáyọ̀', 'Amaka', 'Joy', 'Musa'].map((name, i) => ({
      name,
      email: `c${i}@example.test`,
      orders: 6 - i,
      totalSpent: 17_350_000 / (i * 3 + 1),
    })),
    recentReturns: [
      { receiptNumber: 'REC-V5NWM8JP', date: new Date(), amount: 700_000, reason: 'Faulty screen' },
    ],
    ...overrides,
  }
}

type Call = { text: string; x: number; y: number; align?: string; width: number }

/** Draws the report and records every piece of text with where it landed. */
function draw(data: AnalyticsReportSnapshot, options = {}, save?: string) {
  const doc = new jsPDF('p', 'mm', 'a4')
  const calls: Call[] = []
  const original = doc.text.bind(doc)
  doc.text = ((text: string, x: number, y: number, o?: { align?: string }) => {
    calls.push({ text, x, y, align: o?.align, width: doc.getTextWidth(text) })
    return original(text, x, y, o as never)
  }) as typeof doc.text
  renderAnalyticsPdf(doc, data, { fonts, ...options })
  if (save && process.env.PDF_OUT) {
    writeFileSync(`${process.env.PDF_OUT}/${save}.pdf`, Buffer.from(doc.output('arraybuffer')))
  }
  return { pages: doc.getNumberOfPages(), calls, texts: calls.map((call) => call.text) }
}

function expectInsidePage(calls: Call[]) {
  for (const { text, x, y, align, width } of calls) {
    const left = align === 'right' ? x - width : align === 'center' ? x - width / 2 : x
    expect(left, text).toBeGreaterThanOrEqual(14)
    expect(left + width, text).toBeLessThanOrEqual(196)
    expect(y, text).toBeLessThanOrEqual(290)
  }
}

describe('sales report PDF', () => {
  it('prints naira amounts in a typeface that has the sign, inside the margins', () => {
    const logo = readFileSync('public/brand/storvv-app-icon.png').toString('base64')
    const { calls, texts, pages } = draw(
      report(),
      { logoDataUrl: `data:image/png;base64,${logo}` },
      'typical'
    )
    expect(texts).toContain('₦32,192,000')
    expect(texts).toContain('18% higher than the previous 12 months')
    expect(pages).toBe(2)
    expectInsidePage(calls)
  })

  it('falls back to NGN when the typeface is unavailable', () => {
    const { texts } = draw(report(), { fonts: null })
    expect(texts).toContain('NGN 32,192,000')
    expect(texts.join('')).not.toContain('₦')
  })

  it('writes dotted vowels the typeface lacks as plain letters', () => {
    expect(draw(report()).texts).toContain('Tope Adébáyo')
  })

  it('keeps every digit and stays on the page with huge figures and long names', () => {
    const { calls, texts } = draw(
      report({
        businessName: 'The Very Long Name Of A Family Trading Company And Sons Limited',
        totalRevenue: 987_654_321_987.25,
        averageOrderValue: 87_654_321_987.25,
        refundAmount: 87_654_321_987.25,
        revenueChange: -42,
        revenueTrend: Array.from({ length: 30 }, (_, i) => ({
          label: `${i + 1} Nov`,
          value: i * 1_000_000,
        })),
        topProducts: products.map(([name], i) => ({
          name: `${name} with a very long description that goes on and on`,
          quantity: 1000 + i,
          revenue: 987_654_321_000 / (i + 1),
        })),
        topCustomers: Array.from({ length: 10 }, (_, i) => ({
          name: `Customer ${i}`,
          email: '',
          orders: 1,
          totalSpent: 1000,
        })),
        recentReturns: Array.from({ length: 10 }, (_, i) => ({
          receiptNumber: `REC-${i}`,
          date: new Date(),
          amount: 5000,
        })),
      }),
      {},
      'extreme'
    )
    expect(texts).toContain('₦987,654,321,987.25')
    expect(texts).toContain('42% lower than the previous 12 months')
    expectInsidePage(calls)
  })

  it('leaves out empty sections', () => {
    const { texts, pages } = draw(
      report({
        totalRevenue: 0,
        revenueChange: 0,
        revenueTrend: months.map((label) => ({ label, value: 0 })),
        topProducts: [],
        topCustomers: [],
        recentReturns: [],
        paymentMethods: [],
      }),
      {},
      'empty'
    )
    expect(pages).toBe(1)
    expect(texts).not.toContain('Revenue over time')
    expect(texts).not.toContain('Top products')
    expect(texts.join(' ')).not.toContain('higher')
  })

  it('rounds the chart ceiling up', () => {
    expect(niceCeiling(17_500_000)).toBe(20_000_000)
    expect(niceCeiling(10_000)).toBe(10_000)
    expect(niceCeiling(0)).toBe(1)
  })
})
