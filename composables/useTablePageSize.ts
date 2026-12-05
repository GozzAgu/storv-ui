import { ref, watch, type Ref } from 'vue'
import {
  TABLE_PAGE_SIZE_STORAGE_PREFIX,
  TABLE_PAGE_SIZES,
  normaliseTablePageSize,
  type TablePageKind,
} from '~/utils/table-page-size'

function readSaved(storageKey: string): string | null {
  if (!import.meta.client) return null
  try {
    return localStorage.getItem(storageKey)
  } catch {
    return null // Storage blocked: use the default
  }
}

/**
 * Rows per page for one dashboard table: the size this person last picked for this table, or
 * the default. Read straight away (the dashboard only renders in the browser), so the first
 * fetch already uses the right size.
 */
export function useTablePageSize(
  tableKey: string,
  kind: TablePageKind = 'list'
): { pageSize: Ref<number>; pageSizeOptions: readonly number[] } {
  const storageKey = `${TABLE_PAGE_SIZE_STORAGE_PREFIX}${tableKey}`
  const pageSize = ref(normaliseTablePageSize(readSaved(storageKey), kind))

  watch(pageSize, (size) => {
    try {
      localStorage.setItem(storageKey, String(size))
    } catch {
      // Storage blocked: the choice lasts for this visit only
    }
  })

  return { pageSize, pageSizeOptions: TABLE_PAGE_SIZES[kind] }
}
