import type { InventoryFolder, InventoryItem } from '~/stores/inventory'
import { isItemOnStockLoan } from '~/utils/inventory-availability'
import { getItemSellPrice } from '~/utils/inventory-item-cost'

/**
 * Stocktake: the inventory twin of cash-up. Count what is physically on the
 * shelf, compare it with the quantity the system thinks you have, and flag every
 * item that is short (shrinkage — theft, breakage, miscounts) or over (a receiving
 * or sale that was never recorded). Catching it at the shelf is the point: a gap
 * found today is a gap you can still explain.
 *
 * Everything here is a pure function of data already loaded (inventory folders +
 * availability stats), so it adds no reads and never writes. The count itself
 * lives only in the page's local state — nothing is persisted.
 */

export type StockVarianceState = 'match' | 'short' | 'over'

export interface CountSheetRow {
  itemId: string
  productName: string
  category: string
  folderId: string
  /** What the system believes is on the shelf right now. */
  systemQty: number
  /** Sale price per unit, used to put a rough money value on the gap. */
  unitValue: number
}

export interface StocktakeSummary {
  itemsOnSheet: number
  countedItems: number
  matched: number
  short: number
  over: number
  /** Units missing across all short items (positive number). */
  shortUnits: number
  /** Surplus units across all over items (positive number). */
  overUnits: number
  /** countedTotal − systemTotal over counted rows (can be negative). */
  netUnits: number
  /** Retail value of the missing units (positive number). */
  shrinkageValue: number
}

/** counted − system, classified. */
export function classifyVariance(difference: number): StockVarianceState {
  if (difference < 0) return 'short'
  if (difference > 0) return 'over'
  return 'match'
}

function numeric(value: unknown): number {
  if (typeof value === 'number') return value
  const parsed = parseFloat(String(value))
  return Number.isFinite(parsed) ? parsed : 0
}

/**
 * One row per countable, on-shelf item across every folder, with the system
 * quantity and a unit sale price. Mirrors `collectItemStock` (same handling of
 * serial folders and items that are out on loan or sold) so the sheet matches
 * what the shop can actually count.
 */
export function buildCountSheet(
  folders: InventoryFolder[],
  itemsByFolderId: Record<string, InventoryItem[]>
): CountSheetRow[] {
  const out: CountSheetRow[] = []

  for (const folder of folders) {
    const items = itemsByFolderId[folder.id] || []

    // Serial-number folders: each available unit is 1; the folder is the "item".
    if (folder.hasSerialNumbers) {
      let available = 0
      let unitValue = 0
      for (const item of items) {
        const hasDateOut = item.dateOut !== null && item.dateOut !== undefined && item.dateOut !== ''
        if (hasDateOut || isItemOnStockLoan(item)) continue
        available++
        if (unitValue === 0) unitValue = getItemSellPrice(item)
      }
      if (available > 0) {
        out.push({
          itemId: folder.id,
          productName: folder.name,
          category: folder.name,
          folderId: folder.id,
          systemQty: available,
          unitValue,
        })
      }
      continue
    }

    const quantityField = folder.template?.fields?.find((f) => {
      const n = f.name.toLowerCase()
      return n === 'quantity' || n === 'qty'
    })?.name
    if (!quantityField) continue

    const nameField =
      folder.template?.fields?.find((f) => {
        const n = f.name.toLowerCase()
        return n === 'name' || n === 'item'
      })?.name || 'name'

    for (const item of items) {
      const hasDateOut = item.dateOut !== null && item.dateOut !== undefined && item.dateOut !== ''
      if (hasDateOut || isItemOnStockLoan(item)) continue
      if (item[quantityField] === undefined) continue
      out.push({
        itemId: item.id,
        productName: String(item[nameField] || item.name || item.itemName || 'Unnamed item'),
        category: folder.name,
        folderId: folder.id,
        systemQty: numeric(item[quantityField]),
        unitValue: getItemSellPrice(item),
      })
    }
  }

  return out
}

/** Group a sheet by category/folder for display, preserving first-seen order. */
export function groupCountSheet(
  rows: CountSheetRow[]
): Array<{ category: string; folderId: string; rows: CountSheetRow[] }> {
  const groups = new Map<string, { category: string; folderId: string; rows: CountSheetRow[] }>()
  for (const row of rows) {
    const group = groups.get(row.folderId)
    if (group) group.rows.push(row)
    else groups.set(row.folderId, { category: row.category, folderId: row.folderId, rows: [row] })
  }
  return [...groups.values()]
}

/**
 * Roll the counted rows into totals. Rows left blank (`null`) are treated as
 * not-yet-counted and excluded from every figure, so a half-finished count never
 * reports phantom shrinkage.
 */
export function summarizeStocktake(
  rows: CountSheetRow[],
  counts: Record<string, number | null | undefined>
): StocktakeSummary {
  let countedItems = 0
  let matched = 0
  let short = 0
  let over = 0
  let shortUnits = 0
  let overUnits = 0
  let netUnits = 0
  let shrinkageValue = 0

  for (const row of rows) {
    const raw = counts[row.itemId]
    if (raw === null || raw === undefined || raw === ('' as unknown)) continue
    const counted = numeric(raw)
    countedItems++
    const diff = counted - row.systemQty
    netUnits += diff
    if (diff < 0) {
      short++
      shortUnits += -diff
      shrinkageValue += -diff * row.unitValue
    } else if (diff > 0) {
      over++
      overUnits += diff
    } else {
      matched++
    }
  }

  return {
    itemsOnSheet: rows.length,
    countedItems,
    matched,
    short,
    over,
    shortUnits,
    overUnits,
    netUnits,
    shrinkageValue,
  }
}

/** A plain-text stocktake report, e.g. to paste into a WhatsApp chat with the owner. */
export function stocktakeSummaryText(input: {
  storeName?: string
  staffName?: string
  day: Date
  rows: CountSheetRow[]
  counts: Record<string, number | null | undefined>
  summary: StocktakeSummary
  fmt: (value: number) => string
}): string {
  const { storeName, staffName, day, rows, counts, summary, fmt } = input
  const dayLabel = day.toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

  const lines: string[] = []
  lines.push(`Stocktake — ${storeName || 'Store'}`)
  lines.push(dayLabel + (staffName ? ` · ${staffName}` : ''))
  lines.push('')
  lines.push(`Counted ${summary.countedItems}/${summary.itemsOnSheet} items`)
  lines.push(`✓ ${summary.matched} match · ▼ ${summary.short} short · ▲ ${summary.over} over`)
  if (summary.shortUnits > 0) {
    lines.push(`Shrinkage: ${summary.shortUnits} units ≈ ${fmt(summary.shrinkageValue)} at sale price`)
  }

  const flagged = rows
    .filter((row) => {
      const raw = counts[row.itemId]
      if (raw === null || raw === undefined || raw === ('' as unknown)) return false
      return numeric(raw) - row.systemQty !== 0
    })
    .map((row) => {
      const diff = numeric(counts[row.itemId]) - row.systemQty
      const sign = diff > 0 ? '+' : ''
      return `• ${row.productName}: counted ${numeric(counts[row.itemId])} vs ${row.systemQty} (${sign}${diff})`
    })

  if (flagged.length) {
    lines.push('')
    lines.push('Discrepancies:')
    lines.push(...flagged)
  }

  return lines.join('\n')
}
