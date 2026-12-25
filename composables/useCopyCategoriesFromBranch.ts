import { computed } from 'vue'
import type { Store } from '~/composables/useStores'
import { useStoresStore } from '~/stores/stores'
import { useUserStore } from '~/stores/user'
import { resolveEffectiveSubscriptionPlan } from '~/types/subscription'

export function branchDisplayLabel(store: Store): string {
  return store.name?.trim() || store.description?.trim() || store.id
}

/** Who may copy categories between branches (owners on Enterprise), and the branches to copy from. */
export function useCopyCategoriesFromBranch() {
  const userStore = useUserStore()
  const storesStore = useStoresStore()
  const { canManageBranches } = useBusinessCapabilities()
  const { canCreateInventoryFolders } = usePermissions()

  const canCopyFromBranch = computed(
    () =>
      userStore.userData?.role === 'superAdmin' &&
      canManageBranches.value &&
      resolveEffectiveSubscriptionPlan(userStore.userData) === 'storvv_enterprise' &&
      canCreateInventoryFolders.value &&
      storesStore.activeStores.length > 1
  )

  const otherBranches = computed<Store[]>(() => {
    const currentId = storesStore.currentStoreId
    if (!canManageBranches.value || !currentId) return []
    return storesStore.stores
      .filter((store) => store.isActive && store.id !== currentId)
      .sort((a, b) =>
        (a.name || '').localeCompare(b.name || '', undefined, { sensitivity: 'base' })
      )
  })

  return { canCopyFromBranch, otherBranches }
}
