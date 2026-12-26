<template>
  <CreateReceiptModal
    v-model="open"
    variant="page"
    :prefill="receiptPrefill"
    :back="back"
    @update:model-value="onOpenChange"
    @receipt-created="onCreated"
  />
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import CreateReceiptModal from '~/components/receipts/CreateReceiptModal.vue'
import { useConvertLeadToSale } from '~/composables/leads/useConvertLeadToSale'
import { useAppToast } from '~/composables/useAppToast'
import { useDashboardPaths } from '~/composables/useDashboardPaths'
import { usePermissions } from '~/composables/usePermissions'
import { useSubscriptionFeatures } from '~/composables/useSubscriptionFeatures'
import { useSalesLeadsStore } from '~/stores/salesLeads'
import { isOpenSalesLeadStatus } from '~/types/leads'

definePageMeta({ layout: 'dashboard', ssr: false })
useHead({ title: 'New sale - Storvv' })

const route = useRoute()
const router = useRouter()
const toast = useAppToast()
const { dashPath } = useDashboardPaths()
const { can } = usePermissions()
const { canUse: canUseSubscriptionFeature } = useSubscriptionFeatures()
const salesLeadsStore = useSalesLeadsStore()
const {
  showReceiptModal: open,
  receiptPrefill,
  openConvertModal,
  onReceiptCreated,
} = useConvertLeadToSale()

const salesPath = dashPath('receipts')
/** Set when the sale comes from an enquiry (?lead=<id>): it is marked won once the sale is saved. */
const leadId = typeof route.query.lead === 'string' ? route.query.lead : ''
const leadName = ref('')
const back = computed(() =>
  leadId
    ? { to: dashPath(`leads/${leadId}`), label: leadName.value || 'Sales lead' }
    : { to: salesPath, label: 'Sales' }
)

/** Opened after mount so the sale form resets and loads the same way the drawer does. */
onMounted(async () => {
  if (!can('receipts', 'create')) {
    void router.replace(can('receipts', 'view') ? salesPath : dashPath(''))
    return
  }
  if (!leadId) {
    open.value = true
    return
  }

  const canOpenLead = canUseSubscriptionFeature('sales_leads') && can('leads', 'view')
  const lead = canOpenLead ? await salesLeadsStore.fetchLeadById(leadId) : null
  if (!lead || !isOpenSalesLeadStatus(lead.status)) {
    toast.error(lead ? 'This enquiry is already closed.' : 'This enquiry could not be opened.')
    void router.replace(lead ? back.value.to : dashPath('leads'))
    return
  }
  leadName.value = lead.customerName
  openConvertModal(lead)
})

function onOpenChange(value: boolean) {
  if (!value) void router.push(back.value.to)
}

function onCreated(receipt: { id?: string; total?: number }) {
  if (leadId) void onReceiptCreated(receipt)
  void router.push(back.value.to)
}
</script>
