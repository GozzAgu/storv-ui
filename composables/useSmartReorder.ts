import { computed, ref } from 'vue'
import { useInventoryStore } from '~/stores/inventory'
import { useReceiptsStore } from '~/stores/receipts'
import {
  buildReorderForecast,
  collectItemStock,
  computeSalesVelocity,
  type ReorderForecastOptions,
  type ReorderForecastRow,
} from '~/utils/smart-reorder'

/**
 * Demand-aware reorder forecast for the inventory page. Reuses the same inventory
 * data the low-stock list loads (folders + availability stats) and the already-live
 * receipts list for the sell-rate, so it adds no new Firestore reads and never writes.
 */
export function useSmartReorder(options?: ReorderForecastOptions) {
  const inventoryStore = useInventoryStore()
  const receiptsStore = useReceiptsStore()

  const folderItems = ref<Record<string, import('~/stores/inventory').InventoryItem[]>>({})
  const loading = ref(false)
  const loaded = ref(false)

  const forecast = computed<ReorderForecastRow[]>(() => {
    const stock = collectItemStock(inventoryStore.folders, folderItems.value)
    const velocity = computeSalesVelocity(receiptsStore.receipts, options)
    return buildReorderForecast(stock, velocity, options)
  })

  /** True once we have the stock snapshot but no item is forecast to run out soon. */
  const hasData = computed(() => loaded.value && folderItems.value && Object.keys(folderItems.value).length > 0)

  async function load(opts?: { force?: boolean }) {
    if (loading.value) return
    loading.value = true
    try {
      if (inventoryStore.folders.length === 0 || opts?.force) {
        await inventoryStore.fetchFolders(opts)
      }
      // Need sales history for the sell-rate; the list is shared/live once loaded.
      if (receiptsStore.receipts.length === 0 || opts?.force) {
        await receiptsStore.fetchReceipts(opts)
      }
      folderItems.value = await inventoryStore.fetchFolderAvailabilityStats(opts)
      loaded.value = true
    } catch (error) {
      console.error('[smart-reorder] failed to load forecast data', error)
    } finally {
      loading.value = false
    }
  }

  return { forecast, loading, loaded, hasData, load }
}
