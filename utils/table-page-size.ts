/**
 * How many rows a dashboard table shows per page, the same everywhere:
 * - list: everyday tables (inventory, sales, customers, trade-ins...). 25 by default, so a
 *   laptop screen shows a page with little scrolling and it loads fast on mobile data.
 * - log: tables people scan quickly (activity log). 50 by default.
 * People can switch to a bigger size; the choice is remembered per table.
 */
export type TablePageKind = 'list' | 'log'

export const TABLE_PAGE_SIZES: Record<TablePageKind, readonly number[]> = {
  list: [25, 50, 100],
  log: [50, 100],
}

export function defaultTablePageSize(kind: TablePageKind = 'list'): number {
  return TABLE_PAGE_SIZES[kind][0]!
}

/** A saved size, if it is still one of this kind's options; otherwise the default. */
export function normaliseTablePageSize(value: unknown, kind: TablePageKind = 'list'): number {
  const n = Number(value)
  return TABLE_PAGE_SIZES[kind].includes(n) ? n : defaultTablePageSize(kind)
}

export const TABLE_PAGE_SIZE_STORAGE_PREFIX = 'storvv-table-rows:'
