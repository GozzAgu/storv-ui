import type { InventoryFolder, InventoryItem } from '~/stores/inventory'
import type { Receipt } from '~/stores/receipts'
import { isItemOnStockLoan } from '~/utils/inventory-availability'

/**
 * Smart reorder: turn recent sales into a sell-rate per item, then say how many
 * days of stock are left and how much to reorder — so a shop reorders before it
 * runs out, not after. This is the demand-aware upgrade to the flat low-stock
 * threshold in `low-stock-items.ts`: that flags "quantity ≤ N"; this flags "at
 * the current pace you have ~4 days left."
 *
 * Everything here is a pure function of data already loaded (inventory folders +
 * availability stats, and the receipts list), so it costs no extra reads and is
 * easy to reason about. It never writes anything.
 */

const DAY_MS = 86_400_000

export interface ReorderForecastRow {
  itemId: string
  productName: string
  category: string
  folderId: string
  quantity: number
  /** Units sold per day over the look-back window (0 if it hasn't sold). */
  perDay: number
  /** Whole days of stock left at the current pace; null when it isn't selling. */
  daysLeft: number | null
  /** Suggested units to reorder to cover lead time + a buffer. */
  suggestedQty: number
}

export interface ReorderForecastOptions {
  now?: Date
  /** How far back to measure the sell-rate. */
  windowDays?: number
  /** Only surface items that run out within this horizon (or are already out while selling). */
  horizonDays?: number
  /** Days between placing a reorder and stock arriving. */
  leadTimeDays?: number
  /** Extra days of cover to carry on top of lead time. */
  coverDays?: number
}

const DEFAULTS = {
  windowDays: 30,
  horizonDays: 14,
  leadTimeDays: 5,
  coverDays: 14,
}

function toDate(value: unknown): Date | null {
  if (!value) return null
  if (value instanceof Date) return value
  // Firestore Timestamp
  if (typeof value === 'object' && value !== null && 'toDate' in value) {
    try {
      return (value as { toDate: () => Date }).toDate()
    } catch {
      return null
    }
  }
  const d = new Date(value as string | number)
  return Number.isNaN(d.getTime()) ? null : d
}

/** Receipts whose items actually left the shelf (sold or part-paid, not cancelled/withdrawn). */
function soldReceipt(r: Receipt): boolean {
  if (r.status === 'cancelled' || r.status === 'refunded') return false
  if (r.withdrawn) return false
  return r.status === 'completed' || r.status === 'balance_due'
}

/**
 * Units sold per item over the look-back window, keyed by itemId. The per-day
 * rate divides by the observed span (oldest in-window sale → now), not a fixed
 * denominator, so a shop with only a few days of history isn't under-counted.
 */
export function computeSalesVelocity(
  receipts: Receipt[],
  options?: Pick<ReorderForecastOptions, 'now' | 'windowDays'>
): Map<string, { units: number; perDay: number }> {
  const now = options?.now ?? new Date()
  const windowDays = Math.max(1, options?.windowDays ?? DEFAULTS.windowDays)
  const windowStart = now.getTime() - windowDays * DAY_MS

  const units = new Map<string, number>()
  let oldest = now.getTime()

  for (const r of receipts) {
    if (!soldReceipt(r)) continue
    const d = toDate(r.date)
    if (!d) continue
    const t = d.getTime()
    if (t < windowStart || t > now.getTime()) continue
    if (t < oldest) oldest = t
    for (const line of r.items || []) {
      if (!line?.itemId) continue
      const q = typeof line.quantity === 'number' ? line.quantity : parseFloat(String(line.quantity)) || 0
      if (q <= 0) continue
      units.set(line.itemId, (units.get(line.itemId) || 0) + q)
    }
  }

  // Observed span in days (at least 1), capped at the window.
  const spanDays = Math.min(windowDays, Math.max(1, Math.round((now.getTime() - oldest) / DAY_MS) || 1))

  const out = new Map<string, { units: number; perDay: number }>()
  for (const [itemId, total] of units) {
    out.set(itemId, { units: total, perDay: total / spanDays })
  }
  return out
}

interface ItemStock {
  itemId: string
  productName: string
  category: string
  folderId: string
  quantity: number
}

/** Current on-shelf quantity for every available, countable item across all folders. */
export function collectItemStock(
  folders: InventoryFolder[],
  itemsByFolderId: Record<string, InventoryItem[]>
): ItemStock[] {
  const out: ItemStock[] = []

  for (const folder of folders) {
    const items = itemsByFolderId[folder.id] || []

    // Serial-number folders: each available unit counts as 1; the "item" is the folder.
    if (folder.hasSerialNumbers) {
      let available = 0
      for (const item of items) {
        const hasDateOut = item.dateOut !== null && item.dateOut !== undefined && item.dateOut !== ''
        if (!hasDateOut && !isItemOnStockLoan(item)) available++
      }
      if (available > 0) {
        out.push({
          itemId: folder.id,
          productName: folder.name,
          category: folder.name,
          folderId: folder.id,
          quantity: available,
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
      const quantity =
        typeof item[quantityField] === 'number'
          ? item[quantityField]
          : parseFloat(String(item[quantityField])) || 0
      out.push({
        itemId: item.id,
        productName: String(item[nameField] || item.name || item.itemName || 'Unnamed item'),
        category: folder.name,
        folderId: folder.id,
        quantity,
      })
    }
  }

  return out
}

/**
 * Join current stock with sell-rate and return the items that will run out within
 * the horizon (or are already out but still selling), soonest first, each with a
 * suggested reorder quantity sized to cover lead time + buffer.
 */
export function buildReorderForecast(
  stock: ItemStock[],
  velocity: Map<string, { units: number; perDay: number }>,
  options?: ReorderForecastOptions
): ReorderForecastRow[] {
  const horizonDays = options?.horizonDays ?? DEFAULTS.horizonDays
  const leadTimeDays = options?.leadTimeDays ?? DEFAULTS.leadTimeDays
  const coverDays = options?.coverDays ?? DEFAULTS.coverDays
  const targetDays = leadTimeDays + coverDays

  const rows: ReorderForecastRow[] = []

  for (const s of stock) {
    const v = velocity.get(s.itemId)
    const perDay = v?.perDay ?? 0
    if (perDay <= 0) continue // can't forecast without a sell-rate

    const daysLeft = Math.floor(s.quantity / perDay)
    if (daysLeft > horizonDays) continue // plenty of cover — skip

    // Reorder enough to reach `targetDays` of cover from zero demand point.
    const suggestedQty = Math.max(0, Math.ceil(perDay * targetDays - s.quantity))

    rows.push({
      itemId: s.itemId,
      productName: s.productName,
      category: s.category,
      folderId: s.folderId,
      quantity: s.quantity,
      perDay,
      daysLeft,
      suggestedQty: Math.max(1, suggestedQty),
    })
  }

  return rows.sort((a, b) => (a.daysLeft ?? 0) - (b.daysLeft ?? 0))
}

/** A plain-text restock list, e.g. for pasting into a WhatsApp chat to a supplier. */
export function reorderListText(rows: ReorderForecastRow[]): string {
  if (rows.length === 0) return ''
  const lines = rows.map((r) => `• ${r.productName} — order ${r.suggestedQty} (≈${r.daysLeft}d left)`)
  return `Restock list:\n${lines.join('\n')}`
}
