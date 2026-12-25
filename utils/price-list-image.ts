import {
  ASK_FOR_PRICE,
  formatPriceListDate,
  paginatePriceList,
  PRICE_LIST_ROWS_PER_IMAGE,
  type PriceListEntry,
  type PriceListTextInput,
} from '~/utils/price-list'

/** WhatsApp Status and Instagram Stories size. */
const WIDTH = 1080
const HEIGHT = 1920
const MARGIN = 64
const CARD_TOP = 420
const CARD_BOTTOM = 1600
const CARD_PAD = 48
/** Two-line details need taller rows, so fewer fit. */
const TALL_ROWS_PER_IMAGE = 7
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
  ctx.font = entry.price === null ? `600 34px ${FONT}` : `800 42px ${FONT}`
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

/** Details on one line, or on two when they're too long: cars have more to say than phones. */
function detailLines(ctx: CanvasRenderingContext2D, details: string, maxWidth: number): string[] {
  if (!details) return []
  ctx.font = `500 26px ${FONT}`
  if (ctx.measureText(details).width <= maxWidth) return [details]
  const parts = details.split(' · ')
  let first = parts.shift()!
  while (parts.length && ctx.measureText(`${first} · ${parts[0]}`).width <= maxWidth) {
    first += ` · ${parts.shift()}`
  }
  return parts.length ? [first, parts.join(' · ')] : [first]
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
  drawFitted(ctx, input.shopName.trim(), MARGIN, 270, WIDTH - MARGIN * 2, {
    weight: 800,
    size: 80,
    min: 48,
  })
  ctx.fillStyle = COLOR.accentSoft
  ctx.font = `500 38px ${FONT}`
  ctx.fillText(`Prices for ${formatPriceListDate(input.date)}`, MARGIN, 344)
  if (pageCount > 1) {
    ctx.textAlign = 'right'
    ctx.fillText(`${pageNumber} of ${pageCount}`, WIDTH - MARGIN, 344)
    ctx.textAlign = 'left'
  }

  // Rows grow a little on short lists; the card only takes the height it needs.
  const available = CARD_BOTTOM - CARD_TOP - CARD_PAD
  const rowHeight = Math.min(150, Math.floor(available / page.length))
  const cardHeight = rowHeight * page.length + CARD_PAD
  ctx.fillStyle = COLOR.card
  ctx.beginPath()
  ctx.roundRect(MARGIN, CARD_TOP, WIDTH - MARGIN * 2, cardHeight, 40)
  ctx.fill()

  const left = MARGIN + CARD_PAD
  const right = WIDTH - MARGIN - CARD_PAD
  page.forEach((entry, index) => {
    const top = CARD_TOP + CARD_PAD / 2 + rowHeight * index
    const middle = top + rowHeight / 2
    if (index > 0) {
      ctx.fillStyle = COLOR.line
      ctx.fillRect(left, top, right - left, 2)
    }

    const textWidth = textWidthFor(ctx, input, entry)
    const details = detailLines(ctx, entry.details, textWidth)
    setPriceFont(ctx, entry)
    ctx.fillStyle = entry.price === null ? COLOR.muted : COLOR.accent
    ctx.textAlign = 'right'
    ctx.fillText(priceText(input, entry), right, middle + 14)
    ctx.textAlign = 'left'

    const nameY = middle + [14, -6, -22][details.length]!
    ctx.fillStyle = COLOR.ink
    drawFitted(ctx, entry.name, left, nameY, textWidth, { weight: 700, size: 40, min: 30 })
    ctx.fillStyle = COLOR.muted
    details.forEach((line, lineIndex) => {
      drawFitted(ctx, line, left, nameY + 44 + lineIndex * 36, textWidth, {
        weight: 500,
        size: details.length > 1 ? 28 : 30,
        min: 26,
      })
    })
  })

  const footer = CARD_TOP + cardHeight
  ctx.fillStyle = '#ffffff'
  if (input.phone?.trim()) {
    drawFitted(ctx, `Call or WhatsApp ${input.phone.trim()}`, MARGIN, footer + 76, 952, {
      weight: 700,
      size: 42,
      min: 30,
    })
  }
  ctx.fillStyle = COLOR.accentSoft
  ctx.font = `500 30px ${FONT}`
  ctx.fillText(
    'Prices can change. Message us to confirm.',
    MARGIN,
    footer + (input.phone?.trim() ? 126 : 70)
  )
  ctx.textAlign = 'right'
  ctx.fillText('Made with Storvv', WIDTH - MARGIN, HEIGHT - 120)
  ctx.textAlign = 'left'
}

/** One PNG per page of products. Browser only. */
export async function generatePriceListImages(input: PriceListTextInput): Promise<Blob[]> {
  // Canvas doesn't wait for web fonts; without this the first image falls back to the system font.
  await Promise.all(
    [500, 600, 700, 800].map((weight) => document.fonts?.load(`${weight} 40px ${FONT}`))
  ).catch(() => undefined)

  const measure = document.createElement('canvas').getContext('2d')
  const tall =
    !!measure &&
    input.entries.some(
      (entry) => detailLines(measure, entry.details, textWidthFor(measure, input, entry)).length > 1
    )
  const pages = paginatePriceList(
    input.entries,
    tall ? TALL_ROWS_PER_IMAGE : PRICE_LIST_ROWS_PER_IMAGE
  )
  const blobs: Blob[] = []
  for (const [index, page] of pages.entries()) {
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
