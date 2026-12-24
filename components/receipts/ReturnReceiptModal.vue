<template>
  <SDialog
    :open="props.modelValue"
    role="alertdialog"
    size="md"
    title="Return / refund"
    :description="receipt ? `Receipt #${receipt.receiptNumber}` : undefined"
    :dismissible="!isProcessing"
    @update:open="(value: boolean) => emit('update:modelValue', value)"
  >
    <div v-if="!receipt" class="s-receipt-view__loading">
      <SSpinner :size="24" />
      <p>Loading sale…</p>
    </div>

    <div v-else class="s-form">
      <section class="s-form-section">
        <h3 class="s-form-section__title">Sale information</h3>
        <dl class="s-record-summary s-record-summary--stack">
          <div class="s-record-row">
            <dt>Customer</dt>
            <dd class="s-record-row__value">{{ receipt.customerName || 'Walk-in customer' }}</dd>
          </div>
          <div class="s-record-row">
            <dt>Date</dt>
            <dd class="s-record-row__value">{{ formatDate(receipt.date) }}</dd>
          </div>
          <div class="s-record-row">
            <dt>Payment method</dt>
            <dd class="s-record-row__value">{{ receipt.paymentMethod }}</dd>
          </div>
          <div class="s-record-row">
            <dt>Total</dt>
            <dd class="s-record-row__value">{{ formatCurrency(receipt.total) }}</dd>
          </div>
          <div v-if="alreadyRefunded > 0" class="s-record-row">
            <dt>Already refunded</dt>
            <dd class="s-record-row__value">{{ formatCurrency(alreadyRefunded) }}</dd>
          </div>
        </dl>
      </section>

      <div v-if="v2 && moneyHeldKobo > 0" class="s-receipt-callout s-receipt-callout--warning">
        <p class="s-receipt-callout__title">Refund the payments first</p>
        <p>
          {{ formatCurrency(koboToNaira(moneyHeldKobo)) }} is still held on this sale (confirmed,
          awaiting confirmation or pending). Refund or reject each payment in the sale's Payments
          section, then return the items here.
        </p>
      </div>

      <SStep
        :number="1"
        title="Choose what's coming back"
        :hint="
          partialAllowed
            ? 'Untick anything the customer is keeping. Tick “Needs checking” for anything that might be faulty; a manager inspects it first.'
            : wholeOnlyReason
        "
      >
        <template #aside>
          <span class="s-step__count">{{ pickedUnits }} of {{ totalUnits }}</span>
        </template>
        <ul class="s-record-rows s-receipt-items">
          <li
            v-for="(item, index) in receipt.items"
            :key="index"
            class="s-record-row s-return-line"
            :class="{ 's-return-line--off': !qtyFor(index) }"
          >
            <span class="s-return-line__main">
              <SCheckbox
                :model-value="qtyFor(index) > 0"
                :disabled="!partialAllowed"
                :label="`${item.itemName}${item.serialNo ? ` · ${item.serialNo}` : ''}`"
                @update:model-value="(on: boolean) => setLine(index, on ? lineQty(item) : 0)"
              />
              <span v-if="lineQty(item) > 1 && qtyFor(index) > 0" class="s-return-line__qty">
                <SInput
                  :model-value="qtyFor(index)"
                  type="number"
                  inputmode="numeric"
                  :label="`How many of ${lineQty(item)} are coming back?`"
                  :disabled="!partialAllowed"
                  @update:model-value="(v) => setLine(index, clampQty(v, lineQty(item)))"
                />
              </span>
              <SCheckbox
                v-if="item.itemId && qtyFor(index) > 0"
                :model-value="heldItemIds.includes(item.itemId)"
                label="Needs checking, hold it off sale"
                @update:model-value="(on: boolean) => toggleHeld(item.itemId, on)"
              />
            </span>
            <span class="s-record-row__value">
              {{ formatCurrency(item.price * (qtyFor(index) || lineQty(item))) }}
            </span>
          </li>
        </ul>
        <p v-if="picks.length === 0" class="s-field__error" role="alert">
          Choose at least one item.
        </p>
        <p v-else-if="!whole" class="s-receipt-callout">
          The sale stays open with the items the customer keeps, and its total goes down by the
          refund.
        </p>
        <p v-if="heldItemIds.length" class="s-receipt-callout">
          {{ heldItemIds.length }} item{{ heldItemIds.length === 1 ? '' : 's' }} will be held for
          inspection. A manager decides from Returns → To inspect whether it goes back on sale or
          back to the supplier.
        </p>
      </SStep>

      <SStep
        :number="2"
        title="Money back"
        :hint="
          v2
            ? 'Payments refunds go back through the sale’s Payments section.'
            : 'Lower it if the shop keeps part, for example for a damaged box.'
        "
      >
        <dl class="s-record-summary s-record-summary--stack">
          <div class="s-record-row">
            <dt>{{ whole ? 'Sale total' : 'These items sold for' }}</dt>
            <dd class="s-record-row__value">{{ formatCurrency(refundValue) }}</dd>
          </div>
        </dl>
        <div v-if="!v2" class="s-return-money">
          <SInput
            :model-value="amount"
            type="number"
            inputmode="decimal"
            label="Give back"
            :error="amountError"
            @update:model-value="(v) => (amountInput = typeof v === 'number' ? v : null)"
          />
          <SSelect v-model="refundMethod" label="Given back by" :options="methodOptions" />
        </div>
        <p v-if="amountLowered && !amountError" class="s-receipt-callout">
          The shop keeps {{ formatCurrency(refundValue - amount) }}. Say why in step 3.
        </p>
      </SStep>

      <SStep
        :number="3"
        :title="heldItemIds.length ? 'Note what the customer said is wrong' : 'Give a reason'"
        :hint="
          reasonRequired
            ? 'Needed for this refund. A few words is enough.'
            : 'Helps you spot patterns in returns later.'
        "
        :optional="!reasonRequired"
        :done="reasonRequired && reasonValid"
      >
        <SField
          :label="heldItemIds.length ? 'What did the customer say is wrong?' : 'Return reason'"
          :hint="reasonRequired ? 'Required' : 'Optional'"
        >
          <STextarea
            v-model="returnReason"
            :rows="2"
            :placeholder="
              heldItemIds.length
                ? 'e.g. Screen flickers, battery drains overnight'
                : 'e.g. Customer changed their mind about the charger'
            "
          />
        </SField>
      </SStep>

      <SStep
        :number="4"
        title="Confirm the refund"
        hint="Check the items and the amount, then tick the box."
        :done="confirmed"
      >
        <SCheckbox v-model="confirmed" :label="confirmLabel" />
      </SStep>
    </div>

    <template #footer>
      <SStepSummary v-if="receipt">
        <template v-if="v2 && moneyHeldKobo > 0">
          Refund the payments in the sale's Payments section first.
        </template>
        <template v-else-if="picks.length === 0">Choose at least one item.</template>
        <template v-else-if="amountError">{{ amountError }}</template>
        <template v-else-if="reasonRequired && !reasonValid">
          Say why
          {{
            heldItemIds.length
              ? 'the items need checking'
              : amountLowered
              ? 'the customer gets less back'
              : 'this is being refunded'
          }}.
        </template>
        <template v-else-if="!confirmed">Tick the box in step 4 to confirm.</template>
        <template v-else>
          <strong>{{ formatCurrency(amount) }}</strong> back ·
          <strong>{{ restockUnits }}</strong> back on sale
          <template v-if="heldItemIds.length">
            · <strong>{{ heldItemIds.length }}</strong> held for checking
          </template>
        </template>
      </SStepSummary>
      <SDialogActions
        :primary-label="
          isProcessing
            ? 'Processing…'
            : whole
            ? 'Refund whole sale'
            : `Refund ${pickedUnits} item${pickedUnits === 1 ? '' : 's'}`
        "
        :primary-icon="ArrowPathIcon"
        :primary-loading="isProcessing"
        :primary-disabled="!canSubmit"
        @cancel="handleCancel"
        @primary="handleConfirmReturn"
      />
    </template>
  </SDialog>
</template>

<script setup lang="ts">
import SDialog from '~/components/s/SDialog.vue'
import SDialogActions from '~/components/s/SDialogActions.vue'
import SField from '~/components/s/SField.vue'
import SInput from '~/components/s/SInput.vue'
import SSelect from '~/components/s/SSelect.vue'
import STextarea from '~/components/s/STextarea.vue'
import SCheckbox from '~/components/s/SCheckbox.vue'
import SSpinner from '~/components/s/SSpinner.vue'
import SStep from '~/components/s/SStep.vue'
import SStepSummary from '~/components/s/SStepSummary.vue'
import { computed, ref, watch } from 'vue'
import { ArrowPathIcon } from '~/utils/app-icons'
import { useReceiptsStore, type Receipt, type ReceiptItem } from '~/stores/receipts'
import { useInventoryStore } from '~/stores/inventory'
import { usePreferences } from '~/composables/usePreferences'
import { useSensitiveAction } from '~/composables/useSensitiveAction'
import { useHaptics } from '~/composables/useHaptics'
import { useAppToast } from '~/composables/useAppToast'
import { koboToNaira } from '~/utils/money-kobo'
import { playRefundChime } from '~/utils/chime'
import { isV2Sale } from '~/utils/payments-v2-tenders'
import { useSalesApi } from '~/composables/useSalesApi'
import { isDemoModeActive } from '~/utils/demo-mode'
import { invalidateFolderItemCaches } from '~/utils/inventory-items-firestore'
import { useInspectionHoldsStore } from '~/stores/inspectionHolds'
import { demoHoldsFromReceipt } from '~/utils/supplier-return-display'
import { DEFAULT_PAYMENT_TENDERS } from '~/utils/payment-tenders'
import { getApiErrorMessage } from '~/utils/api-error-message'
import { roundMoney } from '~/utils/receipt-balance'
import {
  isWholeRefund,
  receiptRefundedAmount,
  refundLineQuantity,
  refundLinesValue,
  type RefundLinePick,
} from '~/utils/receipt-refunds'

interface Props {
  modelValue: boolean
  receipt: Receipt | null
}

const props = defineProps<Props>()
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  returned: [receipt: Receipt]
}>()

const receiptsStore = useReceiptsStore()
const inventoryStore = useInventoryStore()
const holdsStore = useInspectionHoldsStore()
const { formatCurrency } = usePreferences()
const { confirm: confirmSensitive } = useSensitiveAction()
const haptics = useHaptics()
const toast = useAppToast()

const returnReason = ref('')
const confirmed = ref(false)
const isProcessing = ref(false)
/** "Needs checking" lines: held off sale for inspection instead of restocked. */
const heldItemIds = ref<string[]>([])
/** Units coming back per line position; 0 = the customer keeps it. */
const lineQtys = ref<Record<number, number>>({})
/** What the cashier typed in "Give back"; null = the full value of the returned items. */
const amountInput = ref<number | null>(null)
const refundMethod = ref('')

const paymentsV2 = usePaymentsV2()
const salesApi = useSalesApi()
const v2 = computed(
  () => !!props.receipt && paymentsV2.access.value.enabled && isV2Sale(props.receipt)
)
const moneyHeldKobo = computed(() => {
  const s = props.receipt?.paymentSummary
  return s ? s.netPaidKobo + s.awaitingKobo + s.pendingKobo : 0
})

const items = computed<ReceiptItem[]>(() => props.receipt?.items ?? [])
const lineQty = (item: ReceiptItem) => refundLineQuantity(item)

/** Same rules as the server: Payments V2 and trade-in sales come back whole. */
const wholeOnlyReason = computed(() => {
  if (!props.receipt) return ''
  if (isV2Sale(props.receipt))
    return 'Paid through Payments, so this sale can only be refunded as a whole for now.'
  if (props.receipt.isSwapIn)
    return 'This sale includes a trade-in, so it can only be refunded as a whole.'
  return ''
})
const partialAllowed = computed(() => !wholeOnlyReason.value)

function qtyFor(index: number): number {
  return lineQtys.value[index] ?? 0
}

function clampQty(value: unknown, max: number): number {
  const n = Math.floor(Number(value))
  if (!Number.isFinite(n)) return 1
  return Math.min(max, Math.max(1, n))
}

function setLine(index: number, quantity: number) {
  lineQtys.value = { ...lineQtys.value, [index]: quantity }
  amountInput.value = null
  const itemId = items.value[index]?.itemId
  if (quantity === 0 && itemId) toggleHeld(itemId, false)
}

function toggleHeld(itemId: string, on: boolean) {
  heldItemIds.value = on
    ? [...new Set([...heldItemIds.value, itemId])]
    : heldItemIds.value.filter((id) => id !== itemId)
}

const picks = computed<RefundLinePick[]>(() =>
  items.value.map((_, index) => ({ index, quantity: qtyFor(index) })).filter((p) => p.quantity > 0)
)
const whole = computed(() => items.value.length === 0 || isWholeRefund(items.value, picks.value))
const totalUnits = computed(() => items.value.reduce((n, item) => n + lineQty(item), 0))
const pickedUnits = computed(() => picks.value.reduce((n, p) => n + p.quantity, 0))
/** What's coming back is worth: the sale total for a whole refund, else the chosen lines. */
const refundValue = computed(() =>
  whole.value ? roundMoney(props.receipt?.total ?? 0) : refundLinesValue(items.value, picks.value)
)
const amount = computed(() => (amountInput.value === null ? refundValue.value : amountInput.value))
const amountError = computed(() => {
  if (v2.value) return ''
  if (!Number.isFinite(amount.value) || amount.value < 0) return 'Enter the amount to give back.'
  if (amount.value > refundValue.value + 0.005) {
    return `That’s more than these items sold for (${formatCurrency(refundValue.value)}).`
  }
  return ''
})
const amountLowered = computed(() => !v2.value && amount.value < refundValue.value - 0.005)
const alreadyRefunded = computed(() => (props.receipt ? receiptRefundedAmount(props.receipt) : 0))

const methodOptions = computed(() => {
  const r = props.receipt
  const methods = [
    r?.paymentMethod,
    ...(r?.splitPayments ?? []).map((p) => p.method),
    ...DEFAULT_PAYMENT_TENDERS,
  ]
    .map((m) => (m || '').trim())
    .filter(Boolean)
  return [...new Map(methods.map((m) => [m.toLowerCase(), m])).values()].map((m) => ({
    value: m,
    label: m,
  }))
})

const reasonRequired = computed(
  () => v2.value || heldItemIds.value.length > 0 || amountLowered.value
)
/** Same reason rule `canSubmit` uses; drives step 3's tick and the footer summary. */
const reasonValid = computed(() => returnReason.value.trim().length >= 3)
/** Units that go straight back on sale (not held for checking). */
const restockUnits = computed(() =>
  picks.value
    .filter((p) => {
      const id = items.value[p.index]?.itemId
      return !id || !heldItemIds.value.includes(id)
    })
    .reduce((n, p) => n + p.quantity, 0)
)
const confirmLabel = computed(() => {
  const rest = heldItemIds.value.length
    ? 'Held items wait for inspection; the rest go back on sale.'
    : 'The items go back on sale.'
  return whole.value
    ? `I confirm this refund. ${rest} The sale is marked as refunded.`
    : `I confirm this refund. ${rest} The customer keeps the other items.`
})

const canSubmit = computed(
  () =>
    confirmed.value &&
    !isProcessing.value &&
    picks.value.length > 0 &&
    !amountError.value &&
    (!reasonRequired.value || reasonValid.value) &&
    (!v2.value || moneyHeldKobo.value === 0)
)

const formatDate = (date: Date | string | any) => {
  if (!date) return 'N/A'
  try {
    const dateObj = date?.toDate ? date.toDate() : new Date(date)
    return dateObj.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return 'N/A'
  }
}

function resetForm() {
  returnReason.value = ''
  confirmed.value = false
  isProcessing.value = false
  heldItemIds.value = []
  amountInput.value = null
  refundMethod.value = props.receipt?.paymentMethod || DEFAULT_PAYMENT_TENDERS[0] || ''
  lineQtys.value = Object.fromEntries(items.value.map((item, i) => [i, lineQty(item)]))
}

const handleCancel = () => {
  resetForm()
  emit('update:modelValue', false)
}

/**
 * Demo mode: refund on this device only. The demo store puts the returned lines back on sale and
 * keeps held lines off it (there is no cloud inventory to update here).
 */
async function refundLocally(receipt: Receipt) {
  const held = [...heldItemIds.value]
  const bridge = await import('~/utils/demo-bridge')
  if (whole.value) {
    await bridge.applyDemoReceiptRefund(receipt.id, held)
    await receiptsStore.updateReceipt(receipt.id, {
      status: 'refunded',
      ...(held.length && { inspectionPending: true }),
      notes: returnReason.value ? `Returned: ${returnReason.value}` : 'Returned',
      refundReason: returnReason.value || undefined,
    })
  } else {
    await bridge.applyDemoPartialRefund(receipt.id, {
      picks: picks.value,
      amount: amount.value,
      method: refundMethod.value,
      reason: returnReason.value.trim(),
      heldItemIds: held,
    })
  }
  if (held.length) {
    holdsStore.addLocal(
      demoHoldsFromReceipt(
        receipt,
        held,
        returnReason.value.trim(),
        (id) => inventoryStore.getFolderById(id)?.name
      )
    )
  }
}

const handleConfirmReturn = async () => {
  if (!props.receipt || !canSubmit.value) return

  isProcessing.value = true
  if (!(await confirmSensitive('refund'))) {
    isProcessing.value = false
    return
  }

  try {
    const receipt = props.receipt
    const amountChanged = amountInput.value !== null
    if (isDemoModeActive()) {
      await refundLocally(receipt)
    } else {
      // The server works out the money and returns the stock in one step. A whole refund also
      // closes a Payments V2 sale (refused while money is held).
      await salesApi.refundSale(receipt.id, returnReason.value.trim(), heldItemIds.value, {
        ...(!whole.value && { lines: picks.value }),
        ...(amountChanged && !v2.value && { amount: amount.value }),
        ...(!v2.value && { refundMethod: refundMethod.value }),
      })
      if (heldItemIds.value.length) holdsStore.markStale()
      for (const folderId of receipt.folderIds?.length ? receipt.folderIds : [receipt.folderId]) {
        if (!folderId) continue
        invalidateFolderItemCaches(folderId)
        delete inventoryStore.items[folderId]
      }
    }

    toast.success(
      whole.value
        ? `Refunded ${formatCurrency(amount.value)}. The sale is marked as refunded.`
        : `Refunded ${formatCurrency(amount.value)} for ${pickedUnits.value} item${
            pickedUnits.value === 1 ? '' : 's'
          }. The rest of the sale stays.`
    )
    void haptics.notify('success')
    playRefundChime()
    emit('returned', receipt)
    handleCancel()
  } catch (error: unknown) {
    toast.error(getApiErrorMessage(error, 'Couldn’t process this refund. Please try again.'))
  } finally {
    isProcessing.value = false
  }
}

// Reset the form each time the dialog opens
watch(
  () => props.modelValue,
  (isOpen) => {
    if (isOpen) {
      resetForm()
      void paymentsV2.loadAccess()
    }
  }
)
</script>

<style scoped>
.s-return-line {
  align-items: flex-start;
}

.s-return-line--off {
  opacity: 0.6;
}

.s-return-line__main {
  display: flex;
  flex-direction: column;
  gap: var(--s-space-1);
  min-width: 0;
}

.s-return-line__qty {
  max-width: 220px;
}

.s-return-money {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: var(--s-space-1-5);
  margin-top: var(--s-space-1-5);
}
</style>
