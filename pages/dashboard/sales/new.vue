<template>
  <CreateReceiptModal
    v-model="open"
    variant="page"
    :back="{ to: salesPath, label: 'Sales' }"
    @update:model-value="onOpenChange"
    @receipt-created="onCreated"
  />
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import CreateReceiptModal from '~/components/receipts/CreateReceiptModal.vue'
import { useDashboardPaths } from '~/composables/useDashboardPaths'
import { usePermissions } from '~/composables/usePermissions'

definePageMeta({ layout: 'dashboard', ssr: false })
useHead({ title: 'New sale - Storvv' })

const router = useRouter()
const { dashPath } = useDashboardPaths()
const { can } = usePermissions()
const salesPath = dashPath('receipts')

/** Opened after mount so the sale form resets and loads the same way the drawer does. */
const open = ref(false)
onMounted(() => {
  if (!can('receipts', 'create')) {
    void router.replace(can('receipts', 'view') ? salesPath : dashPath(''))
    return
  }
  open.value = true
})

function onOpenChange(value: boolean) {
  if (!value) void router.push(salesPath)
}

function onCreated() {
  void router.push(salesPath)
}
</script>
