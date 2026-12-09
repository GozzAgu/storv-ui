import { isDemoModeActive } from '~/utils/demo-mode'
import { useSalesApi } from '~/composables/useSalesApi'

/** Stores already checked this session. */
const checked = new Set<string>()

/**
 * Loans marked sold before "mark sold" recorded a sale get theirs recorded automatically, once
 * per store per session, so they show on the Sales page. The server decides who may (owner and
 * managers on Enterprise) and does nothing for anyone else. Never blocks or bothers the page.
 */
export async function syncStockLoanSales(storeId: string | null | undefined): Promise<number> {
  if (!storeId || isDemoModeActive() || checked.has(storeId)) return 0
  checked.add(storeId)
  try {
    const { recorded } = await useSalesApi().recordMissingStockLoanSales()
    return recorded
  } catch {
    checked.delete(storeId)
    return 0
  }
}
