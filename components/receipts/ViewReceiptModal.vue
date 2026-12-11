<template>
  <SDialog
    :open="props.modelValue"
    :title="receipt ? `Receipt ${receipt.receiptNumber}` : 'Receipt'"
    size="lg"
    :dismissible="!isPrinting"
    @update:open="(value: boolean) => emit('update:modelValue', value)"
  >
    <div v-if="!receipt" class="s-receipt-view__loading">
      <SSpinner :size="24" />
      <p>Loading receipt…</p>
    </div>

    <div v-else class="s-receipt-view">
      <div ref="receiptContent" class="s-receipt-doc">
        <header class="s-receipt-doc__header">
          <img
            v-if="storeLogoUrl"
            :src="storeLogoUrl"
            alt="Store logo"
            class="s-receipt-doc__logo"
          />
          <h1 class="s-receipt-doc__title">{{ businessName }}</h1>
          <p v-if="branchName" class="s-receipt-doc__sub">{{ branchName }}</p>
          <p v-if="storePhone || storeEmail" class="s-receipt-doc__fine">
            <span v-if="storePhone">{{ storePhone }}</span
            ><span v-if="storePhone && storeEmail"> · </span
            ><span v-if="storeEmail">{{ storeEmail }}</span>
          </p>
        </header>

        <section class="s-receipt-doc__section s-receipt-doc__meta">
          <div>
            <p class="s-receipt-doc__label">Receipt no.</p>
            <p class="s-receipt-doc__value s-receipt-doc__value--strong">
              {{ receipt.receiptNumber }}
            </p>
          </div>
          <div>
            <p class="s-receipt-doc__label">Date</p>
            <p class="s-receipt-doc__value">
              {{ formatReceiptDate(receipt.date) }}
              <span class="s-receipt-doc__muted">· {{ formatReceiptTime(receipt.date) }}</span>
            </p>
          </div>
          <div>
            <p class="s-receipt-doc__label">Billed to</p>
            <p class="s-receipt-doc__value s-receipt-doc__value--strong">
              {{ receipt.customerName }}
            </p>
            <p v-if="receipt.customerEmail" class="s-receipt-doc__fine">
              {{ receipt.customerEmail }}
            </p>
          </div>
          <div class="s-receipt-doc__meta-status">
            <span class="s-receipt-doc__status" :class="`s-receipt-doc__status--${receipt.status}`">
              {{ receiptStatusLabel }}
            </span>
            <span v-if="receipt.isSwapIn" class="s-receipt-doc__status">Swap-in</span>
            <span
              v-if="receipt.edited"
              class="s-receipt-doc__status s-receipt-doc__status--edited"
              :title="
                receipt.lastEditedAt
                  ? `Edited ${formatReceiptDate(receipt.lastEditedAt)}`
                  : 'Edited after it was recorded'
              "
              >Edited</span
            >
          </div>
        </section>

        <section class="s-receipt-doc__section">
          <div class="s-receipt-doc__table-wrap">
            <table class="s-receipt-doc__table">
              <thead>
                <tr>
                  <th scope="col">Item</th>
                  <th scope="col" class="s-receipt-doc__center">Qty</th>
                  <th scope="col" class="s-receipt-doc__num">Price</th>
                  <th scope="col" class="s-receipt-doc__num">Amount</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(item, index) in receipt.items" :key="index">
                  <td>
                    <p class="s-receipt-doc__item-name">{{ item.itemName }}</p>
                    <dl v-if="receiptItemSpecs(item).length" class="s-receipt-doc__specs">
                      <template
                        v-for="(spec, specIndex) in receiptItemSpecs(item)"
                        :key="`${index}-spec-${specIndex}`"
                      >
                        <dt>{{ spec.label }}</dt>
                        <dd>{{ spec.value }}</dd>
                      </template>
                    </dl>
                    <p v-if="item.hasDiscount" class="s-receipt-doc__discount">
                      {{
                        item.discountPercentage
                          ? `${item.discountPercentage}% off`
                          : `${formatCurrency(item.discountAmount || 0)} off`
                      }}
                    </p>
                  </td>
                  <td class="s-receipt-doc__center">{{ item.quantity }}</td>
                  <td class="s-receipt-doc__num">
                    <span v-if="item.hasDiscount && item.originalPrice" class="s-receipt-doc__was">
                      {{ formatCurrency(item.originalPrice) }}
                    </span>
                    {{ formatCurrency(item.price) }}
                  </td>
                  <td class="s-receipt-doc__num s-receipt-doc__strong">
                    <span v-if="item.hasDiscount && item.originalPrice" class="s-receipt-doc__was">
                      {{ formatCurrency((item.originalPrice || 0) * item.quantity) }}
                    </span>
                    {{ formatCurrency(item.price * item.quantity) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="s-receipt-doc__totals">
            <template v-if="hasAnyDiscount">
              <div class="s-receipt-doc__row">
                <span>Subtotal</span>
                <span>{{ formatCurrency(calculateSubtotalBeforeDiscount) }}</span>
              </div>
              <div class="s-receipt-doc__row">
                <span>Discount</span>
                <span>-{{ formatCurrency(calculateTotalDiscount) }}</span>
              </div>
            </template>
            <div v-else class="s-receipt-doc__row">
              <span>Subtotal</span>
              <span>{{ formatCurrency(lineItemsNetTotal) }}</span>
            </div>
            <div v-if="showSwapCreditLine" class="s-receipt-doc__row">
              <span>Trade-in credit</span>
              <span>-{{ formatCurrency(swapCreditAmount) }}</span>
            </div>
            <template v-if="receipt.splitPayments?.length">
              <div
                v-for="(sp, spIdx) in receipt.splitPayments"
                :key="spIdx"
                class="s-receipt-doc__row"
              >
                <span
                  >Paid by <span class="s-receipt-doc__capitalize">{{ sp.method }}</span></span
                >
                <span>{{ formatCurrency(sp.amount) }}</span>
              </div>
            </template>
            <div v-else class="s-receipt-doc__row">
              <span>Payment</span>
              <span class="s-receipt-doc__capitalize">{{ receipt.paymentMethod }}</span>
            </div>
            <div class="s-receipt-doc__grand">
              <span>{{ receiptTotalLabel }}</span>
              <span>{{ formatCurrency(customerTotal) }}</span>
            </div>
          </div>
        </section>

        <section v-if="receipt.notes" class="s-receipt-doc__section">
          <p class="s-receipt-doc__label">Notes</p>
          <p class="s-receipt-doc__note">{{ receipt.notes }}</p>
        </section>

        <section v-if="receipt.isSwapIn" class="s-receipt-doc__section">
          <p class="s-receipt-doc__label">Trade-in received</p>
          <p v-if="swapInItemLoading" class="s-receipt-doc__muted">Loading trade-in details…</p>
          <p v-else-if="swapInItemError" class="s-receipt-doc__note">
            {{ friendlyDisplayMessage(swapInItemError) }}
          </p>
          <template v-else-if="swapInPrimaryLabel">
            <p class="s-receipt-doc__item-name">{{ swapInPrimaryLabel }}</p>
            <dl v-if="swapInSpecs.length" class="s-receipt-doc__specs">
              <template v-for="(spec, i) in swapInSpecs" :key="`swap-in-spec-${i}`">
                <dt>{{ spec.label }}</dt>
                <dd>{{ spec.value }}</dd>
              </template>
            </dl>
          </template>
          <p v-else-if="swapInFolderName" class="s-receipt-doc__note">
            Added to {{ swapInFolderName }}
          </p>
          <p v-else-if="receipt.swapInItemId" class="s-receipt-doc__muted">
            Trade-in recorded; details unavailable.
          </p>
        </section>

        <section
          v-if="hasReceiptPolicyContent"
          class="s-receipt-doc__section s-receipt-doc__policies"
        >
          <div v-if="receiptPolicies.salesTerms">
            <p class="s-receipt-doc__label">Terms & conditions</p>
            <p class="s-receipt-doc__note s-receipt-doc__note--fine">
              {{ receiptPolicies.salesTerms }}
            </p>
          </div>
          <div v-if="receiptPolicies.refundPolicy">
            <p class="s-receipt-doc__label">Refund policy</p>
            <p class="s-receipt-doc__note s-receipt-doc__note--fine">
              {{ receiptPolicies.refundPolicy }}
            </p>
          </div>
          <div v-if="receiptPolicies.warrantyPolicy">
            <p class="s-receipt-doc__label">Warranty policy</p>
            <p class="s-receipt-doc__note s-receipt-doc__note--fine">
              {{ receiptPolicies.warrantyPolicy }}
            </p>
          </div>
        </section>

        <footer class="s-receipt-doc__footer">
          <p class="s-receipt-doc__thanks">Thank you for your business</p>
          <p class="s-receipt-doc__fine">
            <span v-if="receipt.createdByUserName"
              >Issued by {{ receipt.createdByUserName }} · </span
            >Generated by Storvv
          </p>
        </footer>
      </div>

      <section v-if="showInternalPanel" class="s-receipt-internal" aria-label="Only visible to you">
        <p class="s-receipt-internal__title">Only visible to you · not on the customer's copy</p>
        <dl class="s-receipt-internal__grid">
          <template v-if="showProfitRows">
            <div>
              <dt>Cost of goods</dt>
              <dd>{{ formatCurrency(receiptCogs) }}</dd>
            </div>
            <div>
              <dt>Gross profit</dt>
              <dd class="s-receipt-internal__strong">
                {{ formatCurrency(receiptGrossProfitAmount) }}
                <span v-if="receiptMarginPercent !== null" class="s-receipt-internal__muted">
                  · {{ receiptMarginPercent }}%
                </span>
              </dd>
            </div>
          </template>
          <div v-if="showCommissionRows">
            <dt>
              Commission{{
                receipt.commissionOwedToName ? ` · ${receipt.commissionOwedToName}` : ''
              }}
            </dt>
            <dd>
              {{ formatCurrency(receipt.commissionAmount || 0) }}
              <span v-if="receipt.commissionStatus === 'paid'" class="s-receipt-internal__muted">
                · Paid
              </span>
              <button
                v-else
                type="button"
                class="s-receipt-internal__link"
                :disabled="isMarkingCommissionPaid"
                @click="markCommissionAsPaid"
              >
                Mark as paid
              </button>
            </dd>
          </div>
        </dl>
      </section>
    </div>

    <template #footer>
      <div class="s-dialog__foot-start">
        <SButton
          variant="ghost"
          :disabled="!receipt"
          @click="receipt && copyReceiptNumber(receipt.receiptNumber)"
        >
          <template #leading>
            <ClipboardDocumentIcon :size="16" :stroke-width="1.75" aria-hidden="true" />
          </template>
          Copy number
        </SButton>
        <SButton
          variant="ghost"
          :loading="isSendingEmail"
          :disabled="!receipt"
          @click="emailReceipt"
        >
          <template #leading>
            <EnvelopeIcon
              v-if="!isSendingEmail"
              :size="16"
              :stroke-width="1.75"
              aria-hidden="true"
            />
          </template>
          Email receipt
        </SButton>
      </div>
      <SButton variant="primary" :loading="isPrinting" :disabled="!receipt" @click="handlePrintPDF">
        <template #leading>
          <ArrowDownTrayIcon
            v-if="!isPrinting"
            :size="16"
            :stroke-width="1.75"
            aria-hidden="true"
          />
        </template>
        {{ isPrinting ? 'Generating…' : 'Download receipt' }}
      </SButton>
    </template>
  </SDialog>

  <SDialog
    :open="showEmailPrompt"
    title="Email receipt"
    description="Customer did not provide email, input their email here to send to them."
    size="sm"
    @update:open="(value: boolean) => (showEmailPrompt = value)"
  >
    <form id="receipt-contact-prompt" @submit.prevent="sendToEnteredContact">
      <SInput
        v-model="contactInput"
        type="email"
        label="Customer's email"
        placeholder="e.g. ada@example.com"
        autocomplete="email"
        :error="contactError"
        data-autofocus
      />
    </form>
    <template #footer>
      <SButton variant="ghost" @click="showEmailPrompt = false">Cancel</SButton>
      <SButton variant="primary" type="submit" form="receipt-contact-prompt">Send</SButton>
    </template>
  </SDialog>
</template>

<script setup lang="ts">
import { friendlyDisplayMessage } from '~/utils/friendly-error'
import SDialog from '~/components/s/SDialog.vue'
import SButton from '~/components/s/SButton.vue'
import SInput from '~/components/s/SInput.vue'
import SSpinner from '~/components/s/SSpinner.vue'
import { ref, reactive, computed, watch, onMounted, nextTick, shallowRef } from 'vue'
import { ArrowDownTrayIcon, ClipboardDocumentIcon, EnvelopeIcon } from '~/utils/app-icons'
import { blobToBase64 } from '~/utils/file-share'
import { isValidContactEmail } from '~/utils/contact-detect'
import { useAuthenticatedFetch } from '~/composables/useAuthenticatedFetch'
import { isDemoModeActive } from '~/utils/demo-mode'
import { useSalesApi } from '~/composables/useSalesApi'
import { useReceiptsStore, type Receipt, type ReceiptItem } from '~/stores/receipts'
import type { InventoryItem } from '~/stores/inventory'
import { useUserStore } from '~/stores/user'
import { useAuthStore } from '~/stores/auth'
import { useInventoryStore } from '~/stores/inventory'
import { usePreferences } from '~/composables/usePreferences'
import { useCopy } from '~/composables/useCopy'
import {
  getProductDetailLines,
  getInventoryItemDetailLines,
} from '~/composables/useReceiptProductDetails'
import { getInventoryItemDisplayName } from '~/composables/useInventoryItemDisplay'
import { useAppToast } from '~/composables/useAppToast'
import { useUser } from '~/composables/useUser'
import { getQueryUserId } from '~/composables/useFirestorePaths'
import { loadReceiptPdfFonts, renderReceiptPdf } from '~/utils/receipt-pdf'
import { useReceiptPaperHeader } from '~/composables/useReceiptPaperHeader'
import { usePermissions } from '~/composables/usePermissions'
import { fetchProxiedImageDataUrl } from '~/utils/proxy-image-fetch'
import { receiptGrossProfit, receiptLineCogs } from '~/utils/inventory-item-cost'
import { receiptBalanceDue, receiptSaleTotal } from '~/utils/receipt-balance'

interface Props {
  modelValue: boolean
  receipt: Receipt | null
}

const props = defineProps<Props>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

const receiptContent = ref<HTMLElement | null>(null)
const isCapturingPdf = ref(false)
const isPrinting = ref(false)
const { copyToClipboard } = useCopy()
const toast = useAppToast()

const copyReceiptNumber = (receiptNumber: string) => {
  copyToClipboard(receiptNumber, 'Receipt number')
}

/** The last PDF made for emailing, kept so sending again doesn't rebuild it. */
const emailPdf = shallowRef<{ receiptId: string; file: File } | null>(null)

async function receiptPdfFile(receipt: Receipt): Promise<File> {
  if (emailPdf.value?.receiptId === receipt.id) return emailPdf.value.file
  if (!receiptContent.value) throw new Error('Receipt is not ready yet')
  isCapturingPdf.value = true
  try {
    const pdf = await receiptElementToJsPdf(receiptContent.value)
    const file = new File([pdf.output('blob')], `receipt-${receipt.receiptNumber}.pdf`, {
      type: 'application/pdf',
    })
    emailPdf.value = { receiptId: receipt.id, file }
    return file
  } finally {
    isCapturingPdf.value = false
  }
}

// Without an email on the sale, ask for one; it is then saved to the sale.
const showEmailPrompt = ref(false)
const contactInput = ref('')
const contactError = ref('')

function emailReceipt() {
  const receipt = props.receipt
  if (!receipt || isSendingEmail.value) return
  const email = receipt.customerEmail?.trim() || ''
  if (isValidContactEmail(email)) {
    void sendReceiptToEmail(receipt, email)
    return
  }
  contactInput.value = ''
  contactError.value = ''
  showEmailPrompt.value = true
}

function sendToEnteredContact() {
  const receipt = props.receipt
  const value = contactInput.value.trim()
  if (!receipt) return
  if (!isValidContactEmail(value)) {
    contactError.value = 'Enter a full email address, e.g. ada@example.com.'
    return
  }
  showEmailPrompt.value = false
  void sendReceiptToEmail(receipt, value)
  void saveCustomerEmailOnSale(receipt, value)
}

// Email receipt: built and sent by the server (Resend) from the stored sale, with the PDF.
const isSendingEmail = ref(false)
const { authFetch } = useAuthenticatedFetch()

async function sendReceiptToEmail(receipt: Receipt, email: string) {
  if (isDemoModeActive()) {
    toast.success(`In your own account this receipt would be emailed to ${email}.`)
    return
  }
  isSendingEmail.value = true
  try {
    let pdfBase64: string | undefined
    try {
      pdfBase64 = await blobToBase64(await receiptPdfFile(receipt))
    } catch (error) {
      // The email still carries the full receipt in its body.
      console.warn('[ViewReceiptModal] Sending the email without the PDF:', error)
    }
    const ownerUserId = await getQueryUserId()
    await authFetch('/api/receipts/send-email', {
      method: 'POST',
      body: {
        ownerUserId,
        storeId: receipt.storeId,
        receiptId: receipt.id,
        receiptNumber: receipt.receiptNumber,
        customerEmail: email,
        pdfBase64,
      },
    })
    toast.success(`Receipt emailed to ${email}.`)
  } catch (error) {
    console.error('[ViewReceiptModal] Email send failed:', error)
    const err = error as { data?: { message?: string }; message?: string }
    toast.error(
      friendlyDisplayMessage(
        err?.data?.message || err?.message || '',
        'Could not email the receipt. Try again.'
      )
    )
  } finally {
    isSendingEmail.value = false
  }
}

const salesApi = useSalesApi()

/**
 * Keeps the email on the sale for next time, through the audited sale edit (it shows in the
 * sale's history). Needs receipts.edit; without it the receipt is still sent, just not saved.
 */
async function saveCustomerEmailOnSale(receipt: Receipt, email: string) {
  if (!canEditSaleDetails.value) return
  const changes = { customerEmail: email }
  const reason = 'Added the customer’s email when sending the receipt'
  try {
    if (isDemoModeActive()) {
      await receiptsStore.updateReceipt(receipt.id, changes)
    } else {
      const result = await salesApi.editSale(receipt.id, changes, reason)
      receiptsStore.applyReceiptEdit(receipt.id, result.changes, {
        editCount: result.editCount,
        reason,
      })
    }
    toast.success('Email saved to this sale.')
  } catch (error) {
    console.warn('[ViewReceiptModal] Could not save the customer contact:', error)
  }
}

const userStore = useUserStore()
const { canViewProfitAndCost, canManageCommissions, canEditSaleDetails } = usePermissions()
const { getUserDocument } = useUser()
const receiptsStore = useReceiptsStore()
const isMarkingCommissionPaid = ref(false)
const markCommissionAsPaid = async () => {
  if (!props.receipt || isMarkingCommissionPaid.value) return
  isMarkingCommissionPaid.value = true
  try {
    await receiptsStore.markCommissionPaid(props.receipt.id)
    if (props.receipt) {
      props.receipt.commissionStatus = 'paid'
    }
    toast.success('Commission marked as paid')
  } catch (error: any) {
    toast.error(error?.message || 'Failed to update commission status')
  } finally {
    isMarkingCommissionPaid.value = false
  }
}

const receiptPolicies = reactive({
  salesTerms: '',
  refundPolicy: '',
  warrantyPolicy: '',
})

const hasReceiptPolicyContent = computed(
  () =>
    !!(receiptPolicies.salesTerms || receiptPolicies.refundPolicy || receiptPolicies.warrantyPolicy)
)

async function loadReceiptPoliciesForView() {
  receiptPolicies.salesTerms = ''
  receiptPolicies.refundPolicy = ''
  receiptPolicies.warrantyPolicy = ''
  try {
    const ownerId = await getQueryUserId()
    if (!ownerId) return
    // The owner's own profile is already loaded; only staff need the owner's document
    const ud =
      ownerId === useAuthStore().currentUser?.uid && userStore.userData
        ? userStore.userData
        : await getUserDocument(ownerId)
    const r = ud?.storeDetails?.settings?.receipt
    receiptPolicies.salesTerms = (r?.salesTerms || '').trim()
    receiptPolicies.refundPolicy = (r?.refundPolicy || '').trim()
    receiptPolicies.warrantyPolicy = (r?.warrantyPolicy || '').trim()
  } catch (e) {
    console.warn('[ViewReceiptModal] Could not load receipt policies:', e)
  }
}
const inventoryStore = useInventoryStore()
const { formatCurrency, preferences } = usePreferences()

function lookupInventoryItemForReceipt(itemId: string): InventoryItem | null {
  for (const list of Object.values(inventoryStore.items)) {
    const hit = list.find((i) => i.id === itemId)
    if (hit) return hit
  }
  return null
}

const receiptCogs = computed(() => {
  if (!props.receipt || !canViewProfitAndCost.value) return 0
  return receiptLineCogs(props.receipt, lookupInventoryItemForReceipt)
})

const receiptGrossProfitAmount = computed(() => {
  if (!props.receipt || !canViewProfitAndCost.value) return 0
  return receiptGrossProfit(props.receipt, lookupInventoryItemForReceipt)
})

const customerTotal = computed(() => (props.receipt ? receiptSaleTotal(props.receipt) : 0))

const receiptMarginPercent = computed(() => {
  const total = customerTotal.value
  if (!total || total <= 0) return null
  return Math.round((receiptGrossProfitAmount.value / total) * 100)
})

const showProfitRows = computed(
  () => canViewProfitAndCost.value && props.receipt?.status === 'completed'
)
const showCommissionRows = computed(
  () => canManageCommissions.value && (props.receipt?.commissionAmount || 0) > 0
)
const showInternalPanel = computed(() => showProfitRows.value || showCommissionRows.value)

const RECEIPT_STATUS_LABELS: Record<Receipt['status'], string> = {
  completed: 'Completed',
  pending: 'Pending',
  refunded: 'Refunded',
  balance_due: 'Balance due',
  cancelled: 'Cancelled',
}
const receiptStatusLabel = computed(() => {
  if (!props.receipt) return ''
  // Held returns read "Return pending" until every item has been inspected.
  if (props.receipt.status === 'refunded' && props.receipt.inspectionPending)
    return 'Return pending'
  return RECEIPT_STATUS_LABELS[props.receipt.status] ?? props.receipt.status
})

function toSpecs(lines: string[]): { label: string; value: string }[] {
  return lines.map((line) => {
    const at = line.indexOf(': ')
    return at > 0
      ? { label: line.slice(0, at), value: line.slice(at + 2) }
      : { label: '', value: line }
  })
}

function receiptItemSpecs(item: ReceiptItem) {
  return toSpecs(
    getProductDetailLines(item, {
      formatMoney: (n) => formatCurrency(n),
      omitLineItemFields: true,
    })
  )
}

const receiptRef = computed(() => props.receipt)
const { businessName, branchName, storePhone, storeEmail, storeLogoUrl, refreshOwnerUserData } =
  useReceiptPaperHeader(receiptRef)

// Swap-in folder name
const swapInFolderName = computed(() => {
  if (!props.receipt?.isSwapIn || !props.receipt?.swapInFolderId) return null
  const folder = inventoryStore.getFolderById(props.receipt.swapInFolderId)
  return folder?.name || null
})

const swapInInventoryItem = shallowRef<InventoryItem | null>(null)
const swapInItemLoading = ref(false)
const swapInItemError = ref<string | null>(null)

watch(
  () =>
    [
      props.modelValue,
      props.receipt?.isSwapIn,
      props.receipt?.swapInItemId,
      props.receipt?.storeId,
    ] as const,
  async ([open, isSwapIn, itemId, storeId]) => {
    swapInInventoryItem.value = null
    swapInItemError.value = null
    swapInItemLoading.value = false
    if (!open || !isSwapIn || !itemId || !storeId) return
    swapInItemLoading.value = true
    try {
      const item = await inventoryStore.fetchInventoryItemById(itemId, { storeId })
      swapInInventoryItem.value = item
      if (!item) {
        swapInItemError.value = 'Trade-in details are unavailable (the item may have been removed).'
      }
    } catch (e) {
      console.warn('[ViewReceiptModal] swap-in item load failed:', e)
      swapInItemError.value = 'Could not load trade-in details.'
    } finally {
      swapInItemLoading.value = false
    }
  },
  { immediate: true }
)

const swapInPrimaryLabel = computed(() => {
  if (!swapInInventoryItem.value) return ''
  return getInventoryItemDisplayName(swapInInventoryItem.value)
})

const swapInDetailLines = computed(() => {
  if (!swapInInventoryItem.value) return []
  return getInventoryItemDetailLines(swapInInventoryItem.value, {
    formatMoney: (n) => formatCurrency(n),
    // Customer-facing: never the trade-in's resale price, cost or buyback flags
    omitLineItemFields: true,
  })
})

const swapInSpecs = computed(() => toSpecs(swapInDetailLines.value))

const authStore = useAuthStore()

// Discount calculations
const hasAnyDiscount = computed(() => {
  return props.receipt?.items?.some((item) => item.hasDiscount) || false
})

const calculateSubtotalBeforeDiscount = computed(() => {
  if (!props.receipt?.items) return 0
  return props.receipt.items.reduce((total, item) => {
    const originalPrice = item.originalPrice || item.price
    return total + originalPrice * item.quantity
  }, 0)
})

const calculateTotalDiscount = computed(() => {
  if (!props.receipt?.items) return 0
  return props.receipt.items.reduce((total, item) => {
    if (item.hasDiscount && item.originalPrice) {
      const itemDiscount = (item.originalPrice - item.price) * item.quantity
      return total + itemDiscount
    }
    return total
  }, 0)
})

/** Sum of line totals (final prices × qty); merchandise before swap credit */
const lineItemsNetTotal = computed(() => {
  if (!props.receipt?.items?.length) return 0
  return props.receipt.items.reduce((t, item) => t + item.price * item.quantity, 0)
})

const swapCreditAmount = computed(() => {
  const c = props.receipt?.swapInCredit
  return typeof c === 'number' && c > 0 ? c : 0
})

/** Show swap line when we stored credit (new receipts); legacy swap receipts may omit it */
const showSwapCreditLine = computed(() => {
  return !!(props.receipt?.isSwapIn && swapCreditAmount.value > 0)
})

const receiptTotalLabel = computed(() => {
  return showSwapCreditLine.value ? 'Amount due' : 'Total'
})

// Load user data and folders if not already loaded
watch(
  () => props.modelValue,
  async (isOpen) => {
    if (isOpen) {
      await refreshOwnerUserData()
      await loadReceiptPoliciesForView()
      if (!userStore.userData && authStore.currentUser) {
        try {
          await userStore.fetchUserData(authStore.currentUser.uid)
        } catch (error) {
          console.error('Error loading user data:', error)
        }
      }
      // Load folders if receipt has swap-in and folders aren't loaded
      if (
        props.receipt?.isSwapIn &&
        props.receipt?.swapInFolderId &&
        inventoryStore.folders.length === 0
      ) {
        try {
          await inventoryStore.fetchFolders()
        } catch (error) {
          console.error('Error loading folders:', error)
        }
      }
    }
  },
  { immediate: false }
)

// Also load on mount if modal opens immediately
onMounted(async () => {
  if (props.modelValue) {
    await loadReceiptPoliciesForView()
  }
  if (props.modelValue && !userStore.userData && authStore.currentUser) {
    try {
      await userStore.fetchUserData(authStore.currentUser.uid)
    } catch (error) {
      console.error('Error loading user data:', error)
    }
  }
})

// formatCurrency is now imported from usePreferences for currency conversion

const formatReceiptDate = (date: string | Date) => {
  const dateObj = date instanceof Date ? date : new Date(date)
  return dateObj.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  })
}

const formatReceiptTime = (date: string | Date) => {
  const dateObj = date instanceof Date ? date : new Date(date)
  return dateObj.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  })
}

/** 1×1 transparent GIF: swapped in for a receipt <img> when its proxy fetch fails, so a broken image never renders */
const TRANSPARENT_1X1_GIF =
  'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'

/**
 * Convert remote images to data URLs so the PDF pipeline's <img> fetches don't fail on CORS.
 * (tainted canvas causes SecurityError on toDataURL, PDF generation fails).
 */
function resolveImgHttpUrl(src: string): string | null {
  const trimmed = src.trim()
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return null
  }
  if (trimmed.startsWith('//')) {
    if (import.meta.client && typeof window !== 'undefined') {
      return `${window.location.protocol}${trimmed}`
    }
    return `https:${trimmed}`
  }
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    return trimmed
  }
  return null
}

async function fetchProxyImageDataUrl(absoluteUrl: string): Promise<string> {
  return fetchProxiedImageDataUrl(absoluteUrl)
}

async function getReceiptLogoDataUrl(src: string): Promise<string | null> {
  const trimmed = src.trim()
  if (!trimmed) return null
  if (trimmed.startsWith('data:image/')) return trimmed
  const url = resolveImgHttpUrl(trimmed)
  if (!url) return null
  try {
    return await fetchProxyImageDataUrl(url)
  } catch {
    return null
  }
}

async function injectDataUrlsForImages(el: HTMLElement): Promise<void> {
  const images = el.querySelectorAll<HTMLImageElement>('img')
  await Promise.all(
    Array.from(images).map(async (img) => {
      const attr = img.getAttribute('src')
      const url = resolveImgHttpUrl(attr || img.currentSrc || img.src)
      if (!url) return
      try {
        const dataUrl = await fetchProxyImageDataUrl(url)
        img.src = dataUrl
        try {
          await img.decode()
        } catch {
          // Invalid/corrupt decode; still use dataUrl for render
        }
      } catch {
        img.setAttribute('src', TRANSPARENT_1X1_GIF)
      }
    })
  )
}

async function receiptElementToJsPdf(el: HTMLElement) {
  await nextTick()
  await injectDataUrlsForImages(el)
  if (!props.receipt) {
    throw new Error('Receipt data missing')
  }
  const [{ default: jsPDF }, fonts, logoDataUrl] = await Promise.all([
    import('jspdf'),
    loadReceiptPdfFonts(),
    storeLogoUrl.value ? getReceiptLogoDataUrl(storeLogoUrl.value) : Promise.resolve(null),
  ])

  const receipt = props.receipt
  // Every amount in full on a document the customer keeps: ₦7,000,000.00, never ₦7m.
  const money = (n: number) => formatCurrency(n)
  const isBalanceDue = receipt.status === 'balance_due'
  const swapDetailsReady = receipt.isSwapIn && swapInInventoryItem.value && !swapInItemLoading.value

  const pdf = new jsPDF('p', 'mm', 'a4')
  // Cost and gross profit are never printed: this is the customer's copy (downloaded, printed
  // or emailed), unlike the on-screen view which shows them to the owner.
  return renderReceiptPdf(
    pdf,
    {
      store: {
        name: businessName.value || 'Store',
        branch: branchName.value || undefined,
        phone: storePhone.value || undefined,
        email: storeEmail.value || undefined,
        logoDataUrl,
      },
      receiptNumber: receipt.receiptNumber,
      date: receipt.date instanceof Date ? receipt.date : new Date(receipt.date),
      status: receipt.status,
      customer: {
        name: receipt.customerName,
        phone: receipt.customerPhone || undefined,
        email: receipt.customerEmail || undefined,
        address: receipt.customerAddress || undefined,
      },
      servedBy: receipt.createdByUserName || undefined,
      ...(receipt.edited && { editedAt: receipt.lastEditedAt ?? new Date() }),
      items: receipt.items.map((item) => ({
        name: item.itemName,
        details: getProductDetailLines(item, { formatMoney: money, omitLineItemFields: true }),
        quantity: item.quantity,
        unitPrice: item.price,
        ...(item.hasDiscount &&
          item.originalPrice &&
          item.originalPrice > item.price && {
            originalUnitPrice: item.originalPrice,
            discountLabel: item.discountPercentage
              ? `${item.discountPercentage}% off`
              : `${money(item.originalPrice - item.price)} off each`,
          }),
        amount: item.price * item.quantity,
      })),
      totals: {
        subtotal: hasAnyDiscount.value
          ? calculateSubtotalBeforeDiscount.value
          : lineItemsNetTotal.value,
        ...(hasAnyDiscount.value && { discount: calculateTotalDiscount.value }),
        ...(showSwapCreditLine.value && { tradeInCredit: swapCreditAmount.value }),
        total: customerTotal.value,
        totalLabel: receiptTotalLabel.value,
        ...(isBalanceDue && {
          amountPaid: receipt.amountPaid ?? 0,
          balanceDue: receiptBalanceDue(receipt),
        }),
      },
      payment: {
        method: receipt.paymentMethod,
        ...(receipt.splitPayments?.length && { split: receipt.splitPayments }),
      },
      ...(receipt.isSwapIn && {
        tradeIn: {
          name: swapDetailsReady
            ? swapInPrimaryLabel.value || 'Trade-in item'
            : swapInFolderName.value
            ? `Item added to ${swapInFolderName.value}`
            : 'Trade-in item',
          category: swapInFolderName.value || undefined,
          details: swapDetailsReady ? swapInDetailLines.value : [],
        },
      }),
      notes: receipt.notes || undefined,
      policies: [
        { title: 'Terms of sale', text: receiptPolicies.salesTerms },
        { title: 'Refund policy', text: receiptPolicies.refundPolicy },
        { title: 'Warranty', text: receiptPolicies.warrantyPolicy },
      ],
      currency: (preferences.value.currency || 'NGN').toUpperCase(),
      money,
    },
    fonts
  )
}

const handlePrintPDF = async () => {
  if (!receiptContent.value || !props.receipt || isPrinting.value) return

  isPrinting.value = true

  try {
    isCapturingPdf.value = true
    const pdf = await receiptElementToJsPdf(receiptContent.value)
    pdf.save(`receipt-${props.receipt.receiptNumber}.pdf`)
  } catch (error: unknown) {
    console.error('Error generating PDF:', error)
    const msg = error instanceof Error ? error.message : String(error)
    toast.error(
      `Could not create the PDF. ${
        msg && msg.length < 180 ? `(${msg})` : 'Check the console for details.'
      }`,
      8000
    )
  } finally {
    isCapturingPdf.value = false
    isPrinting.value = false
  }
}
</script>
