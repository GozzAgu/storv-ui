/**
 * Warranty cover on sold items.
 *
 * The owner sets how long each category is covered (Settings → Warranty). A sale stores the
 * length each line was sold with, so changing the setting later never changes a past sale. The
 * end date is worked out from that length and the day the sale was paid.
 */

/** 'none', or a number of days ('7d') or months ('12m'). */
export type WarrantyTerm = string

export interface WarrantySettings {
  enabled: boolean
  /** Used for any category without its own length. */
  defaultTerm: WarrantyTerm
  /** Matched by category name, so one choice covers every branch. */
  categories: Array<{ name: string; term: WarrantyTerm }>
}

export const NO_WARRANTY = 'none'
export const MAX_WARRANTY_CATEGORIES = 300

export const WARRANTY_TERM_OPTIONS: Array<{ value: WarrantyTerm; label: string }> = [
  NO_WARRANTY,
  '1d',
  '3d',
  '7d',
  '14d',
  '30d',
  '2m',
  '3m',
  '6m',
  '12m',
  '18m',
  '24m',
  '36m',
].map((value) => ({ value, label: warrantyTermLabel(value) }))

export function isWarrantyTerm(value: unknown): value is WarrantyTerm {
  return typeof value === 'string' && (value === NO_WARRANTY || /^[1-9]\d{0,2}[dm]$/.test(value))
}

export function warrantyTermLabel(term: WarrantyTerm): string {
  const match = /^(\d+)([dm])$/.exec(term)
  if (!match) return 'No warranty'
  const count = Number(match[1])
  if (match[2] === 'm' && count % 12 === 0) {
    return count === 12 ? '1 year' : `${count / 12} years`
  }
  const unit = match[2] === 'm' ? 'month' : 'day'
  return `${count} ${unit}${count === 1 ? '' : 's'}`
}

const nameKey = (name: unknown) =>
  String(name ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()

/** Saved settings, or safe defaults (off) for anything missing or malformed. */
export function resolveWarrantySettings(raw: unknown): WarrantySettings {
  const data = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const categories = new Map<string, { name: string; term: WarrantyTerm }>()
  for (const entry of Array.isArray(data.categories) ? data.categories : []) {
    const name = String(entry?.name ?? '').trim()
    if (name && isWarrantyTerm(entry?.term))
      categories.set(nameKey(name), { name, term: entry.term })
  }
  return {
    enabled: data.enabled === true,
    defaultTerm: isWarrantyTerm(data.defaultTerm) ? data.defaultTerm : NO_WARRANTY,
    categories: [...categories.values()].slice(0, MAX_WARRANTY_CATEGORIES),
  }
}

/** The length chosen for a category by name, if it has its own. */
export function categoryWarrantyTerm(
  settings: WarrantySettings,
  name: unknown
): WarrantyTerm | undefined {
  const key = nameKey(name)
  return key ? settings.categories.find((c) => nameKey(c.name) === key)?.term : undefined
}

/** What a shop typed in a product's own warranty column ("6 months", "1 yr", "No warranty"). */
export function parseWarrantyText(value: unknown): WarrantyTerm | undefined {
  const text = nameKey(value)
  if (!text) return undefined
  if (/^(no|none|nil|n\/a|no warranty|without warranty)$/.test(text)) return NO_WARRANTY
  const match = /^(\d{1,3})\s*-?\s*(day|week|wk|month|mth|mo|year|yr)s?(\s+warranty)?$/.exec(text)
  if (!match) return undefined
  const count = Number(match[1])
  const unit = match[2]!
  const term = unit.startsWith('d')
    ? `${count}d`
    : unit.startsWith('w')
    ? `${count * 7}d`
    : unit.startsWith('m')
    ? `${count}m`
    : `${count * 12}m`
  return count === 0 ? NO_WARRANTY : isWarrantyTerm(term) ? term : undefined
}

/**
 * The length one item is sold with: the product's own warranty, else the closest category that
 * has a length (`categoryNames` runs from the item's category up to the top), else the default.
 */
export function warrantyTermFor(
  settings: WarrantySettings,
  item: Record<string, unknown> | undefined,
  categoryNames: string[]
): WarrantyTerm | undefined {
  if (!settings.enabled) return undefined
  const own = Object.entries(item ?? {}).find(([key]) =>
    /^warranty(period)?$/.test(key.toLowerCase().replace(/[\s_-]/g, ''))
  )
  const fromProduct = parseWarrantyText(own?.[1])
  if (fromProduct) return fromProduct
  for (const name of categoryNames) {
    const term = categoryWarrantyTerm(settings, name)
    if (term) return term
  }
  return settings.defaultTerm
}

/** Serials are matched without spaces and in one case, however they were typed. */
export function serialKey(value: unknown): string {
  return String(value ?? '')
    .replace(/\s+/g, '')
    .toUpperCase()
}

const LAGOS_DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Africa/Lagos',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/** The shop's calendar day as YYYY-MM-DD, whatever the device's time zone. */
export const shopDay = (date: Date) => LAGOS_DAY.format(date)

/** The last covered day (YYYY-MM-DD), or null when there is no cover. */
export function warrantyEndDay(term: unknown, start: Date): string | null {
  if (!isWarrantyTerm(term) || term === NO_WARRANTY || Number.isNaN(start.getTime())) return null
  const [year, month, day] = shopDay(start).split('-').map(Number) as [number, number, number]
  const count = Number(term.slice(0, -1))
  if (term.endsWith('d')) {
    return new Date(Date.UTC(year, month - 1, day + count)).toISOString().slice(0, 10)
  }
  // 31 January + 1 month is the last day of February, not early March.
  const lastDay = new Date(Date.UTC(year, month + count, 0)).getUTCDate()
  return new Date(Date.UTC(year, month - 1 + count, Math.min(day, lastDay)))
    .toISOString()
    .slice(0, 10)
}

/** "12 March 2027" from YYYY-MM-DD. */
export function warrantyDayLabel(day: string): string {
  return new Date(`${day}T12:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  })
}

export type WarrantyState =
  | 'covered'
  | 'expired'
  | 'none'
  | 'not_recorded'
  | 'awaiting_payment'
  | 'returned'

export interface WarrantyStatus {
  state: WarrantyState
  /** Last covered day (YYYY-MM-DD), for covered and expired items. */
  endDay?: string
  label: string
}

export interface WarrantySale {
  status?: string
  /** When it was sold; a sale paid later is covered from `completedAt` instead. */
  date: Date
  completedAt?: Date | null
}

export function warrantyStatus(
  term: unknown,
  sale: WarrantySale,
  now: Date = new Date()
): WarrantyStatus {
  if (sale.status === 'refunded' || sale.status === 'cancelled') {
    return { state: 'returned', label: 'Returned, no longer covered' }
  }
  if (!isWarrantyTerm(term)) return { state: 'not_recorded', label: 'No warranty was recorded' }
  if (term === NO_WARRANTY) return { state: 'none', label: 'Sold without warranty' }
  if (sale.status === 'balance_due' || sale.status === 'pending') {
    return {
      state: 'awaiting_payment',
      label: `${warrantyTermLabel(term)} warranty, starts when paid in full`,
    }
  }
  const endDay = warrantyEndDay(term, sale.completedAt ?? sale.date)
  if (!endDay) return { state: 'not_recorded', label: 'No warranty was recorded' }
  return shopDay(now) <= endDay
    ? { state: 'covered', endDay, label: `Covered until ${warrantyDayLabel(endDay)}` }
    : { state: 'expired', endDay, label: `Expired on ${warrantyDayLabel(endDay)}` }
}

/**
 * The line printed under an item on a receipt. It states the end date rather than "covered", so
 * a printed copy never goes out of date. Null when there is nothing to promise.
 */
export function receiptWarrantyText(term: unknown, sale: WarrantySale): string | null {
  const { state, endDay, label } = warrantyStatus(term, sale)
  if (endDay) return `until ${warrantyDayLabel(endDay)}`
  if (state === 'awaiting_payment') return label.replace(' warranty', '')
  return null
}

/** One sold unit found by its serial number. */
export interface WarrantyMatch extends WarrantyStatus {
  receiptId: string
  receiptNumber: string
  itemName: string
  serialNo: string
  customerName: string
  /** ISO time it was sold. */
  soldAt: string
}

interface SoldLine {
  itemName: string
  serialNo?: string
  warranty?: WarrantyTerm
}

/** The demo's version of the server lookup, over the sales already on the device. */
export function findDemoWarranty(
  receipts: Array<
    WarrantySale & {
      id: string
      receiptNumber: string
      customerName: string
      items: SoldLine[]
    }
  >,
  serial: string
): WarrantyMatch | null {
  const key = serialKey(serial)
  for (const receipt of receipts) {
    const line = receipt.items.find((item) => serialKey(item.serialNo) === key)
    if (!line) continue
    return {
      ...warrantyStatus(line.warranty, receipt),
      receiptId: receipt.id,
      receiptNumber: receipt.receiptNumber,
      itemName: line.itemName,
      serialNo: String(line.serialNo),
      customerName: receipt.customerName,
      soldAt: receipt.date.toISOString(),
    }
  }
  return null
}
