import type { jsPDF } from 'jspdf'

/**
 * The printable / downloadable / emailed receipt (A4). Laid out like a professional invoice:
 * the shop's letterhead, a clear receipt number and status, who it was for, an itemised table,
 * totals with every amount shown in full (₦7,000,000.00, never "₦7m"), the trade-in taken,
 * the shop's policies, and a footer on every page.
 *
 * Pure: takes plain data and draws it, so it can be tested and rendered outside the app.
 */

export interface ReceiptPdfItem {
  name: string
  /** Short facts printed under the name, e.g. "SN: 1", "Brand: Honda". */
  details: string[]
  quantity: number
  unitPrice: number
  /** Price before a discount, when the line was discounted. */
  originalUnitPrice?: number
  /** e.g. "10% off" or "₦5,000.00 off". */
  discountLabel?: string
  amount: number
}

export type ReceiptPdfStatus = 'completed' | 'pending' | 'refunded' | 'balance_due' | 'cancelled'

export interface ReceiptPdfData {
  store: {
    name: string
    branch?: string
    /** Branch or business address. */
    address?: string
    phone?: string
    email?: string
    /** PNG or JPEG data URL. */
    logoDataUrl?: string | null
  }
  receiptNumber: string
  date: Date
  status: ReceiptPdfStatus
  customer: { name: string; phone?: string; email?: string; address?: string }
  servedBy?: string
  items: ReceiptPdfItem[]
  totals: {
    subtotal: number
    discount?: number
    tradeInCredit?: number
    /** VAT breakdown, when the store charges VAT. `inclusive` means `total` already contains it. */
    vat?: { rate: number; amount: number; mode: 'inclusive' | 'exclusive' }
    total: number
    /** "Total" or "Amount due" (after a trade-in). */
    totalLabel: string
    amountPaid?: number
    balanceDue?: number
  }
  payment: { method: string; split?: Array<{ method: string; amount: number }> }
  tradeIn?: { name: string; category?: string; details: string[] }
  notes?: string
  policies?: Array<{ title: string; text: string }>
  /** ISO 4217 code, e.g. "NGN". Drives the amount in words. */
  currency: string
  /** Formats an amount in full, e.g. ₦7,000,000.00. */
  money: (amount: number) => string
  /** Footer timestamp; defaults to now. */
  generatedAt?: Date
  /** Set when the sale was corrected after it was recorded; printed in the footer. */
  editedAt?: Date
}

/** Font files (base64 TTF) keyed by weight. Without them the built-in Helvetica is used. */
export interface ReceiptPdfFonts {
  regular: string
  semibold: string
  bold: string
}

/** Typeface names registered by `registerReceiptPdfFonts`, shared with the sales report. */
export const RECEIPT_PDF_FAMILY = 'StorvvSans'
export const RECEIPT_PDF_FAMILY_SEMI = 'StorvvSansSemi'

type Weight = 'regular' | 'semibold' | 'bold'
type RGB = [number, number, number]
const INK: RGB = [17, 17, 19]
const TEXT: RGB = [55, 55, 60]
const MUTED: RGB = [100, 100, 108]
const FAINT: RGB = [150, 150, 158]
const RULE: RGB = [212, 212, 216]

const STATUS_STYLE: Record<ReceiptPdfStatus, { label: string; ink: RGB }> = {
  completed: { label: 'PAID', ink: [21, 128, 61] },
  pending: { label: 'PENDING', ink: [161, 98, 7] },
  balance_due: { label: 'BALANCE DUE', ink: [180, 83, 9] },
  refunded: { label: 'REFUNDED', ink: [185, 28, 28] },
  cancelled: { label: 'CANCELLED', ink: [82, 82, 91] },
}

export function registerReceiptPdfFonts(pdf: jsPDF, fonts: ReceiptPdfFonts | null): boolean {
  if (!fonts) return false
  try {
    pdf.addFileToVFS('StorvvSans-Regular.ttf', fonts.regular)
    pdf.addFont('StorvvSans-Regular.ttf', RECEIPT_PDF_FAMILY, 'normal')
    pdf.addFileToVFS('StorvvSans-Bold.ttf', fonts.bold)
    pdf.addFont('StorvvSans-Bold.ttf', RECEIPT_PDF_FAMILY, 'bold')
    pdf.addFileToVFS('StorvvSans-SemiBold.ttf', fonts.semibold)
    pdf.addFont('StorvvSans-SemiBold.ttf', RECEIPT_PDF_FAMILY_SEMI, 'normal')
    return true
  } catch {
    return false
  }
}

/** "Seven million naira only", for the line under the total on naira receipts. */
export function amountInWords(amount: number, currency: string): string | null {
  if (!Number.isFinite(amount) || amount < 0 || amount >= 1e15) return null
  const units: Record<string, [string, string]> = {
    NGN: ['naira', 'kobo'],
    GHS: ['cedis', 'pesewas'],
    USD: ['dollars', 'cents'],
    GBP: ['pounds', 'pence'],
    EUR: ['euros', 'cents'],
  }
  const unit = units[currency.toUpperCase()]
  if (!unit) return null
  const whole = Math.floor(amount + 1e-9)
  const minor = Math.round((amount - whole) * 100)
  const words = numberToWords(whole)
  const head = `${words.charAt(0).toUpperCase()}${words.slice(1)} ${unit[0]}`
  return minor > 0 ? `${head}, ${numberToWords(minor)} ${unit[1]} only` : `${head} only`
}

const ONES = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
]
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
const SCALES: Array<[number, string]> = [
  [1e12, 'trillion'],
  [1e9, 'billion'],
  [1e6, 'million'],
  [1e3, 'thousand'],
]

function underThousand(n: number): string {
  const parts: string[] = []
  const hundreds = Math.floor(n / 100)
  const rest = n % 100
  if (hundreds) parts.push(`${ONES[hundreds]} hundred`)
  if (rest) {
    const tens =
      rest < 20
        ? ONES[rest]!
        : `${TENS[Math.floor(rest / 10)]}${rest % 10 ? `-${ONES[rest % 10]}` : ''}`
    parts.push(hundreds ? `and ${tens}` : tens)
  }
  return parts.join(' ')
}

export function numberToWords(n: number): string {
  n = Math.floor(n)
  if (n === 0) return 'zero'
  const parts: string[] = []
  let rest = n
  for (const [size, name] of SCALES) {
    if (rest >= size) {
      parts.push(`${underThousand(Math.floor(rest / size))} ${name}`)
      rest %= size
    }
  }
  if (rest)
    parts.push(parts.length && rest < 100 ? `and ${underThousand(rest)}` : underThousand(rest))
  return parts.join(' ').replace(/\s+/g, ' ').trim()
}

// Code 128 bar/space widths for values 0–106 (103–105 are the start codes, 106 is stop).
const CODE128 = [
  '212222',
  '222122',
  '222221',
  '121223',
  '121322',
  '131222',
  '122213',
  '122312',
  '132212',
  '221213',
  '221312',
  '231212',
  '112232',
  '122132',
  '122231',
  '113222',
  '123122',
  '123221',
  '223211',
  '221132',
  '221231',
  '213212',
  '223112',
  '312131',
  '311222',
  '321122',
  '321221',
  '312212',
  '322112',
  '322211',
  '212123',
  '212321',
  '232121',
  '111323',
  '131123',
  '131321',
  '112313',
  '132113',
  '132311',
  '211313',
  '231113',
  '231311',
  '112133',
  '112331',
  '132131',
  '113123',
  '113321',
  '133121',
  '313121',
  '211331',
  '231131',
  '213113',
  '213311',
  '213131',
  '311123',
  '311321',
  '331121',
  '312113',
  '312311',
  '332111',
  '314111',
  '221411',
  '431111',
  '111224',
  '111422',
  '121124',
  '121421',
  '141122',
  '141221',
  '112214',
  '112412',
  '122114',
  '122411',
  '142112',
  '142211',
  '241211',
  '221114',
  '413111',
  '241112',
  '134111',
  '111242',
  '121142',
  '121241',
  '114212',
  '124112',
  '124211',
  '411212',
  '421112',
  '421211',
  '212141',
  '214121',
  '412121',
  '111143',
  '111341',
  '131141',
  '114113',
  '114311',
  '411113',
  '411311',
  '113141',
  '114131',
  '311141',
  '411131',
  '211412',
  '211214',
  '211232',
  '2331112',
]

/**
 * Code 128 (set B) for the receipt number, as alternating bar/space widths in modules, starting
 * with a bar. Null when the text has characters set B can't hold.
 */
export function code128B(value: string): number[] | null {
  if (!value || !/^[\x20-\x7e]+$/.test(value)) return null
  const codes = [104, ...Array.from(value, (ch) => ch.charCodeAt(0) - 32)]
  const check = codes.reduce((sum, code, i) => sum + code * (i === 0 ? 1 : i), 0) % 103
  return [...codes, check, 106].flatMap((code) => Array.from(CODE128[code]!, Number))
}

/** Exposed for tests: every symbol is 11 modules wide (the stop is 13) and none repeat. */
export const CODE128_PATTERNS: readonly string[] = CODE128

function formatDateTime(date: Date): { date: string; time: string } {
  return {
    date: date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
    time: date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
  }
}

export function renderReceiptPdf(pdf: jsPDF, data: ReceiptPdfData, fonts: ReceiptPdfFonts | null) {
  const hasFonts = registerReceiptPdfFonts(pdf, fonts)
  // Helvetica can't draw ₦: spell the code instead of printing a broken glyph.
  const money = (n: number) => {
    const text = data.money(n)
    return hasFonts ? text : text.replace(/₦\s?/g, 'NGN ')
  }
  const font = (weight: Weight) => {
    if (!hasFonts) pdf.setFont('helvetica', weight === 'regular' ? 'normal' : 'bold')
    else if (weight === 'semibold') pdf.setFont(RECEIPT_PDF_FAMILY_SEMI, 'normal')
    else pdf.setFont(RECEIPT_PDF_FAMILY, weight === 'bold' ? 'bold' : 'normal')
  }

  const W = pdf.internal.pageSize.getWidth()
  const H = pdf.internal.pageSize.getHeight()
  const M = 16
  const R = W - M
  const CW = W - M * 2
  /** Left edge of the right-hand column (shop, receipt facts, totals, payment details). */
  const RX = M + CW * 0.54
  const FOOTER_SPACE = 30
  let y = M

  const text = (
    value: string,
    x: number,
    yy: number,
    opts: { size: number; weight?: Weight; ink?: RGB; align?: 'left' | 'right' | 'center' }
  ) => {
    font(opts.weight ?? 'regular')
    pdf.setFontSize(opts.size)
    const ink = opts.ink ?? TEXT
    pdf.setTextColor(ink[0], ink[1], ink[2])
    // Helvetica has no true minus sign: a hyphen reads the same and prints cleanly
    const printable = hasFonts ? value : value.replace(/−/g, '-')
    pdf.text(printable, x, yy, { align: opts.align ?? 'left' })
  }
  const wrap = (value: string, width: number, size: number, weight: Weight = 'regular') => {
    font(weight)
    pdf.setFontSize(size)
    return pdf.splitTextToSize(value, width) as string[]
  }
  const rule = (yy: number, x1 = M, x2 = R, width = 0.2, c: RGB = RULE) => {
    pdf.setDrawColor(c[0], c[1], c[2])
    pdf.setLineWidth(width)
    pdf.line(x1, yy, x2, yy)
  }
  /** A section heading over a dark rule, like the headings on a printed invoice. */
  const heading = (title: string, x1: number, x2: number, yy: number) => {
    rule(yy, x1, x2, 0.35, INK)
    text(title, x1, yy + 4.6, { size: 8, weight: 'bold', ink: INK })
    return yy + 9.5
  }
  /** "Label  :  value" rows, the label column fixed so the colons line up. */
  const facts = (rows: Array<[string, string, RGB?]>, x1: number, x2: number, yy: number) => {
    const colonX = x1 + 27
    for (const [name, value, ink] of rows) {
      text(name, x1, yy, { size: 8, ink: MUTED })
      text(':', colonX, yy, { size: 8, ink: MUTED })
      const lines = wrap(value, x2 - colonX - 4, 8, 'semibold')
      lines.forEach((line, i) => {
        text(line, colonX + 3.5, yy + i * 3.8, { size: 8, weight: 'semibold', ink: ink ?? INK })
      })
      yy += 3.8 * lines.length + 1.1
    }
    return yy
  }
  /** Label on the left, amount on the right, across x1..x2. */
  const amountRow = (
    name: string,
    value: string,
    x1: number,
    x2: number,
    yy: number,
    opts: { size?: number; weight?: Weight; ink?: RGB } = {}
  ) => {
    const size = opts.size ?? 8.5
    text(name, x1, yy, { size, weight: opts.weight, ink: opts.weight ? INK : TEXT })
    text(value, x2, yy, { size, weight: opts.weight, ink: opts.ink ?? INK, align: 'right' })
  }

  const status = STATUS_STYLE[data.status] ?? STATUS_STYLE.completed
  const when = formatDateTime(data.date)

  // ── Header: receipt number and barcode (left), the shop (right) ──────────
  text('Receipt', M, y + 5, { size: 15, weight: 'bold', ink: INK })
  font('bold')
  pdf.setFontSize(15)
  text(data.receiptNumber, M + pdf.getTextWidth('Receipt') + 3, y + 5, {
    size: 15,
    weight: 'bold',
    ink: INK,
  })
  let ly = y + 8.5
  const bars = code128B(data.receiptNumber)
  if (bars) {
    const modules = bars.reduce((a, b) => a + b, 0)
    const unit = Math.min(0.3, (RX - M - 12) / modules)
    let bx = M
    pdf.setFillColor(INK[0], INK[1], INK[2])
    bars.forEach((width, i) => {
      if (i % 2 === 0) pdf.rect(bx, ly, width * unit, 9, 'F')
      bx += width * unit
    })
    ly += 9
  }

  // The shop: logo, name, branch, address and contact
  let sx = RX
  let ry = y
  if (data.store.logoDataUrl) {
    try {
      const format = /^data:image\/jpe?g/i.test(data.store.logoDataUrl) ? 'JPEG' : 'PNG'
      pdf.addImage(data.store.logoDataUrl, format, RX, y, 15, 15, undefined, 'FAST')
      sx = RX + 19
    } catch {
      /* no logo */
    }
  }
  const shopLines: Array<[string, number, Weight, RGB]> = [
    [data.store.name || 'Store', 12, 'bold', INK],
  ]
  if (data.store.branch) shopLines.push([data.store.branch, 8, 'semibold', TEXT])
  if (data.store.address) shopLines.push([data.store.address, 8, 'regular', MUTED])
  const contact = [data.store.phone, data.store.email].filter(Boolean).join('  ·  ')
  if (contact) shopLines.push([contact, 8, 'regular', MUTED])
  let shopY = y + 4.5
  for (const [value, size, weight, ink] of shopLines) {
    for (const line of wrap(value, R - sx, size, weight)) {
      text(line, sx, shopY, { size, weight, ink })
      shopY += size === 12 ? 5.4 : 3.8
    }
  }
  ry = Math.max(shopY, y + 17) + 3

  // Receipt facts under the shop
  rule(ry, RX, R, 0.35, INK)
  ry += 5
  const paymentMethod = data.payment.split?.length ? 'Split payment' : data.payment.method || 'Cash'
  ry = facts(
    [
      ['Receipt no.', data.receiptNumber],
      ['Date', when.date],
      ['Time', when.time],
      ...(data.servedBy ? ([['Served by', data.servedBy]] as Array<[string, string]>) : []),
      ['Payment', paymentMethod],
      ['Currency', data.currency],
      ['Status', status.label, status.ink],
    ],
    RX,
    R,
    ry
  )
  ry += 0.5
  rule(ry, RX, R, 0.35, INK)

  // Who it's for, under the barcode
  ly += 9
  text('Billed to', M, ly, { size: 8, weight: 'bold', ink: INK })
  ly += 4.6
  const billed: Array<[string, Weight, RGB]> = [
    [data.customer.name || 'Walk-in customer', 'semibold', INK],
    ...[data.customer.phone, data.customer.email, data.customer.address]
      .filter((v): v is string => !!v && !!v.trim())
      .map((v): [string, Weight, RGB] => [v, 'regular', TEXT]),
  ]
  for (const [value, weight, ink] of billed) {
    for (const line of wrap(value, RX - M - 10, 8.5, weight)) {
      text(line, M, ly, { size: 8.5, weight, ink })
      ly += 4.1
    }
  }

  y = Math.max(ly, ry) + 10

  // ── Items ──────────────────────────────────────────────────────────────
  const hasDiscount = data.items.some(
    (item) => item.originalUnitPrice && item.originalUnitPrice > item.unitPrice
  )
  const numX = M
  const nameX = M + 7
  const amountX = R
  const discX = R - CW * 0.17
  const unitX = hasDiscount ? discX - CW * 0.16 : R - CW * 0.2
  const qtyX = unitX - CW * 0.17
  const nameW = qtyX - nameX - 12

  const tableHead = () => {
    const hy = y
    text('#', numX, hy, { size: 8, weight: 'bold', ink: INK })
    text('Item', nameX, hy, { size: 8, weight: 'bold', ink: INK })
    text('Qty', qtyX, hy, { size: 8, weight: 'bold', ink: INK, align: 'right' })
    text('Unit price', unitX, hy, { size: 8, weight: 'bold', ink: INK, align: 'right' })
    if (hasDiscount)
      text('Discount', discX, hy, { size: 8, weight: 'bold', ink: INK, align: 'right' })
    text('Amount', amountX, hy, { size: 8, weight: 'bold', ink: INK, align: 'right' })
    rule(hy + 2.6, M, R, 0.35, INK)
    y = hy + 7.6
  }
  const ensure = (needed: number, repeatHead = false) => {
    if (y + needed <= H - FOOTER_SPACE) return
    pdf.addPage()
    y = M + 4
    if (repeatHead) tableHead()
  }

  tableHead()
  data.items.forEach((item, index) => {
    const nameLines = wrap(item.name, nameW, 9, 'semibold')
    const detailLines = item.details.flatMap((d) => wrap(d, nameW, 7.5))
    const blockH = nameLines.length * 4.3 + detailLines.length * 3.5
    ensure(blockH + 4, true)

    let iy = y
    text(String(index + 1), numX, iy, { size: 8.5, ink: MUTED })
    nameLines.forEach((line) => {
      text(line, nameX, iy, { size: 9, weight: 'semibold', ink: INK })
      iy += 4.3
    })
    detailLines.forEach((line) => {
      text(line, nameX, iy - 0.5, { size: 7.5, ink: MUTED })
      iy += 3.5
    })

    const discounted = item.originalUnitPrice && item.originalUnitPrice > item.unitPrice
    text(String(item.quantity), qtyX, y, { size: 8.5, ink: INK, align: 'right' })
    text(money(discounted ? item.originalUnitPrice! : item.unitPrice), unitX, y, {
      size: 8.5,
      ink: INK,
      align: 'right',
    })
    if (hasDiscount) {
      text(
        discounted ? `−${money((item.originalUnitPrice! - item.unitPrice) * item.quantity)}` : '-',
        discX,
        y,
        { size: 8.5, ink: discounted ? INK : FAINT, align: 'right' }
      )
      if (discounted && item.discountLabel?.includes('%')) {
        text(item.discountLabel, discX, y + 3.8, { size: 7, ink: MUTED, align: 'right' })
      }
    }
    text(money(item.amount), amountX, y, {
      size: 8.5,
      weight: 'semibold',
      ink: INK,
      align: 'right',
    })

    y = Math.max(iy, y + 4.5) + 1.2
    rule(y - 2.2, M, R, 0.15)
    y += 3
  })

  // ── Totals (right) and the amount in words (left) ───────────────────────
  const words = amountInWords(data.totals.total, data.currency)
  const rows: Array<[string, string]> = [['Subtotal', money(data.totals.subtotal)]]
  if (data.totals.discount) rows.push(['Discount', `−${money(data.totals.discount)}`])
  if (data.totals.tradeInCredit)
    rows.push(['Trade-in credit', `−${money(data.totals.tradeInCredit)}`])
  if (data.totals.vat)
    rows.push([
      `VAT (${data.totals.vat.rate}%)${data.totals.vat.mode === 'inclusive' ? ' incl.' : ''}`,
      money(data.totals.vat.amount),
    ])
  ensure(rows.length * 5 + 20)
  y += 1
  let ty = y
  for (const [name, value] of rows) {
    amountRow(name, value, RX, R, ty)
    ty += 5
  }
  rule(ty - 2, RX, R, 0.35, INK)
  ty += 3.4
  amountRow(data.totals.totalLabel, money(data.totals.total), RX, R, ty, {
    size: 10.5,
    weight: 'bold',
  })
  ty += 2.6
  rule(ty, RX, R, 0.35, INK)
  rule(ty + 0.9, RX, R, 0.35, INK)
  ty += 0.9

  let wy = y
  if (words) {
    wy = heading('Amount in words', M, RX - 10, y - 3.6)
    for (const line of wrap(words, RX - M - 10, 8.5, 'semibold')) {
      text(line, M, wy, { size: 8.5, weight: 'semibold', ink: INK })
      wy += 4.1
    }
  }
  y = Math.max(ty, wy) + 9

  // ── Payment details (right) and the trade-in received (left) ───────────
  const payRows: Array<[string, string]> = [['Order total', money(data.totals.total)]]
  let outstanding: number | null = null
  if (data.totals.balanceDue !== undefined) {
    payRows.push([`Amount paid (${paymentMethod})`, money(data.totals.amountPaid ?? 0)])
    outstanding = data.totals.balanceDue
  } else if (data.status === 'completed') {
    if (data.payment.split?.length) {
      for (const part of data.payment.split)
        payRows.push([`Paid (${part.method})`, money(part.amount)])
    } else {
      payRows.push([`Amount paid (${paymentMethod})`, money(data.totals.total)])
    }
    outstanding = 0
  } else {
    payRows.push(['Status', status.label])
  }

  const tradeDetails = data.tradeIn
    ? data.tradeIn.details.flatMap((d) => wrap(d, RX - M - 10, 7.5))
    : []
  ensure(Math.max(payRows.length * 5 + 22, data.tradeIn ? 20 + tradeDetails.length * 3.5 : 0))
  let py = heading('Payment details', RX, R, y)
  for (const [name, value] of payRows) {
    amountRow(name, value, RX, R, py, { ink: name === 'Status' ? status.ink : INK })
    py += 5
  }
  if (outstanding !== null) {
    rule(py - 2, RX, R, 0.35, INK)
    py += 3.2
    amountRow('Outstanding', money(outstanding), RX, R, py, {
      size: 9,
      weight: 'bold',
      ink: outstanding > 0 ? status.ink : INK,
    })
    py += 2.4
    rule(py, RX, R, 0.35, INK)
  }

  let tyy = y
  if (data.tradeIn) {
    tyy = heading(
      `Trade-in received${data.tradeIn.category ? `  ·  ${data.tradeIn.category}` : ''}`,
      M,
      RX - 10,
      y
    )
    text(data.tradeIn.name, M, tyy, { size: 9, weight: 'semibold', ink: INK })
    if (data.totals.tradeInCredit) {
      text(`−${money(data.totals.tradeInCredit)}`, RX - 10, tyy, {
        size: 9,
        weight: 'semibold',
        ink: INK,
        align: 'right',
      })
    }
    tyy += 4.3
    for (const line of tradeDetails) {
      text(line, M, tyy - 0.5, { size: 7.5, ink: MUTED })
      tyy += 3.5
    }
  }
  y = Math.max(py, tyy) + 10

  // ── Notes and the shop's policies, as small print ───────────────────────
  const blocks = [
    ...(data.notes?.trim() ? [{ title: 'Notes', text: data.notes.trim() }] : []),
    ...(data.policies ?? []).filter((p) => p.text.trim()),
  ]
  if (blocks.length) {
    ensure(16)
    rule(y - 4.5, M, R, 0.2)
  }
  for (const block of blocks) {
    const lines = wrap(block.text, CW, 7.5)
    ensure(6 + Math.min(lines.length, 3) * 3.4)
    text(block.title, M, y, { size: 7.5, weight: 'bold', ink: INK })
    y += 3.6
    for (const line of lines) {
      ensure(3.6)
      text(line, M, y, { size: 7.5, ink: TEXT })
      y += 3.4
    }
    y += 2.6
  }

  // ── Footer on every page ───────────────────────────────────────────────
  const stamp = (d: Date) =>
    d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  const footer = (page: number, pages: number) => {
    const fy = H - 22
    rule(fy, M, R, 0.35, INK)
    text(data.store.name || 'Store', M, fy + 5, { size: 8, weight: 'bold', ink: INK })
    const sub = [data.store.branch, data.store.address].filter(Boolean).join('  ·  ')
    if (sub) text(wrap(sub, CW * 0.6, 7)[0]!, M, fy + 8.8, { size: 7, ink: MUTED })
    if (contact) text(contact, M, fy + 12.4, { size: 7, ink: MUTED })
    text('Thank you for your business.', R, fy + 5, {
      size: 8,
      weight: 'semibold',
      ink: INK,
      align: 'right',
    })
    text(`Page ${page} of ${pages}`, R, fy + 8.8, { size: 7, ink: MUTED, align: 'right' })
    const edited = data.editedAt ? `  ·  Edited ${stamp(data.editedAt)}` : ''
    text(
      `${data.receiptNumber}${edited}  ·  Issued with Storvv on ${stamp(
        data.generatedAt ?? new Date()
      )}  ·  storvv.com`,
      R,
      fy + 12.4,
      { size: 6.5, ink: FAINT, align: 'right' }
    )
  }
  const pages = pdf.getNumberOfPages()
  for (let page = 1; page <= pages; page++) {
    pdf.setPage(page)
    footer(page, pages)
  }
  return pdf
}

let fontCache: Promise<ReceiptPdfFonts | null> | null = null

/** Loads the receipt typeface from /fonts/receipt once per session. Null if it can't be fetched. */
export function loadReceiptPdfFonts(): Promise<ReceiptPdfFonts | null> {
  if (fontCache) return fontCache
  const get = async (weight: string) => {
    const res = await fetch(`/fonts/receipt/PlusJakartaSans-${weight}.ttf`)
    if (!res.ok) throw new Error(`font ${weight}: ${res.status}`)
    const bytes = new Uint8Array(await res.arrayBuffer())
    let binary = ''
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
    }
    return btoa(binary)
  }
  fontCache = Promise.all([get('Regular'), get('SemiBold'), get('Bold')])
    .then(([regular, semibold, bold]) => ({ regular, semibold, bold }))
    .catch((err) => {
      console.warn('[receipt-pdf] typeface unavailable, using Helvetica', err)
      fontCache = null
      return null
    })
  return fontCache
}
