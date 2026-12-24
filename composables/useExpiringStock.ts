import { computed, ref } from 'vue'
import { useInventoryStore } from '~/stores/inventory'
import { collectExpiringItems, type ExpiringRow } from '~/utils/expiry'

/**
 * Expired + soon-to-expire stock for the inventory page. Loads the same inventory
 * data the low-stock and smart-reorder lists use (folders + availability stats),
 * so it adds no new reads and never writes.
 */
export function useExpiringStock(options?: { soonDays?: number }) {
  const inventoryStore = useInventoryStore()

  const folderItems = ref<Record<string, import('~/stores/inventory').InventoryItem[]>>({})
  const loading = ref(false)
  const loaded = ref(false)

  const expiring = computed<ExpiringRow[]>(() =>
    collectExpiringItems(inventoryStore.folders, folderItems.value, { soonDays: options?.soonDays })
  )

  async function load(opts?: { force?: boolean }) {
    if (loading.value) return
    loading.value = true
    try {
      if (inventoryStore.folders.length === 0 || opts?.force) {
        await inventoryStore.fetchFolders(opts)
      }
      folderItems.value = await inventoryStore.fetchFolderAvailabilityStats(opts)
      loaded.value = true
    } catch (error) {
      console.error('[expiry] failed to load expiring stock', error)
    } finally {
      loading.value = false
    }
  }

  return { expiring, loading, loaded, load }
}
