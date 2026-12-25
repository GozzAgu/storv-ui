import type { InventoryFolder, InventoryItem, TemplateField } from '~/stores/inventory'
import { getInventoryAvailabilityStatus } from '~/utils/inventory-availability'
import {
  quantityFieldName,
  readInventoryUnitPrice,
  unitsForItem,
} from '~/utils/inventory-folder-availability'
import { readExpiryDate } from '~/utils/expiry'
import {
  canAllowlistStorefrontField,
  isHardDeniedStorefrontField,
  normalizeStorefrontFieldKey,
} from '~/utils/storefront-fields'

/**
 * Price list: in-stock products turned into something a shop can post for customers.
 *
 * Everything here ends up in public, so it is allow-only: a product's name, brand, model, selling
 * price, the specs in SPEC_KEYS, and any extra column the shop ticks itself (see
 * `extraDetailColumns`). Cost, supplier, IMEI, serial numbers and stock counts never leave.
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
  /** Every category with units in this row: a parent and its subcategory can hold the same thing. */
  categoryIds: string[]
  /** Units behind this row, so a ticked product stays ticked when rows regroup. */
  itemIds: string[]
  /** Last edit to any unit in the row, so prices nobody has touched for a while can be flagged. */
  updatedAt: Date | null
}

export const ASK_FOR_PRICE = 'Ask for price'
export const PRICE_CHECK_DAYS = 14

const DAY_MS = 86_400_000

/** In the order customers read them. Colours come last, added separately. */
const SPEC_ORDER = [
  'year',
  'trim',
  'mileage',
  'transmission',
  'fuel',
  'enginesize',
  'type',
  'processor',
  'ram',
  'storage',
  'graphics',
  'power',
  'size',
  'volume',
  'material',
  'specs',
  'battery',
  'condition',
  'warranty',
] as const
type SpecKind = (typeof SPEC_ORDER)[number] | 'brand' | 'model' | 'color'

/** Exact field keys only: a loose match could let an "engine number" or "cost condition" out. */
const SPEC_KEYS: Record<SpecKind, string[]> = {
  brand: ['brand', 'brandname', 'make', 'manufacturer'],
  model: ['model', 'modelname', 'modelno', 'modelnumber', 'productmodel', 'series'],
  enginesize: ['enginesize', 'enginecapacity'],
  type: ['type', 'producttype', 'bodytype', 'style'],
  processor: ['processor', 'cpu', 'chip', 'chipset'],
  graphics: ['graphics', 'graphicscard', 'gpu'],
  power: ['power', 'horsepower', 'hp', 'wattage', 'watts', 'btu', 'kva', 'voltage'],
  volume: ['volume', 'weight', 'litres', 'liters'],
  material: ['material', 'fabric'],
  specs: ['spec', 'specs', 'specification', 'specifications'],
  battery: ['batteryhealth', 'batterycapacity', 'battery'],
  warranty: ['warranty', 'warrantyperiod'],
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

/** What people type to get past a required column. */
const BLANK_VALUE = /^(?:n\/?a|nil|none|null|undefined|unknown|[-.\s]+)$/i

function cleanText(raw: unknown): string {
  if (raw == null || typeof raw === 'object' || typeof raw === 'boolean') return ''
  const text = String(raw)
    .replace(IMEI_LIKE, '')
    .replace(CHASSIS_LIKE, '')
    .replace(/\s+/g, ' ')
    .trim()
  return BLANK_VALUE.test(text) ? '' : text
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

type DetailField = Pick<TemplateField, 'name' | 'label'>

function fieldKeys(field: DetailField): string[] {
  return [normalizeStorefrontFieldKey(field.name), normalizeStorefrontFieldKey(field.label)]
}

/** A bare number here needs its column name: "Capacity: 200", "Horsepower: 1.5". */
const MEASURES = new Set<SpecKind>(['storage', 'power', 'volume', 'enginesize', 'size'])

const KNOWN_KEYS = new Set(Object.values(SPEC_KEYS).flat())

/** Never offered, even as a choice: money, identifiers, stock counts, people and access codes. */
const PRIVATE_COLUMN =
  /cost|price|amount|profit|margin|paid|balance|serial|imei|chassis|vin$|engineno|enginenumber|supplier|vendor|customer|buyer|seller|boughtfrom|phone|email|address|password|passcode|quantity|qty|stock|sku|barcode/

export interface PriceListColumn {
  key: string
  label: string
}

function extraFields(folder: InventoryFolder): TemplateField[] {
  return (folder.template?.fields ?? []).filter((field) => {
    if (field.unique || field.type === 'date' || field.type === 'currency') return false
    if (!canAllowlistStorefrontField(field.name, field.label)) return false
    const keys = fieldKeys(field)
    return !keys.some((key) => KNOWN_KEYS.has(key) || PRIVATE_COLUMN.test(key))
  })
}

/**
 * The shop's own columns that could be shown but aren't by default, because only the shop knows
 * whether "Location" means a city or a shelf. Same-named columns in several categories are one.
 */
export function extraDetailColumns(
  folders: InventoryFolder[],
  itemsByFolderId: Record<string, InventoryItem[]>,
  now: Date = new Date()
): PriceListColumn[] {
  const columns = new Map<string, PriceListColumn>()
  for (const folder of folders) {
    const items = (itemsByFolderId[folder.id] ?? []).filter((item) => isForSale(item, folder, now))
    for (const field of extraFields(folder)) {
      const label = field.label || field.name
      const key = normalizeStorefrontFieldKey(label)
      if (!columns.has(key) && items.some((item) => extraValue(item, field))) {
        columns.set(key, { key, label })
      }
    }
  }
  return [...columns.values()]
}

function extraValue(item: InventoryItem, field: TemplateField): string {
  const raw = item[field.name]
  const label = field.label || field.name
  if (typeof raw === 'boolean') return raw ? label : ''
  const text = cleanText(raw)
  // "4" means nothing on its own; "Doors: 4" does.
  return /^[\d.,]+$/.test(text) ? `${label}: ${text}` : text
}

/**
 * What a customer would call it. Shops often keep "Lexus" as the product and "IS 250" as the
 * model, or a bare "Air Conditioners" with the brand in its own column, so the three are joined
 * without repeating a word: "Lexus IS 250", "LG Dual Inverter".
 */
function productTitle(
  name: string,
  brand: string,
  model: string,
  categoryName: string
): { title: string; kind: string } {
  const missing = (text: string, from: string) =>
    text
      .split(' ')
      .filter((word) => wordsOf(word).trim() && !wordsOf(from).includes(wordsOf(word)))
      .join(' ')
  const singular = (text: string) => wordsOf(text).trim().replace(/s$/, '')
  // The product is only the category's name: it adds nothing to the title, so it leads the details.
  if (name && brand && model && singular(name) === singular(categoryName)) {
    return { title: [brand, missing(model, brand)].filter(Boolean).join(' '), kind: name }
  }
  const branded = [missing(brand, `${name} ${model}`) && brand, name].filter(Boolean).join(' ')
  return { title: [branded, missing(model, branded)].filter(Boolean).join(' '), kind: '' }
}

function specValue(item: InventoryItem, fields: DetailField[], kind: SpecKind): string {
  const wanted = SPEC_KEYS[kind]
  for (const field of fields) {
    if (isHardDeniedStorefrontField(field.name, field.label)) continue
    // What the shop calls the column wins: the built-in "brand" column is often renamed "Model".
    const [nameKey, labelKey] = fieldKeys(field)
    const known = KNOWN_KEYS.has(labelKey!) ? labelKey! : nameKey!
    if (!wanted.includes(known)) continue
    const text = cleanText(item[field.name])
    if (!text) continue
    const bareNumber = /^\d+$/.test(text)
    // "Capacity: 200" on a fridge is litres, so only sizes storage comes in get a GB.
    if (kind === 'storage' && /^(?:16|32|64|128|256|512)$/.test(text)) return `${text}GB`
    if (MEASURES.has(kind) && /^[\d.,]+$/.test(text)) return `${field.label || field.name}: ${text}`
    if (kind === 'battery') return /battery|mah/i.test(text) ? text : `Battery ${text}`
    if (kind === 'warranty') {
      if (/^no$/i.test(text)) return ''
      return /warranty/i.test(text) ? text : /^yes$/i.test(text) ? 'Warranty' : `${text} warranty`
    }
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
  now: Date = new Date(),
  extraColumns: ReadonlySet<string> = new Set()
): PriceListEntry[] {
  const rows = new Map<
    string,
    PriceListEntry & { kind: string; specs: string[]; colors: string[] }
  >()

  for (const folder of folders) {
    // Laptops and its Dell subcategory are one shelf to a customer; Phones and Cars are not.
    const family = folder.parentId || folder.id
    const templateFields = folder.template?.fields ?? []
    const extras = extraFields(folder).filter((field) =>
      extraColumns.has(normalizeStorefrontFieldKey(field.label || field.name))
    )
    for (const item of itemsByFolderId[folder.id] ?? []) {
      if (!isForSale(item, folder, now)) continue
      const itemFields: DetailField[] = Object.keys(item)
        .filter((key) => !templateFields.some((field) => field.name === key))
        .map((key) => ({ name: key, label: key }))
      // Specs come from the category's current columns, so values left over from a removed column
      // stay out. Brand and model count wherever they were saved.
      const fields: DetailField[] = templateFields.length ? templateFields : itemFields
      const titleFields = [...templateFields, ...itemFields]
      const { title, kind } = productTitle(
        cleanText(item.name || item.itemName),
        specValue(item, titleFields, 'brand'),
        specValue(item, titleFields, 'model'),
        folder.name
      )
      const name = tidyProductName(title)
      if (!name) continue

      const inName = (value: string) => wordsOf(name).includes(wordsOf(value))
      const specs = [
        ...SPEC_ORDER.map((spec) => specValue(item, fields, spec)),
        ...extras.map((field) => extraValue(item, field)),
      ].filter((value) => value && !inName(value))
      const color = specValue(item, fields, 'color')

      const sellPrice = readInventoryUnitPrice(item)
      const price = sellPrice > 0 ? sellPrice : null
      // Name and specs as one run of words: "iPhone 13 128GB" is "iPhone 13" with 128GB storage.
      const key = [family, wordsOf([name, ...specs].join(' ')), price ?? 'ask'].join('|')
      const updatedAt = toDate(item.updatedAt) ?? toDate(item.createdAt)

      const row = rows.get(key) ?? {
        key,
        name,
        details: '',
        price,
        categoryId: folder.id,
        categoryName: folder.name,
        categoryIds: [],
        itemIds: [],
        updatedAt: null,
        kind,
        specs,
        colors: [],
      }
      row.itemIds.push(item.id)
      if (!row.categoryIds.includes(folder.id)) row.categoryIds.push(folder.id)
      if (row.kind !== kind) row.kind = ''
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
    .map(({ kind, specs, colors, ...row }) => ({
      ...row,
      details: [kind, ...specs, colors.join(', ')].filter(Boolean).join(' · '),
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
    if (categoryId && !entry.categoryIds.includes(categoryId)) return false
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

/**
 * Fills as few pages as possible, then evens them out, so a list that just spills over makes two
 * balanced pages rather than a full one and a lonely row. `heightOf` is each row's own height.
 */
export function paginatePriceList<T>(
  entries: T[],
  heightOf: (entry: T) => number,
  pageHeight: number
): T[][] {
  const heights = entries.map(heightOf)
  const fill = (limit: number): T[][] => {
    const pages: T[][] = []
    let used = Infinity
    entries.forEach((entry, index) => {
      if (used + heights[index]! > limit) {
        pages.push([])
        used = 0
      }
      pages.at(-1)!.push(entry)
      used += heights[index]!
    })
    return pages
  }
  const fewest = fill(pageHeight)
  let low = Math.max(0, ...heights)
  let high = pageHeight
  while (high - low > 1) {
    const limit = (low + high) / 2
    if (fill(limit).length > fewest.length) low = limit
    else high = limit
  }
  return fill(high)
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
