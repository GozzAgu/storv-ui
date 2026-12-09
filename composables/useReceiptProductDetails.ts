import type { InventoryItem } from '~/stores/inventory'
import type { ReceiptItem } from '~/stores/receipts'

export const DETAIL_LABELS: Record<string, string> = {
  serialNo: 'SN',
  serialNumber: 'SN',
  serial: 'SN',
  imei: 'IMEI',
  imei1: 'IMEI',
  imeiNo: 'IMEI',
  imei2: 'IMEI 2',
  secondImei: 'IMEI 2',
  imeiNo2: 'IMEI 2',
  sku: 'SKU',
  brand: 'Brand',
  model: 'Model',
  barcode: 'Barcode',
  color: 'Color',
  capacity: 'Capacity',
  storage: 'Storage',
  ram: 'RAM',
  batteryHealth: 'Battery Health',
  processor: 'Processor',
  condition: 'Condition',
  warranty: 'Warranty',
}

export const DETAIL_ORDER = [
  'serialNo',
  'serialNumber',
  'serial',
  'imei',
  'imei1',
  'imeiNo',
  'imei2',
  'secondImei',
  'imeiNo2',
  'brand',
  'model',
  'sku',
  'barcode',
  'color',
  'capacity',
  'storage',
  'ram',
] as const

export function getReceiptProductDetails(
  item: InventoryItem
): Record<string, string | number | boolean> {
  const details: Record<string, string | number | boolean> = {}
  const excludedKeys = new Set([
    'id',
    'createdAt',
    'updatedAt',
    'createdBy',
    'folderId',
    'storeId',
    'dateIn',
    'dateOut',
    'allowedDepartments',
    'customFields',
  ])

  const normalizedAliases: Array<[string, string[]]> = [
    ['serialNo', ['serialNo', 'serialNumber', 'serial']],
    ['imei', ['imei', 'imei1', 'imeiNo']],
    ['imei2', ['imei2', 'secondImei', 'imeiNo2']],
    ['brand', ['brand']],
    ['model', ['model']],
    ['sku', ['sku']],
    ['barcode', ['barcode']],
    ['color', ['color']],
    ['capacity', ['capacity', 'storage']],
    ['ram', ['ram']],
  ]

  for (const [normalizedKey, aliases] of normalizedAliases) {
    const key = aliases.find((alias) => {
      const value = (item as Record<string, unknown>)[alias]
      return value !== undefined && value !== null && String(value).trim() !== ''
    })
    if (!key) continue
    const normalizedValue = (item as Record<string, unknown>)[key]
    if (normalizedValue === undefined) continue
    details[normalizedKey] = normalizedValue as string | number | boolean
    excludedKeys.add(key)
  }

  for (const [key, value] of Object.entries(item as Record<string, unknown>)) {
    if (excludedKeys.has(key)) continue
    if (value === undefined || value === null) continue
    if (Array.isArray(value) || typeof value === 'object') continue
    const text = String(value).trim()
    if (!text) continue
    details[key] = value as string | number | boolean
  }

  return details
}

/** Omit inventory/system fields echoed into product snapshots (not helpful on printed receipts). */
const HIDDEN_RECEIPT_DETAIL_KEYS = new Set<string>(['swapIn', 'swapInReceiptId'])

/** Stock-loan, held-sale and transfer bookkeeping that should never reach a receipt. */
const INTERNAL_DETAIL_KEY_PATTERN = /^(sellerLoan|pendingSale|transfer|acquisition)/i

function isHiddenDetailKey(key: string): boolean {
  return HIDDEN_RECEIPT_DETAIL_KEYS.has(key) || INTERNAL_DETAIL_KEY_PATTERN.test(key)
}

/** Shown as the swap-in headline; omit from repeated detail rows. */
const INVENTORY_PRIMARY_NAME_KEYS = new Set(['name', 'title', 'productName', 'itemName'])

/** Fields already shown as line-item columns, or internal/cost data - omit from detail chips
 *  on customer-facing receipts (on-screen, PDF, print, email). */
const LINE_ITEM_TABLE_HIDDEN_KEYS = new Set<string>([
  'name',
  'itemName',
  'productName',
  'title',
  'quantity',
  'qty',
  'price',
  'Price',
  'originalPrice',
  'discountedPrice',
  'unitPrice',
  'amount',
  'discountPercentage',
  'discountAmount',
  'hasDiscount',
  'discountReason',
  'total',
  'lineTotal',
  'unitCost',
  'buyback',
  'buybackId',
  'buybackPrice',
  'stock',
  'Stock',
  'status',
])

export interface ReceiptDetailLinesOptions {
  /** Format numeric product-detail fields whose keys look like prices (matches column totals). */
  formatMoney?: (amount: number) => string
  /** Hide price/qty/name echoes from inventory snapshots (receipt list line details). */
  omitLineItemFields?: boolean
}

/** `engine_number`, `engine-number` and `engineNumber` all read "Engine Number". */
export function humanizeDetailKey(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .split(/\s+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ')
}

function normalizeMoneyDetailKey(key: string): string {
  return key.toLowerCase().replace(/[\s_-]/g, '')
}

function keyLooksLikeMoneyField(key: string): boolean {
  const k = normalizeMoneyDetailKey(key)
  if (k === 'price' || k === 'cost' || k === 'msrp') return true
  if (k.endsWith('price') && k.length <= 28) return true
  if (k.endsWith('amount') && k.length <= 24 && !k.includes('qty') && !k.includes('quantity'))
    return true
  return false
}

function formatMoneyDetailSegment(
  key: string,
  rawText: string,
  opts?: ReceiptDetailLinesOptions
): string {
  if (!opts?.formatMoney || !keyLooksLikeMoneyField(key)) return rawText
  const n = Number(String(rawText).replace(/,/g, '').trim())
  if (!Number.isFinite(n)) return rawText
  return opts.formatMoney(n)
}

/** A captured detail as shown: yes/no fields read "Yes" / "No", not "true" / "false". */
export function detailValueText(value: unknown): string {
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  const text = String(value).trim()
  if (/^true$/i.test(text)) return 'Yes'
  if (/^false$/i.test(text)) return 'No'
  return text
}

export function getProductDetailLines(
  item: ReceiptItem,
  opts?: ReceiptDetailLinesOptions
): string[] {
  const raw: Record<string, unknown> = {
    ...(item.productDetails || {}),
    serialNo: item.serialNo,
    brand: item.brand,
    model: item.model,
    sku: item.sku,
  }

  const seen = new Set<string>()
  const lines: string[] = []
  for (const key of DETAIL_ORDER) {
    if (isHiddenDetailKey(key)) continue
    if (opts?.omitLineItemFields && LINE_ITEM_TABLE_HIDDEN_KEYS.has(key)) continue
    const value = raw[key]
    if (value === undefined || value === null) continue
    const text = detailValueText(value)
    if (!text) continue
    const label = DETAIL_LABELS[key] || key
    const normalized = `${label}:${text.toLowerCase()}`
    if (seen.has(normalized)) continue
    seen.add(normalized)
    lines.push(`${label}: ${formatMoneyDetailSegment(key, text, opts)}`)
  }

  for (const [key, value] of Object.entries(raw)) {
    if ((DETAIL_ORDER as readonly string[]).includes(key)) continue
    if (isHiddenDetailKey(key)) continue
    if (opts?.omitLineItemFields && LINE_ITEM_TABLE_HIDDEN_KEYS.has(key)) continue
    if (value === undefined || value === null) continue
    const text = detailValueText(value)
    if (!text) continue
    const label = DETAIL_LABELS[key] || humanizeDetailKey(key)
    const normalized = `${label}:${text.toLowerCase()}`
    if (seen.has(normalized)) continue
    seen.add(normalized)
    lines.push(`${label}: ${formatMoneyDetailSegment(key, text, opts)}`)
  }

  return lines
}

export function getInventoryItemDetailLines(
  item: InventoryItem,
  opts?: ReceiptDetailLinesOptions
): string[] {
  const raw: Record<string, unknown> = getReceiptProductDetails(item) as Record<string, unknown>
  const seen = new Set<string>()
  const lines: string[] = []
  for (const key of DETAIL_ORDER) {
    if (isHiddenDetailKey(key) || INVENTORY_PRIMARY_NAME_KEYS.has(key)) continue
    if (opts?.omitLineItemFields && LINE_ITEM_TABLE_HIDDEN_KEYS.has(key)) continue
    const value = raw[key]
    if (value === undefined || value === null) continue
    const text = detailValueText(value)
    if (!text) continue
    const label = DETAIL_LABELS[key] || key
    const normalized = `${label}:${text.toLowerCase()}`
    if (seen.has(normalized)) continue
    seen.add(normalized)
    lines.push(`${label}: ${formatMoneyDetailSegment(key, text, opts)}`)
  }

  for (const [key, value] of Object.entries(raw)) {
    if ((DETAIL_ORDER as readonly string[]).includes(key)) continue
    if (isHiddenDetailKey(key) || INVENTORY_PRIMARY_NAME_KEYS.has(key)) continue
    if (opts?.omitLineItemFields && LINE_ITEM_TABLE_HIDDEN_KEYS.has(key)) continue
    if (value === undefined || value === null) continue
    const text = detailValueText(value)
    if (!text) continue
    const label = DETAIL_LABELS[key] || humanizeDetailKey(key)
    const normalized = `${label}:${text.toLowerCase()}`
    if (seen.has(normalized)) continue
    seen.add(normalized)
    lines.push(`${label}: ${formatMoneyDetailSegment(key, text, opts)}`)
  }

  return lines
}
