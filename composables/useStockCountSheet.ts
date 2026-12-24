import { computed, ref } from 'vue'
import { useInventoryStore } from '~/stores/inventory'
import { buildCountSheet, type CountSheetRow } from '~/utils/stocktake'

/**
 * The stocktake count sheet: one row per countable on-shelf item, with the
 * system quantity to compare a physical count against. Loads the same inventory
 * data the low-stock, smart-reorder and expiry lists use (folders + availability
 * stats), so it adds no new reads and never writes.
 */
export function useStockCountSheet() {
  const inventoryStore = useInventoryStore()

  const folderItems = ref<Record<string, import('~/stores/inventory').InventoryItem[]>>({})
  const loading = ref(false)
  const loaded = ref(false)

  const sheet = computed<CountSheetRow[]>(() =>
    buildCountSheet(inventoryStore.folders, folderItems.value)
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
      console.error('[stocktake] failed to load count sheet', error)
    } finally {
      loading.value = false
    }
  }

  return { sheet, loading, loaded, load }
}
