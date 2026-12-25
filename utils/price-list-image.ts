import {
  ASK_FOR_PRICE,
  formatPriceListDate,
  paginatePriceList,
  type PriceListEntry,
  type PriceListTextInput,
} from '~/utils/price-list'

/** WhatsApp Status and Instagram Stories size. */
const WIDTH = 1080
const HEIGHT = 1920
const MARGIN = 64
const CARD_TOP = 380
const CARD_BOTTOM = 1640
const CARD_PAD = 48
const NAME_LINE = 36
const DETAIL_LINE = 30
const ROW_GAP = 20
/** Spare space goes to the rows, up to this much each, so short lists aren't cramped. */
const MAX_EXTRA_GAP = 26
const ROWS_HEIGHT = CARD_BOTTOM - CARD_TOP - CARD_PAD
const FONT = '"Albert Sans Variable", system-ui, sans-serif'

const COLOR = {
  top: '#143f8d',
  bottom: '#0b1220',
  accent: '#3d63f2',
  accentSoft: '#b9c6ff',
  card: '#ffffff',
  ink: '#0b1220',
  muted: '#5b6479',
  line: '#e9edf5',
}

function fit(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text
  let cut = text
  while (cut.length > 1 && ctx.measureText(`${cut}…`).width > maxWidth) cut = cut.slice(0, -1)
  return `${cut.trimEnd()}…`
}

function priceText(input: PriceListTextInput, entry: PriceListEntry): string {
  return entry.price === null ? ASK_FOR_PRICE : input.formatPrice(entry.price)
}

function setPriceFont(ctx: CanvasRenderingContext2D, entry: PriceListEntry) {
  ctx.font = entry.price === null ? `600 28px ${FONT}` : `800 34px ${FONT}`
}

/** Room left for the name and details once the price has taken its share. */
function textWidthFor(
  ctx: CanvasRenderingContext2D,
  input: PriceListTextInput,
  entry: PriceListEntry
): number {
  setPriceFont(ctx, entry)
  const inner = WIDTH - (MARGIN + CARD_PAD) * 2
  return inner - ctx.measureText(priceText(input, entry)).width - 32
}

/** On one line, or on two when they don't fit: never cut off if a second line helps. */
function wrap(
  ctx: CanvasRenderingContext2D,
  text: string,
  separator: string,
  font: string,
  maxWidth: number
): string[] {
  if (!text) return []
  ctx.font = font
  if (ctx.measureText(text).width <= maxWidth) return [text]
  const parts = text.split(separator)
  let first = parts.shift()!
  while (parts.length && ctx.measureText(`${first}${separator}${parts[0]}`).width <= maxWidth) {
    first += `${separator}${parts.shift()}`
  }
  return parts.length ? [first, parts.join(separator)] : [first]
}

function layoutRow(
  ctx: CanvasRenderingContext2D,
  input: PriceListTextInput,
  entry: PriceListEntry
) {
  const textWidth = textWidthFor(ctx, input, entry)
  const name = wrap(ctx, entry.name, ' ', `700 28px ${FONT}`, textWidth)
  const details = wrap(ctx, entry.details, ' · ', `500 24px ${FONT}`, textWidth)
  const textHeight = name.length * NAME_LINE + details.length * DETAIL_LINE
  return { textWidth, name, details, textHeight, height: textHeight + ROW_GAP }
}

/** Shrinks from `size` to `min` before it resorts to cutting the text off. */
function drawFitted(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  font: { weight: number; size: number; min: number }
) {
  let size = font.size
  do {
    ctx.font = `${font.weight} ${size}px ${FONT}`
    if (ctx.measureText(text).width <= maxWidth) break
    size -= 2
  } while (size >= font.min)
  ctx.fillText(fit(ctx, text, maxWidth), x, y)
}

function drawPage(
  ctx: CanvasRenderingContext2D,
  input: PriceListTextInput,
  page: PriceListTextInput['entries'],
  pageNumber: number,
  pageCount: number
) {
  const background = ctx.createLinearGradient(0, 0, 0, HEIGHT)
  background.addColorStop(0, COLOR.top)
  background.addColorStop(1, COLOR.bottom)
  ctx.fillStyle = background
  ctx.fillRect(0, 0, WIDTH, HEIGHT)

  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'
  ctx.fillStyle = '#ffffff'
  drawFitted(ctx, input.shopName.trim(), MARGIN, 250, WIDTH - MARGIN * 2, {
    weight: 800,
    size: 64,
    min: 40,
  })
  ctx.fillStyle = COLOR.accentSoft
  ctx.font = `500 32px ${FONT}`
  ctx.fillText(`Prices for ${formatPriceListDate(input.date)}`, MARGIN, 312)
  if (pageCount > 1) {
    ctx.textAlign = 'right'
    ctx.fillText(`${pageNumber} of ${pageCount}`, WIDTH - MARGIN, 312)
    ctx.textAlign = 'left'
  }

  const rows = page.map((entry) => layoutRow(ctx, input, entry))
  const rowsHeight = rows.reduce((sum, row) => sum + row.height, 0)
  const extra = Math.min(MAX_EXTRA_GAP, Math.max(0, ROWS_HEIGHT - rowsHeight) / page.length)
  const cardHeight = rowsHeight + extra * page.length + CARD_PAD
  ctx.fillStyle = COLOR.card
  ctx.beginPath()
  ctx.roundRect(MARGIN, CARD_TOP, WIDTH - MARGIN * 2, cardHeight, 40)
  ctx.fill()

  const left = MARGIN + CARD_PAD
  const right = WIDTH - MARGIN - CARD_PAD
  let top = CARD_TOP + CARD_PAD / 2
  page.forEach((entry, index) => {
    const rowHeight = rows[index]!.height + extra
    const middle = top + rowHeight / 2
    if (index > 0) {
      ctx.fillStyle = COLOR.line
      ctx.fillRect(left, top, right - left, 2)
    }

    const { textWidth, name, details, textHeight } = rows[index]!
    setPriceFont(ctx, entry)
    ctx.fillStyle = entry.price === null ? COLOR.muted : COLOR.accent
    ctx.textAlign = 'right'
    ctx.fillText(priceText(input, entry), right, middle + 12)
    ctx.textAlign = 'left'

    let y = middle - textHeight / 2
    ctx.fillStyle = COLOR.ink
    for (const line of name) {
      drawFitted(ctx, line, left, y + 28, textWidth, {
        weight: 700,
        size: name.length > 1 ? 30 : 32,
        min: 26,
      })
      y += NAME_LINE
    }
    ctx.fillStyle = COLOR.muted
    for (const line of details) {
      drawFitted(ctx, line, left, y + 23, textWidth, {
        weight: 500,
        size: 25,
        min: 22,
      })
      y += DETAIL_LINE
    }
    top += rowHeight
  })

  const footer = CARD_TOP + cardHeight
  ctx.fillStyle = '#ffffff'
  if (input.phone?.trim()) {
    drawFitted(ctx, `Call or WhatsApp ${input.phone.trim()}`, MARGIN, footer + 64, 952, {
      weight: 700,
      size: 34,
      min: 26,
    })
  }
  ctx.fillStyle = COLOR.accentSoft
  ctx.font = `500 26px ${FONT}`
  ctx.fillText(
    'Prices can change. Message us to confirm.',
    MARGIN,
    footer + (input.phone?.trim() ? 106 : 60)
  )
  ctx.textAlign = 'right'
  ctx.fillText('Made with Storvv', WIDTH - MARGIN, HEIGHT - 120)
  ctx.textAlign = 'left'
}

/** One PNG per page of products. Browser only. Stops early once `isStale` says it's not needed. */
export async function generatePriceListImages(
  input: PriceListTextInput,
  isStale: () => boolean = () => false
): Promise<Blob[]> {
  // Canvas doesn't wait for web fonts; without this the first image falls back to the system font.
  await Promise.all(
    [500, 600, 700, 800].map((weight) => document.fonts?.load(`${weight} 40px ${FONT}`))
  ).catch(() => undefined)

  const measure = document.createElement('canvas').getContext('2d')
  if (!measure) throw new Error('This browser could not create the image.')
  const pages = paginatePriceList(
    input.entries,
    (entry) => layoutRow(measure, input, entry).height,
    ROWS_HEIGHT
  )
  const blobs: Blob[] = []
  for (const [index, page] of pages.entries()) {
    if (isStale()) return blobs
    const canvas = document.createElement('canvas')
    canvas.width = WIDTH
    canvas.height = HEIGHT
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('This browser could not create the image.')
    drawPage(ctx, input, page, index + 1, pages.length)
    blobs.push(
      await new Promise<Blob>((resolve, reject) =>
        canvas.toBlob(
          (blob) =>
            blob ? resolve(blob) : reject(new Error('This browser could not create the image.')),
          'image/png'
        )
      )
    )
  }
  return blobs
}
