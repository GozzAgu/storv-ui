import { computed, ref } from 'vue'
import { useInventoryStore } from '~/stores/inventory'
import { useUserStore } from '~/stores/user'
import { collectLowStockRows, type LowStockRow } from '~/utils/low-stock-items'

/**
 * Low-stock lines for pages outside the dashboard (the Sales nudge). Loads folders +
 * their availability stats on demand, then reuses collectLowStockRows — the same
 * helper behind the reorder-list export — so the numbers never diverge.
 */
export function useLowStockItems() {
  const inventoryStore = useInventoryStore()
  const userStore = useUserStore()

  const folderItems = ref<Record<string, import('~/stores/inventory').InventoryItem[]>>({})
  const loading = ref(false)
  const loaded = ref(false)

  const threshold = computed(
    () => userStore.userData?.storeDetails?.settings?.inventory?.lowStockThreshold || 10
  )

  const lowStockItems = computed((): LowStockRow[] =>
    collectLowStockRows(inventoryStore.folders, folderItems.value, threshold.value)
  )

  async function loadLowStock(options?: { force?: boolean }) {
    if (loading.value) return
    loading.value = true
    try {
      if (inventoryStore.folders.length === 0 || options?.force) {
        await inventoryStore.fetchFolders(options)
      }
      folderItems.value = await inventoryStore.fetchFolderAvailabilityStats(options)
      loaded.value = true
    } catch (error) {
      console.error('[low-stock] failed to load inventory stats', error)
    } finally {
      loading.value = false
    }
  }

  return { lowStockItems, loading, loaded, loadLowStock }
}
