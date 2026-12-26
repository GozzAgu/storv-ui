import { ref } from 'vue'
import type { ReceiptCreationPrefill } from '~/types/receipt-prefill'
import type { SalesLead } from '~/types/leads'
import { buildLeadReceiptPrefill } from '~/composables/leads/buildLeadReceiptPrefill'
import { useSalesLeadsStore } from '~/stores/salesLeads'
import { useAppToast } from '~/composables/useAppToast'
import { useDashboardPaths } from '~/composables/useDashboardPaths'
import { useMinWidthQuery } from '~/composables/useMinWidthQuery'

export function useConvertLeadToSale() {
  const salesLeadsStore = useSalesLeadsStore()
  const toast = useAppToast()
  const router = useRouter()
  const { dashPath } = useDashboardPaths()
  const isWideScreen = useMinWidthQuery(1024)
  const showReceiptModal = ref(false)
  const receiptPrefill = ref<ReceiptCreationPrefill | null>(null)
  const activeLeadId = ref<string | null>(null)

  /** Same as a normal sale: desktop opens the full New sale page, phones the drawer. */
  function startLeadSale(lead: SalesLead) {
    if (isWideScreen.value) {
      void router.push({ path: dashPath('sales/new'), query: { lead: lead.id } })
      return
    }
    openConvertModal(lead)
  }

  function openConvertModal(lead: SalesLead) {
    activeLeadId.value = lead.id
    receiptPrefill.value = buildLeadReceiptPrefill(lead)
    showReceiptModal.value = true
  }

  function closeConvertModal() {
    showReceiptModal.value = false
    receiptPrefill.value = null
    activeLeadId.value = null
  }

  async function onReceiptCreated(receipt: { id?: string; total?: number }) {
    const leadId = activeLeadId.value
    if (!leadId || !receipt?.id) {
      closeConvertModal()
      return
    }

    const wonRevenue = typeof receipt.total === 'number' ? receipt.total : 0
    closeConvertModal()
    try {
      await salesLeadsStore.markLeadConverted(leadId, receipt.id, wonRevenue)
      toast.success('Lead marked won')
    } catch (error) {
      console.error('[useConvertLeadToSale] Marking lead won failed:', error)
      toast.error('The sale was recorded, but the enquiry could not be marked won.')
    }
  }

  return {
    showReceiptModal,
    receiptPrefill,
    startLeadSale,
    openConvertModal,
    closeConvertModal,
    onReceiptCreated,
  }
}
