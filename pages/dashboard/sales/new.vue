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

definePageMeta({ layout: 'dashboard', ssr: false })
useHead({ title: 'New sale - Storvv' })

/** Opened after mount so the sale form resets and loads the same way the drawer does. */
const open = ref(false)
onMounted(() => {
  open.value = true
})

const router = useRouter()
const { dashPath } = useDashboardPaths()
const salesPath = dashPath('receipts')

function onOpenChange(value: boolean) {
  if (!value) void router.push(salesPath)
}

function onCreated() {
  void router.push(salesPath)
}
</script>
