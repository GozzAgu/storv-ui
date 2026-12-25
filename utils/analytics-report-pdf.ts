import type { jsPDF } from 'jspdf'
import type { AnalyticsReportSnapshot } from '~/utils/analytics-report-export'
import {
  RECEIPT_PDF_FAMILY,
  RECEIPT_PDF_FAMILY_SEMI,
  registerReceiptPdfFonts,
  type ReceiptPdfFonts,
} from '~/utils/receipt-pdf'

/**
 * The sales report an owner downloads from Insights (A4): revenue up front, how it moved over the
 * period, then what sold, how people paid, who bought and what came back.
 *
 * Pure: takes plain data and draws it, so it can be tested and rendered outside the app.
 */

type RGB = [number, number, number]
type Weight = 'regular' | 'semibold' | 'bold'
type TextOptions = {
  size: number
  weight?: Weight
  color?: RGB
  align?: 'left' | 'right' | 'center'
  /** Cut with "…" to fit. */
  maxWidth?: number
}
type Column = {
  label: string
  /** Left edge, or right edge when `align` is right. */
  x: number
  width: number
  align?: 'right'
  weight?: Weight
  color?: RGB
}
type Row = {
  cells: string[]
  /** 0 to 1: draws a bar in the table's bar column. */
  share?: number
}

const INK: RGB = [15, 23, 42]
const MUTED: RGB = [100, 116, 139]
const FAINT: RGB = [148, 163, 184]
const RULE: RGB = [226, 232, 240]
const SURFACE: RGB = [246, 248, 252]
const BLUE: RGB = [61, 99, 242]
const BLUE_SOFT: RGB = [226, 232, 254]
const ON_BLUE: RGB = [214, 223, 255]
const BLUE_LINE: RGB = [104, 134, 246]
const WHITE: RGB = [255, 255, 255]

const PAGE_W = 210
const PAGE_H = 297
const LEFT = 16
const RIGHT = PAGE_W - LEFT
const WIDTH = RIGHT - LEFT
const TOP = 14
const BOTTOM = PAGE_H - 20
const ROW_H = 7.9

export function renderAnalyticsPdf(
  doc: jsPDF,
  data: AnalyticsReportSnapshot,
  options: { fonts?: ReceiptPdfFonts | null; logoDataUrl?: string | null; generatedAt?: Date } = {}
): jsPDF {
  const branded = registerReceiptPdfFonts(doc, options.fonts ?? null)
  const businessName = data.businessName?.trim() || 'Storvv'
  const money = data.formatCurrency
  let y = TOP

  /** The typeface has no Yoruba/Igbo dotted vowels; Helvetica has no naira sign either. */
  function printable(value: string): string {
    const text = value
      .normalize('NFC')
      .replace(/[\u1ea0-\u1ef9]/g, (c) => c.normalize('NFD'))
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[\u202f\u00a0]/g, ' ')
    return branded ? text : text.replace(/₦\s?/g, 'NGN ').replace(/₵\s?/g, 'GHS ')
  }

  function font(size: number, weight: Weight) {
    if (branded) {
      if (weight === 'semibold') doc.setFont(RECEIPT_PDF_FAMILY_SEMI, 'normal')
      else doc.setFont(RECEIPT_PDF_FAMILY, weight === 'bold' ? 'bold' : 'normal')
    } else doc.setFont('helvetica', weight === 'regular' ? 'normal' : 'bold')
    doc.setFontSize(size)
  }

  function text(value: string, x: number, baseline: number, o: TextOptions) {
    font(o.size, o.weight ?? 'regular')
    doc.setTextColor(...(o.color ?? INK))
    let out = printable(value)
    if (o.maxWidth && doc.getTextWidth(out) > o.maxWidth) {
      while (out.length > 1 && doc.getTextWidth(`${out}…`) > o.maxWidth) out = out.slice(0, -1)
      out = `${out.trimEnd()}…`
    }
    doc.text(out, x, baseline, { align: o.align ?? 'left' })
  }

  /** Large figures shrink to fit rather than lose digits. */
  function figure(value: string, x: number, baseline: number, maxWidth: number, o: TextOptions) {
    let size = o.size
    font(size, o.weight ?? 'bold')
    const width = doc.getTextWidth(printable(value))
    if (width > maxWidth) size = Math.max(6, (size * maxWidth) / width)
    text(value, x, baseline, { weight: 'bold', ...o, size })
  }

  function box(x: number, top: number, w: number, h: number, color: RGB, radius = 0) {
    if (w <= 0 || h <= 0) return
    doc.setFillColor(...color)
    const r = Math.min(radius, w / 2, h / 2)
    if (r > 0) doc.roundedRect(x, top, w, h, r, r, 'F')
    else doc.rect(x, top, w, h, 'F')
  }

  function rule(top: number, color: RGB = RULE, x1 = LEFT, x2 = RIGHT) {
    doc.setDrawColor(...color)
    doc.setLineWidth(0.2)
    doc.line(x1, top, x2, top)
  }

  /** Moves to a new page unless `height` still fits on this one. */
  function reserve(height: number) {
    if (y + height <= BOTTOM) return
    doc.addPage()
    y = TOP + 4
  }

  function drawHeader() {
    let nameX = LEFT
    if (options.logoDataUrl) {
      try {
        const { width, height, fileType } = doc.getImageProperties(options.logoDataUrl)
        const scale = 13 / Math.max(width, height)
        const [w, h] = [width * scale, height * scale]
        doc.addImage(options.logoDataUrl, fileType, LEFT, y + (13 - h) / 2, w, h, undefined, 'FAST')
        nameX = LEFT + w + 4
      } catch {
        // An unreadable logo never blocks the report.
      }
    }
    const nameWidth = RIGHT - 58 - nameX
    text(businessName, nameX, y + 5.6, { size: 14, weight: 'bold', maxWidth: nameWidth })
    text('Sales report', nameX, y + 11.2, { size: 9, color: MUTED })
    const generated = (options.generatedAt ?? new Date()).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
    text(data.periodLabel, RIGHT, y + 5.6, { size: 10, weight: 'semibold', align: 'right' })
    text(`Generated ${generated}`, RIGHT, y + 11.2, { size: 8, color: MUTED, align: 'right' })
    y += 20
  }

  function drawHero() {
    const h = 53
    const pad = 8
    box(LEFT, y, WIDTH, h, BLUE, 4)
    text('Total revenue', LEFT + pad, y + 10, { size: 9, color: ON_BLUE })
    figure(money(data.totalRevenue), LEFT + pad, y + 21.5, WIDTH - pad * 2, {
      size: 27,
      color: WHITE,
    })
    const change = Math.round(data.revenueChange ?? 0)
    if (change !== 0) {
      const x = LEFT + pad
      const top = y + 25.8
      doc.setFillColor(...WHITE)
      if (change > 0) doc.triangle(x, top + 2.2, x + 2.6, top + 2.2, x + 1.3, top, 'F')
      else doc.triangle(x, top, x + 2.6, top, x + 1.3, top + 2.2, 'F')
      const versus = data.previousPeriodLabel ? ` than the ${data.previousPeriodLabel}` : ''
      text(`${Math.abs(change)}% ${change > 0 ? 'higher' : 'lower'}${versus}`, x + 4, y + 28, {
        size: 8.5,
        weight: 'semibold',
        color: WHITE,
      })
    }
    rule(y + 33.5, BLUE_LINE, LEFT + pad, RIGHT - pad)
    const colW = (WIDTH - pad * 2) / 3
    const facts: Array<[string, string]> = [
      ['Orders', data.totalOrders.toLocaleString('en-GB')],
      ['Average order', money(data.averageOrderValue)],
      ['Units sold', data.totalSales.toLocaleString('en-GB')],
    ]
    facts.forEach(([label, value], i) => {
      const x = LEFT + pad + i * colW
      text(label, x, y + 40, { size: 8, color: ON_BLUE })
      figure(value, x, y + 46.8, colW - 5, { size: 13, color: WHITE })
    })
    y += h + 6
  }

  function drawTiles() {
    const h = 23
    const gap = 5
    const w = (WIDTH - gap * 2) / 3
    const refunds = data.refundedCount
    const tiles: Array<[string, string, string]> = [
      [
        'Refunds',
        money(data.refundAmount),
        refunds > 0
          ? `${refunds} ${refunds === 1 ? 'order' : 'orders'}, ${data.refundRate.toFixed(
              1
            )}% refund rate`
          : 'No refunds in this period',
      ],
      ['Repeat customers', `${data.repeatPurchaseRate.toFixed(1)}%`, 'Bought more than once'],
      [
        'Low stock',
        String(data.lowStockCount),
        data.lowStockCount === 0
          ? 'Nothing running low'
          : `${data.lowStockCount === 1 ? 'Item' : 'Items'} to restock`,
      ],
    ]
    reserve(h)
    tiles.forEach(([label, value, note], i) => {
      const x = LEFT + i * (w + gap)
      box(x, y, w, h, SURFACE, 3)
      text(label, x + 5, y + 6.6, { size: 8, color: MUTED })
      figure(value, x + 5, y + 13.6, w - 10, { size: 13 })
      text(note, x + 5, y + 18.9, { size: 7.5, color: MUTED, maxWidth: w - 10 })
    })
    y += h + 11
  }

  function heading(title: string, note?: string) {
    text(title, LEFT, y, { size: 12, weight: 'bold' })
    if (note) text(note, RIGHT, y, { size: 8, color: MUTED, align: 'right' })
  }

  function drawTrend() {
    const points = data.revenueTrend ?? []
    const max = Math.max(0, ...points.map((point) => point.value))
    if (points.length < 2 || max <= 0) return
    const plotH = 34
    reserve(plotH + 20)
    const best = points.findIndex((point) => point.value === max)
    heading('Revenue over time', `Best: ${points[best]!.label}, ${money(max)}`)
    y += 7
    const base = y + plotH
    const top = niceCeiling(max)
    const axis = data.formatAxis ?? money
    const plotX = LEFT + 14
    for (const step of [0, 0.5, 1]) {
      const lineY = base - plotH * step
      rule(lineY, RULE, plotX, RIGHT)
      text(axis(top * step), plotX - 3, lineY + 1, { size: 7, color: FAINT, align: 'right' })
    }
    const slot = (RIGHT - plotX) / points.length
    const barW = Math.min(slot * 0.62, 9)
    // Thirty daily labels would collide: show every fifth.
    const every = Math.ceil(points.length / 12)
    points.forEach((point, i) => {
      const center = plotX + slot * (i + 0.5)
      const h = point.value > 0 ? Math.max(0.6, (plotH * point.value) / top) : 0
      const radius = Math.min(1.2, h / 2)
      const color = i === best ? BLUE : ([158, 177, 249] as RGB)
      box(center - barW / 2, base - h, barW, h, color, radius)
      // Square off the foot so bars stand on the line.
      box(center - barW / 2, base - radius, barW, radius, color)
      if (i % every === 0) {
        text(point.label, center, base + 4.6, {
          size: 7,
          color: i === best ? INK : MUTED,
          align: 'center',
        })
      }
    })
    y = base + 15
  }

  function drawTable(
    title: string,
    columns: Column[],
    rows: Row[],
    bar?: { x: number; width: number }
  ) {
    if (rows.length === 0) return
    const headH = 13
    const head = (name: string) => {
      heading(name)
      columns.forEach((column) =>
        text(column.label, column.x, y + 7.5, { size: 7.5, color: MUTED, align: column.align })
      )
      rule(y + 10)
      y += 10.4
    }
    // A table stays whole when a page can hold it.
    const full = headH + rows.length * ROW_H
    reserve(full <= BOTTOM - TOP - 4 ? full : headH + ROW_H * 3)
    head(title)
    rows.forEach((row, index) => {
      if (y + ROW_H > BOTTOM) {
        doc.addPage()
        y = TOP + 4
        head(`${title} (continued)`)
      }
      columns.forEach((column, i) =>
        text(row.cells[i] ?? '', column.x, y + 5.2, {
          size: 9,
          weight: column.weight,
          color: column.color,
          align: column.align,
          maxWidth: column.width,
        })
      )
      if (bar && row.share !== undefined) {
        box(bar.x, y + 3.1, bar.width, 1.8, BLUE_SOFT, 0.9)
        const filled = bar.width * Math.min(1, Math.max(0, row.share))
        if (filled > 0) box(bar.x, y + 3.1, Math.max(1.8, filled), 1.8, BLUE, 0.9)
      }
      y += ROW_H
      if (index < rows.length - 1) rule(y, [238, 242, 247])
    })
    y += 12
  }

  function drawFooters() {
    const pages = doc.getNumberOfPages()
    for (let page = 1; page <= pages; page++) {
      doc.setPage(page)
      rule(PAGE_H - 14)
      const line = PAGE_H - 9
      text(`${businessName} · ${data.periodLabel}`, LEFT, line, {
        size: 7.5,
        color: MUTED,
        maxWidth: 72,
      })
      text('Made with Storvv', PAGE_W / 2, line, { size: 7.5, color: FAINT, align: 'center' })
      text(`Page ${page} of ${pages}`, RIGHT, line, { size: 7.5, color: MUTED, align: 'right' })
    }
  }

  const amount = (label: string): Column => ({
    label,
    x: RIGHT,
    width: 42,
    align: 'right',
    weight: 'semibold',
  })
  const rank: Column = { label: '', x: LEFT, width: 6, color: FAINT }
  const shareOf = (value: number, values: number[]) => value / Math.max(1, ...values)

  drawHeader()
  drawHero()
  drawTiles()
  drawTrend()

  const products = data.topProducts.slice(0, 10)
  drawTable(
    'Top products',
    [
      rank,
      { label: 'Product', x: LEFT + 7, width: 66 },
      { label: 'Sold', x: LEFT + 133, width: 16, align: 'right' },
      amount('Revenue'),
    ],
    products.map((product, i) => ({
      cells: [`${i + 1}`, product.name, String(product.quantity), money(product.revenue)],
      share: shareOf(
        product.revenue,
        products.map((p) => p.revenue)
      ),
    })),
    { x: LEFT + 78, width: 36 }
  )

  const payments = data.paymentMethods ?? []
  drawTable(
    'How customers paid',
    [
      { label: 'Method', x: LEFT, width: 72 },
      { label: 'Orders', x: LEFT + 133, width: 16, align: 'right' },
      amount('Amount'),
    ],
    payments.map((method) => ({
      cells: [method.label, String(method.count), money(method.revenue)],
      share: shareOf(
        method.revenue,
        payments.map((m) => m.revenue)
      ),
    })),
    { x: LEFT + 78, width: 36 }
  )

  drawTable(
    'Top customers',
    [
      rank,
      { label: 'Customer', x: LEFT + 7, width: 105 },
      { label: 'Orders', x: LEFT + 133, width: 16, align: 'right' },
      amount('Total spent'),
    ],
    data.topCustomers.slice(0, 10).map((customer, i) => ({
      cells: [`${i + 1}`, customer.name, String(customer.orders), money(customer.totalSpent)],
    }))
  )

  drawTable(
    'Recent returns',
    [
      { label: 'Receipt', x: LEFT, width: 34 },
      { label: 'Date', x: LEFT + 37, width: 42 },
      { label: 'Reason', x: LEFT + 82, width: 52 },
      amount('Refunded'),
    ],
    data.recentReturns.map((ret) => ({
      cells: [
        ret.receiptNumber,
        data.formatReturnDate(ret.date),
        ret.reason || 'Not given',
        money(ret.amount),
      ],
    }))
  )

  drawFooters()
  return doc
}

/** The next round number above `value`, so the chart's top line reads ₦20M rather than ₦17.3M. */
export function niceCeiling(value: number): number {
  if (value <= 0) return 1
  const size = 10 ** Math.floor(Math.log10(value))
  return [1, 2, 4, 5, 8, 10].map((step) => step * size).find((step) => step >= value) ?? value
}
