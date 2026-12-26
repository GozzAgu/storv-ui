import type { InventoryFolder, InventoryItem } from '~/stores/inventory'
import { getChildFolders } from '~/utils/inventory-folder-tree'
import {
  isItemAwaitingPayment,
  isItemOnStockLoan,
  isItemSold,
} from '~/utils/inventory-availability'

export interface FolderAvailabilityStats {
  available: number
  sold: number
  onLoan: number
  awaitingPayment: number
  total: number
}

export function folderAvailabilityPercent(stats: FolderAvailabilityStats): number {
  if (stats.total <= 0) return 0
  return Math.round((stats.available / stats.total) * 100)
}

export function quantityFieldName(folder: Pick<InventoryFolder, 'template'>): string | undefined {
  return folder.template?.fields?.find((f) => {
    const n = f.name.toLowerCase()
    return n === 'quantity' || n === 'qty' || n === 'stock'
  })?.name
}

const BULK_QUANTITY_KEYS = ['quantity', 'Quantity', 'qty', 'Qty', 'stock', 'Stock'] as const

function readQuantityValue(item: InventoryItem, key: string): number {
  const raw = item[key]
  const n = typeof raw === 'number' ? raw : parseFloat(String(raw ?? ''))
  return Number.isFinite(n) && n > 0 ? n : 0
}

export function unitsForItem(
  item: InventoryItem,
  hasSerialNumbers: boolean,
  quantityField?: string
): number {
  if (hasSerialNumbers) return 1
  const keys = quantityField
    ? [quantityField, ...BULK_QUANTITY_KEYS.filter((k) => k !== quantityField)]
    : [...BULK_QUANTITY_KEYS]
  for (const key of keys) {
    const n = readQuantityValue(item, key)
    if (n > 0) return n
  }
  return 0
}

/** Count units by availability: available, sold, on stock loan, or awaiting payment. */
export function computeFolderAvailabilityStats(
  items: InventoryItem[],
  folder: Pick<InventoryFolder, 'hasSerialNumbers' | 'template'>
): FolderAvailabilityStats {
  const stats: FolderAvailabilityStats = {
    available: 0,
    sold: 0,
    onLoan: 0,
    awaitingPayment: 0,
    total: 0,
  }

  const qtyField = quantityFieldName(folder)

  for (const item of items) {
    const units = unitsForItem(item, folder.hasSerialNumbers, qtyField)
    if (units <= 0) continue

    stats.total += units

    if (isItemSold(item)) {
      stats.sold += units
    } else if (isItemOnStockLoan(item)) {
      stats.onLoan += units
    } else if (isItemAwaitingPayment(item)) {
      stats.awaitingPayment += units
    } else {
      stats.available += units
    }
  }

  return stats
}

/** A category's stock with its subcategories' added in; null until stock has been counted. */
export function rollupFolderAvailability(
  folder: InventoryFolder,
  folders: InventoryFolder[],
  statsByFolder: Record<string, FolderAvailabilityStats | undefined>
): FolderAvailabilityStats | null {
  const counted = [folder, ...getChildFolders(folders, folder.id)]
    .map((entry) => statsByFolder[entry.id])
    .filter((stats): stats is FolderAvailabilityStats => !!stats)
  if (counted.length === 0) return null
  return counted.reduce(
    (sum, stats) => ({
      available: sum.available + stats.available,
      sold: sum.sold + stats.sold,
      onLoan: sum.onLoan + stats.onLoan,
      awaitingPayment: sum.awaitingPayment + stats.awaitingPayment,
      total: sum.total + stats.total,
    }),
    { available: 0, sold: 0, onLoan: 0, awaitingPayment: 0, total: 0 }
  )
}

export type StockTone = 'neutral' | 'success' | 'warning' | 'error'

/** The stock label on a category card. Only a category with something to sell is "In stock". */
export function folderStockStatus(input: {
  itemCount: number
  lowStockCount?: number
  stats?: FolderAvailabilityStats | null
}): { label: string; tone: StockTone } {
  const { itemCount, lowStockCount = 0, stats } = input
  if (itemCount <= 0 && !stats?.total) return { label: 'Empty', tone: 'neutral' }
  if (stats && stats.total <= 0) return { label: 'Out of stock', tone: 'error' }
  if (stats && stats.available <= 0) return { label: 'Sold out', tone: 'error' }
  if (lowStockCount > 0) return { label: `${lowStockCount} low`, tone: 'warning' }
  return { label: 'In stock', tone: 'success' }
}

const PRICE_KEYS = [
  'price',
  'Price',
  'unitPrice',
  'Unit Price',
  'sellingPrice',
  'Selling Price',
] as const

/** Effective unit price for valuation (discounts apply when set). */
export function readInventoryUnitPrice(item: InventoryItem): number {
  if (item.discountedPrice !== undefined && item.discountedPrice !== null) {
    const n = Number(item.discountedPrice)
    if (Number.isFinite(n) && n >= 0) return n
  }
  for (const key of PRICE_KEYS) {
    const raw = item[key]
    if (raw === undefined || raw === null || raw === '') continue
    const n = typeof raw === 'number' ? raw : parseFloat(String(raw))
    if (Number.isFinite(n) && n >= 0) return n
  }
  if (item.originalPrice !== undefined && item.originalPrice !== null) {
    const n = Number(item.originalPrice)
    if (Number.isFinite(n) && n >= 0) return n
  }
  return 0
}

/** Available stock value (available units × unit price), aligned with demo folder stats. */
export function computeFolderTotalValue(
  items: InventoryItem[],
  folder: Pick<InventoryFolder, 'hasSerialNumbers' | 'template'>
): number {
  const qtyField = quantityFieldName(folder)
  let total = 0

  for (const item of items) {
    if (isItemSold(item) || isItemOnStockLoan(item) || isItemAwaitingPayment(item)) continue
    const units = unitsForItem(item, folder.hasSerialNumbers, qtyField)
    if (units <= 0) continue
    total += units * readInventoryUnitPrice(item)
  }

  return total
}
