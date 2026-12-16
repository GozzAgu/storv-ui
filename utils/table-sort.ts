/**
 * Comparing table cell values for column sorting.
 * Numbers and dates compare as numbers, text compares naturally ("Item 2" before "Item 10"),
 * and empty cells always go last, whichever direction is chosen.
 */

export type SortOrder = 'asc' | 'desc'

/** Turns Firestore Timestamps, `{ seconds }`, Dates and date strings into milliseconds. */
export function sortableTime(value: unknown): number | null {
  if (value == null || value === '') return null
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.getTime()
  if (typeof value === 'object') {
    const v = value as { toMillis?: () => number; toDate?: () => Date; seconds?: number }
    if (typeof v.toMillis === 'function') return v.toMillis()
    if (typeof v.toDate === 'function') return v.toDate().getTime()
    if (typeof v.seconds === 'number') return v.seconds * 1000
    return null
  }
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'string') {
    const m = value.match(/seconds=(\d+)/)
    if (m) return Number(m[1]) * 1000
    const t = Date.parse(value)
    return Number.isNaN(t) ? null : t
  }
  return null
}

/** A number from a number or a numeric string like "₦1,200" or "45"; null when it isn't one. */
export function sortableNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value !== 'string') return null
  const cleaned = value.replace(/[,\s₦$€£]/g, '')
  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) return null
  return Number(cleaned)
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

function isEmpty(value: unknown) {
  return value == null || (typeof value === 'string' && value.trim() === '')
}

/** Compare two cell values for `Array.prototype.sort`. */
export function compareSortValues(a: unknown, b: unknown, order: SortOrder): number {
  const aEmpty = isEmpty(a)
  const bEmpty = isEmpty(b)
  if (aEmpty || bEmpty) return aEmpty === bEmpty ? 0 : aEmpty ? 1 : -1

  const dir = order === 'asc' ? 1 : -1
  const aNum = sortableNumber(a)
  const bNum = sortableNumber(b)
  if (aNum !== null && bNum !== null) return (aNum - bNum) * dir

  const aTime = typeof a === 'object' ? sortableTime(a) : null
  const bTime = typeof b === 'object' ? sortableTime(b) : null
  if (aTime !== null && bTime !== null) return (aTime - bTime) * dir

  return collator.compare(String(a), String(b)) * dir
}
