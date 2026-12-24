import type { InventoryFolder, InventoryItem } from '~/stores/inventory'
import { isItemOnStockLoan } from '~/utils/inventory-availability'

/**
 * Expiry tracking (FEFO — first-expiry-first-out). For shops selling anything
 * perishable (food, drinks, cosmetics, drugs), this surfaces stock that has
 * expired or is about to, soonest first, so it's sold or pulled before it becomes
 * waste. Pure functions over the inventory the page already loads — no reads, no
 * writes.
 *
 * An item's expiry is read from a template field of type `date` whose name looks
 * like an expiry ("Expiry date", "Best before", …), or, failing a template, from
 * any item key that looks like one. So it works for both template-driven stock
 * and looser records.
 */

const DAY_MS = 86_400_000

export type ExpiryState = 'expired' | 'soon' | 'ok'

export interface ExpiringRow {
  itemId: string
  productName: string
  category: string
  folderId: string
  quantity: number
  expiryDate: Date
  /** Whole days until expiry; negative once expired. */
  daysLeft: number
  state: ExpiryState
}

function norm(name: string): string {
  return String(name || '').toLowerCase().replace(/[^a-z]/g, '')
}

function looksLikeExpiry(name: string): boolean {
  const n = norm(name)
  return (
    n.includes('expir') || // expiry, expires, expiration, expirydate
    n.includes('bestbefore') ||
    n.includes('sellby') ||
    n.includes('useby') ||
    n === 'exp' ||
    n === 'expdate'
  )
}

function toDate(value: unknown): Date | null {
  if (!value && value !== 0) return null
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
  if (typeof value === 'object' && value !== null && 'toDate' in value) {
    try {
      const d = (value as { toDate: () => Date }).toDate()
      return Number.isNaN(d.getTime()) ? null : d
    } catch {
      return null
    }
  }
  const d = new Date(value as string | number)
  return Number.isNaN(d.getTime()) ? null : d
}

/** The expiry date on an item, from its folder's date field or a matching item key. */
export function readExpiryDate(item: InventoryItem, folder?: InventoryFolder): Date | null {
  const dateFields = (folder?.template?.fields || []).filter(
    (f) => f.type === 'date' && looksLikeExpiry(f.name)
  )
  for (const f of dateFields) {
    const d = toDate(item[f.name])
    if (d) return d
  }
  for (const key of Object.keys(item)) {
    if (looksLikeExpiry(key)) {
      const d = toDate(item[key])
      if (d) return d
    }
  }
  return null
}

/** Midnight-to-midnight whole-day difference (today = 0, yesterday = −1). */
function dayDiff(from: Date, to: Date): number {
  const a = new Date(from.getFullYear(), from.getMonth(), from.getDate()).getTime()
  const b = new Date(to.getFullYear(), to.getMonth(), to.getDate()).getTime()
  return Math.round((b - a) / DAY_MS)
}

export function expiryState(daysLeft: number, soonDays: number): ExpiryState {
  if (daysLeft < 0) return 'expired'
  if (daysLeft <= soonDays) return 'soon'
  return 'ok'
}

function resolveQuantity(folder: InventoryFolder, item: InventoryItem): number {
  const qf = folder.template?.fields?.find((f) => {
    const n = f.name.toLowerCase()
    return n === 'quantity' || n === 'qty'
  })?.name
  const raw = qf ? item[qf] : (item.quantity ?? item.available)
  const n = typeof raw === 'number' ? raw : parseFloat(String(raw))
  return Number.isFinite(n) ? n : 0
}

function resolveName(folder: InventoryFolder, item: InventoryItem): string {
  const nf = folder.template?.fields?.find((f) => {
    const n = f.name.toLowerCase()
    return n === 'name' || n === 'item'
  })?.name
  return String((nf && item[nf]) || item.name || item.itemName || 'Unnamed item')
}

/** Expired + soon-to-expire available stock, soonest first (FEFO). */
export function collectExpiringItems(
  folders: InventoryFolder[],
  itemsByFolderId: Record<string, InventoryItem[]>,
  options?: { now?: Date; soonDays?: number }
): ExpiringRow[] {
  const now = options?.now ?? new Date()
  const soonDays = options?.soonDays ?? 30
  const rows: ExpiringRow[] = []

  for (const folder of folders) {
    for (const item of itemsByFolderId[folder.id] || []) {
      const hasDateOut = item.dateOut !== null && item.dateOut !== undefined && item.dateOut !== ''
      if (hasDateOut || isItemOnStockLoan(item)) continue

      const expiryDate = readExpiryDate(item, folder)
      if (!expiryDate) continue

      const quantity = resolveQuantity(folder, item)
      if (quantity <= 0) continue

      const daysLeft = dayDiff(now, expiryDate)
      const state = expiryState(daysLeft, soonDays)
      if (state === 'ok') continue

      rows.push({
        itemId: item.id,
        productName: resolveName(folder, item),
        category: folder.name,
        folderId: folder.id,
        quantity,
        expiryDate,
        daysLeft,
        state,
      })
    }
  }

  return rows.sort((a, b) => a.daysLeft - b.daysLeft)
}

/** "Expired 3 days ago" / "Expires today" / "Expires in 5 days". */
export function expiryLabel(daysLeft: number): string {
  if (daysLeft < 0) {
    const d = Math.abs(daysLeft)
    return `Expired ${d} day${d === 1 ? '' : 's'} ago`
  }
  if (daysLeft === 0) return 'Expires today'
  return `Expires in ${daysLeft} day${daysLeft === 1 ? '' : 's'}`
}

/** A plain-text list, e.g. to check against the shelf. */
export function expiringListText(rows: ExpiringRow[]): string {
  if (rows.length === 0) return ''
  const lines = rows.map((r) => `• ${r.productName} ×${r.quantity} — ${expiryLabel(r.daysLeft).toLowerCase()}`)
  return `Expiring / expired stock:\n${lines.join('\n')}`
}
