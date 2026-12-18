<script setup lang="ts">
// Legacy redirect: a team's staff page moved to /dashboard/branches/{branchId}/team/{teamId}.
// The old URL has no branch in it, so we resolve the team's branch (storeId) and forward.
import SSpinner from '~/components/s/SSpinner.vue'
import { departmentDetailPath, resolveStoreDepartmentsPath } from '~/utils/department-routes'
import { useDepartmentsStore } from '~/stores/departments'
import { useStoresStore } from '~/stores/stores'

definePageMeta({
  layout: 'dashboard',
  middleware: ['auth'],
  ssr: false,
})

const route = useRoute()
const id = route.params.id as string
const departmentsStore = useDepartmentsStore()
const storesStore = useStoresStore()

try {
  const dept = await departmentsStore.fetchDepartment(id)
  const branchId = dept?.storeId || storesStore.currentStoreId
  if (branchId) {
    await navigateTo(departmentDetailPath(branchId, id), { replace: true })
  } else {
    await navigateTo(resolveStoreDepartmentsPath(storesStore.currentStoreId) ?? '/dashboard', {
      replace: true,
    })
  }
} catch {
  await navigateTo('/dashboard', { replace: true })
}
</script>

<template>
  <div class="ds-root s-c s-page s-redirect" role="status">
    <SSpinner :size="16" />
    Opening team…
  </div>
</template>
