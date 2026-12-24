import type { Receipt } from '~/stores/receipts'
import {
  isBalanceDueReceipt,
  receiptAmountPaid,
  receiptBalanceDue,
  receiptSaleTotal,
} from '~/utils/receipt-balance'

/**
 * Debtors book: who still owes you, and how much. A sale left part-paid shows up
 * as a `balance_due` receipt; this rolls every outstanding receipt up by customer
 * so the shop sees one "owes ₦X" figure per person — and can send a friendly
 * WhatsApp nudge in a tap, instead of scrolling the sales list hunting for reds.
 *
 * Pure functions over the receipts already loaded — no reads, no writes.
 */

const EPS = 0.005

export interface DebtorReceiptRow {
  id: string
  receiptNumber?: string
  date: Date | null
  total: number
  paid: number
  outstanding: number
}

export interface DebtorRow {
  /** Phone when known, else the lower-cased name — so the same person merges. */
  key: string
  customerName: string
  phone: string
  hasPhone: boolean
  totalOwed: number
  receipts: DebtorReceiptRow[]
  /** Oldest unpaid receipt, for an "owing since" line. */
  oldestDate: Date | null
}

function round(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100
}

function toDate(value: unknown): Date | null {
  if (!value) return null
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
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

/** Walk-in / anonymous sales have no one to chase, so they never enter the book. */
export function isAnonymousCustomer(name: string): boolean {
  const n = name.trim()
  if (!n) return true
  return /^walk\s*-?\s*in/i.test(n) || /^(guest|anonymous|customer)$/i.test(n)
}

/**
 * Receipts that still carry a balance. Only `balance_due` sales count: a part
 * payment sets that status, while a `completed` sale is paid in full even when it
 * carries no explicit `amountPaid` — so gating on the status (not a computed
 * balance) is what keeps fully-paid sales out of the book.
 */
export function outstandingReceipts(receipts: Receipt[]): Receipt[] {
  return receipts.filter((r) => {
    if (!isBalanceDueReceipt(r)) return false
    if ((r as { withdrawn?: boolean }).withdrawn) return false
    return receiptBalanceDue(r) > EPS
  })
}

export function buildDebtorLedger(
  receipts: Receipt[],
  options?: { includeAnonymous?: boolean }
): DebtorRow[] {
  const groups = new Map<string, DebtorRow>()

  for (const r of outstandingReceipts(receipts)) {
    const name = (r.customerName || '').trim() || 'Unnamed customer'
    if (!options?.includeAnonymous && isAnonymousCustomer(name)) continue

    const phone = (r.customerPhone || '').trim()
    const key = phone || name.toLowerCase()
    const date = toDate(r.date)
    const outstanding = round(receiptBalanceDue(r))

    const row: DebtorReceiptRow = {
      id: r.id,
      receiptNumber: r.receiptNumber,
      date,
      total: receiptSaleTotal(r),
      paid: receiptAmountPaid(r),
      outstanding,
    }

    const existing = groups.get(key)
    if (existing) {
      existing.receipts.push(row)
      existing.totalOwed = round(existing.totalOwed + outstanding)
      if (!existing.hasPhone && phone) {
        existing.phone = phone
        existing.hasPhone = true
      }
      if (date && (!existing.oldestDate || date < existing.oldestDate)) existing.oldestDate = date
    } else {
      groups.set(key, {
        key,
        customerName: name,
        phone,
        hasPhone: Boolean(phone),
        totalOwed: outstanding,
        receipts: [row],
        oldestDate: date,
      })
    }
  }

  const rows = [...groups.values()]
  for (const row of rows) {
    row.receipts.sort((a, b) => (b.date?.getTime() || 0) - (a.date?.getTime() || 0))
  }
  return rows.sort((a, b) => b.totalOwed - a.totalOwed)
}

export function totalOutstanding(rows: DebtorRow[]): number {
  return round(rows.reduce((sum, r) => sum + r.totalOwed, 0))
}

function firstName(name: string): string {
  const first = name.trim().split(/\s+/)[0]
  return first || name.trim() || 'there'
}

/** A friendly, ready-to-send WhatsApp reminder for one debtor. */
export function debtorReminderText(
  debtor: DebtorRow,
  input: { storeName?: string; fmt: (value: number) => string }
): string {
  const { storeName, fmt } = input
  const lines: string[] = []
  lines.push(`Hello ${firstName(debtor.customerName)},`)
  lines.push('')
  lines.push(
    `A friendly reminder from ${storeName || 'our store'}: you have an outstanding balance of ${fmt(
      debtor.totalOwed
    )}.`
  )

  if (debtor.receipts.length > 1) {
    lines.push('')
    lines.push(`Across ${debtor.receipts.length} receipts:`)
    for (const r of debtor.receipts) {
      lines.push(`• ${r.receiptNumber || 'Receipt'}: ${fmt(r.outstanding)} of ${fmt(r.total)}`)
    }
  } else if (debtor.receipts[0]) {
    const r = debtor.receipts[0]
    lines.push(`(Receipt ${r.receiptNumber || ''} — ${fmt(r.outstanding)} outstanding.)`)
  }

  lines.push('')
  lines.push('Kindly settle whenever you can. Thank you!')
  return lines.join('\n')
}
