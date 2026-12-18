<script setup lang="ts">
// Legacy redirect: the team list moved to /dashboard/branches/{branchId}/team.
// Kept so old links, bookmarks and notifications keep working.
import SSpinner from '~/components/s/SSpinner.vue'
import { storeDepartmentsPath } from '~/utils/department-routes'

definePageMeta({
  layout: 'dashboard',
  middleware: ['auth'],
  ssr: false,
})

const route = useRoute()
const storeId = route.params.storeId as string

await navigateTo(
  { path: storeDepartmentsPath(storeId), query: route.query },
  { replace: true }
)
</script>

<template>
  <div class="ds-root s-c s-page s-redirect" role="status">
    <SSpinner :size="16" />
    Opening team…
  </div>
</template>
