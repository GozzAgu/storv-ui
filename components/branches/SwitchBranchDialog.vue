<template>
  <SDialog
    :open="open"
    role="alertdialog"
    size="sm"
    title="Switch branch?"
    :description="description"
    @update:open="(v: boolean) => { if (!v) emit('cancel') }"
  >
    <template #footer>
      <SDialogActions
        :cancel-label="cancelLabel"
        :primary-label="primaryLabel"
        :primary-icon="ArrowLeftRight"
        :primary-loading="loading"
        @cancel="emit('cancel')"
        @primary="emit('confirm')"
      />
    </template>
  </SDialog>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import SDialog from '~/components/s/SDialog.vue'
import SDialogActions from '~/components/s/SDialogActions.vue'
import { ArrowLeftRight } from '~/icons'

const props = defineProps<{
  open: boolean
  currentBranchName?: string
  targetBranchName?: string
  loading?: boolean
}>()

const emit = defineEmits<{
  confirm: []
  cancel: []
}>()

const description = computed(() => {
  const target = props.targetBranchName || 'this branch'
  return props.currentBranchName
    ? `You're working in ${props.currentBranchName}. Switch to ${target} to see its teams? This changes the active branch across your dashboard.`
    : `Switch to ${target} to see its teams? This changes the active branch across your dashboard.`
})

const primaryLabel = computed(() =>
  props.targetBranchName ? `Switch to ${props.targetBranchName}` : 'Switch branch'
)

const cancelLabel = computed(() =>
  props.currentBranchName ? `Stay on ${props.currentBranchName}` : 'Cancel'
)
</script>
