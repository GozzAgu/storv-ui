import type { InventoryFolder, InventoryItem, TemplateField } from '~/stores/inventory'
import { getInventoryAvailabilityStatus } from '~/utils/inventory-availability'
import {
  quantityFieldName,
  readInventoryUnitPrice,
  unitsForItem,
} from '~/utils/inventory-folder-availability'
import { readExpiryDate } from '~/utils/expiry'
import { isHardDeniedStorefrontField, normalizeStorefrontFieldKey } from '~/utils/storefront-fields'

/**
 * Price list: in-stock products turned into something a shop can post for customers.
 *
 * Everything here ends up in public, so it is allow-only: a product's name, selling price and the
 * handful of specs in SPEC_KEYS. Cost, supplier, IMEI, serial numbers and stock counts never leave.
 */
export interface PriceListEntry {
  key: string
  name: string
  /** "128GB · UK used · Black, Blue" */
  details: string
  /** Null when the product has no selling price yet: shown as "Ask for price". */
  price: number | null
  categoryId: string
  categoryName: string
  /** Last edit to any unit in the row, so prices nobody has touched for a while can be flagged. */
  updatedAt: Date | null
}

export const ASK_FOR_PRICE = 'Ask for price'
export const PRICE_CHECK_DAYS = 14
export const PRICE_LIST_ROWS_PER_IMAGE = 10

const DAY_MS = 86_400_000

/** In the order customers read them. Colours come last, added separately. */
const SPEC_ORDER = [
  'year',
  'trim',
  'mileage',
  'transmission',
  'fuel',
  'storage',
  'ram',
  'size',
  'condition',
] as const
type SpecKind = (typeof SPEC_ORDER)[number] | 'color'

/** Exact field keys only: a loose match could let an "engine number" or "cost condition" out. */
const SPEC_KEYS: Record<SpecKind, string[]> = {
  year: ['year', 'modelyear', 'caryear', 'yearofmanufacture', 'manufactureyear'],
  trim: ['trim', 'trimlevel'],
  mileage: ['mileage', 'mileagekm', 'mileageinkm', 'mileagemiles', 'mileageinmiles', 'odometer'],
  transmission: ['transmission', 'transmissiontype', 'gearbox'],
  fuel: ['fuel', 'fueltype'],
  storage: ['storage', 'storagecapacity', 'storagesize', 'capacity', 'rom'],
  ram: ['ram'],
  condition: ['condition', 'grade'],
  size: ['size', 'screensize'],
  color: ['color', 'colour'],
}

/** A run of 14+ digits is an IMEI, wherever someone typed it. */
const IMEI_LIKE = /\d(?:[\s-]?\d){13,}/g
/** A car's chassis number (VIN): 17 letters and digits mixed. */
const CHASSIS_LIKE = /\b(?=[a-z]*\d)(?=\d*[a-z])[a-hj-npr-z\d]{17}\b/gi

function cleanText(raw: unknown): string {
  if (raw == null || typeof raw === 'object' || typeof raw === 'boolean') return ''
  return String(raw).replace(IMEI_LIKE, '').replace(CHASSIS_LIKE, '').replace(/\s+/g, ' ').trim()
}

const APPLE_PRODUCTS = ['iPhone', 'iPad', 'MacBook', 'AirPods', 'iMac']

/**
 * One spelling for Apple products, which shops type every which way: "Apple Iphone 15promax 256 gb"
 * reads "iPhone 15 Pro Max 256GB". Only spelling changes, never the model, and other brands are
 * left exactly as typed.
 */
export function tidyProductName(raw: string): string {
  let name = raw.replace(/\s+/g, ' ').trim()
  const product = APPLE_PRODUCTS.find((entry) =>
    new RegExp(`^(?:apple )?${entry[0]} ?${entry.slice(1)}(?![a-z])`, 'i').test(name)
  )
  if (!product) return name
  name = name.replace(
    new RegExp(`^(?:apple )?${product[0]} ?${product.slice(1)} ?`, 'i'),
    `${product} `
  )
  return name
    .replace(/(\d) ?(gb|tb)\b/gi, (_, digit, unit) => digit + unit.toUpperCase())
    .replace(/(\d) ?pro ?max\b/gi, '$1 Pro Max')
    .replace(/(\d) ?(pro|plus|mini|max)\b/gi, (_, digit, word) => `${digit} ${capitalize(word)}`)
    .replace(/\b(pro|plus|mini|max|air)\b/gi, capitalize)
    .replace(/^(iPhone )(x|xr|xs|se)\b/i, (_, start, model) => start + model.toUpperCase())
    .trim()
}

function capitalize(word: string): string {
  return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase()
}

/** Lower-case words, with "128 GB" and "128GB" alike, so whole words can be compared. */
function wordsOf(text: string): string {
  return ` ${text
    .toLowerCase()
    .replace(/(\d) (gb|tb)\b/g, '$1$2')
    .split(/[^\p{L}\p{N}.]+/u)
    .filter(Boolean)
    .join(' ')} `
}

function specValue(
  item: InventoryItem,
  fields: Array<Pick<TemplateField, 'name' | 'label'>>,
  kind: SpecKind
): string {
  const wanted = SPEC_KEYS[kind]
  for (const field of fields) {
    if (isHardDeniedStorefrontField(field.name, field.label)) continue
    const matches =
      wanted.includes(normalizeStorefrontFieldKey(field.name)) ||
      wanted.includes(normalizeStorefrontFieldKey(field.label))
    if (!matches) continue
    const text = cleanText(item[field.name])
    if (!text) continue
    const bareNumber = /^\d+$/.test(text)
    if (kind === 'storage') return bareNumber ? `${text}GB` : text
    if (kind === 'mileage' && bareNumber) {
      const amount = Number(text).toLocaleString('en-US')
      if (/km|kilomet/i.test(field.label || field.name)) return `${amount} km`
      if (/miles/i.test(field.label || field.name)) return `${amount} miles`
      return `Mileage ${amount}`
    }
    if (kind === 'ram') return /ram/i.test(text) ? text : `${text}${bareNumber ? 'GB' : ''} RAM`
    return text
  }
  return ''
}

function toDate(value: unknown): Date | null {
  if (!value) return null
  const raw =
    typeof value === 'object' && 'toDate' in value
      ? (value as { toDate: () => Date }).toDate()
      : value
  const date = raw instanceof Date ? raw : new Date(raw as string | number)
  return Number.isNaN(date.getTime()) ? null : date
}

function isForSale(item: InventoryItem, folder: InventoryFolder, now: Date): boolean {
  if (getInventoryAvailabilityStatus(item) !== 'available') return false
  if (unitsForItem(item, Boolean(folder.hasSerialNumbers), quantityFieldName(folder)) < 1) {
    return false
  }
  const expiry = readExpiryDate(item, folder)
  return !expiry || expiry.getTime() >= new Date(now).setHours(0, 0, 0, 0)
}

/**
 * One row per product a customer would see as the same thing: units that share a name, specs and
 * price fold together, and their colours are listed side by side. Cheapest last within a category.
 */
export function buildPriceListEntries(
  folders: InventoryFolder[],
  itemsByFolderId: Record<string, InventoryItem[]>,
  now: Date = new Date()
): PriceListEntry[] {
  const rows = new Map<string, PriceListEntry & { specs: string[]; colors: string[] }>()

  for (const folder of folders) {
    const templateFields = folder.template?.fields ?? []
    for (const item of itemsByFolderId[folder.id] ?? []) {
      if (!isForSale(item, folder, now)) continue
      const name = tidyProductName(
        cleanText(item.name || item.itemName || item.model || item.brand)
      )
      if (!name) continue

      const fields = templateFields.length
        ? templateFields
        : Object.keys(item).map((key) => ({ name: key, label: key }))
      const inName = (value: string) => wordsOf(name).includes(wordsOf(value))
      const specs = SPEC_ORDER.map((kind) => specValue(item, fields, kind)).filter(
        (value) => value && !inName(value)
      )
      const color = specValue(item, fields, 'color')

      const sellPrice = readInventoryUnitPrice(item)
      const price = sellPrice > 0 ? sellPrice : null
      // Name and specs as one run of words: "iPhone 13 128GB" is "iPhone 13" with 128GB storage.
      const key = [folder.id, wordsOf([name, ...specs].join(' ')), price ?? 'ask'].join('|')
      const updatedAt = toDate(item.updatedAt) ?? toDate(item.createdAt)

      const row = rows.get(key) ?? {
        key,
        name,
        details: '',
        price,
        categoryId: folder.id,
        categoryName: folder.name,
        updatedAt: null,
        specs,
        colors: [],
      }
      if (color && !inName(color) && !row.colors.some((c) => wordsOf(c) === wordsOf(color))) {
        row.colors.push(color)
      }
      if (updatedAt && (!row.updatedAt || updatedAt > row.updatedAt)) row.updatedAt = updatedAt
      rows.set(key, row)
    }
  }

  const folderOrder = new Map(folders.map((folder, index) => [folder.id, index]))
  return [...rows.values()]
    .sort(
      (a, b) =>
        folderOrder.get(a.categoryId)! - folderOrder.get(b.categoryId)! ||
        (b.price ?? -1) - (a.price ?? -1) ||
        a.name.localeCompare(b.name)
    )
    .map(({ specs, colors, ...row }) => ({
      ...row,
      details: [...specs, colors.join(', ')].filter(Boolean).join(' · '),
    }))
}

export interface PriceListFilter {
  search?: string
  categoryId?: string
  maxPrice?: number | null
}

export function filterPriceListEntries(
  entries: PriceListEntry[],
  { search, categoryId, maxPrice }: PriceListFilter
): PriceListEntry[] {
  const words = (search ?? '').toLowerCase().split(/\s+/).filter(Boolean)
  return entries.filter((entry) => {
    if (categoryId && entry.categoryId !== categoryId) return false
    if (maxPrice && (entry.price === null || entry.price > maxPrice)) return false
    const text = `${entry.name} ${entry.details} ${entry.categoryName}`.toLowerCase()
    return words.every((word) => text.includes(word))
  })
}

/** Priced rows with no edit of any kind in PRICE_CHECK_DAYS, so their price can't be newer. */
export function untouchedPriceCount(entries: PriceListEntry[], now: Date = new Date()): number {
  const cutoff = now.getTime() - PRICE_CHECK_DAYS * DAY_MS
  return entries.filter(
    (entry) => entry.price !== null && entry.updatedAt && entry.updatedAt.getTime() < cutoff
  ).length
}

/** Even pages, so 11 products make 6 + 5 rather than 10 and a lonely 1. */
export function paginatePriceList<T>(entries: T[], perPage = PRICE_LIST_ROWS_PER_IMAGE): T[][] {
  const pageCount = Math.ceil(entries.length / perPage)
  const pages: T[][] = []
  let start = 0
  for (let page = 0; page < pageCount; page++) {
    const size = Math.ceil((entries.length - start) / (pageCount - page))
    pages.push(entries.slice(start, start + size))
    start += size
  }
  return pages
}

export function formatPriceListDate(date: Date): string {
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
}

export interface PriceListTextInput {
  shopName: string
  phone?: string
  date: Date
  entries: PriceListEntry[]
  formatPrice: (price: number) => string
}

/** WhatsApp-ready text: *bold* markers, grouped under category names when there are several. */
export function buildPriceListText(input: PriceListTextInput): string {
  // A stray * in a product name would break WhatsApp's bold.
  const plain = (text: string) => text.replace(/\*/g, '')
  const lines = [
    `*${plain(input.shopName).trim()}*`,
    `Prices for ${formatPriceListDate(input.date)}`,
  ]
  const grouped = new Set(input.entries.map((entry) => entry.categoryId)).size > 1
  let category = ''
  for (const entry of input.entries) {
    if (entry.categoryId !== category) {
      category = entry.categoryId
      lines.push('')
      if (grouped) lines.push(`*${plain(entry.categoryName)}*`)
    }
    const title = [entry.name, entry.details].filter(Boolean).join(', ').replace(/ · /g, ', ')
    const price = entry.price === null ? ASK_FOR_PRICE : input.formatPrice(entry.price)
    lines.push(`${plain(title)}: *${price}*`)
  }
  lines.push('', 'Prices can change. Message us to confirm.')
  if (input.phone?.trim()) lines.push(`Call or WhatsApp: ${input.phone.trim()}`)
  lines.push('', 'Made with Storvv')
  return lines.join('\n')
}
