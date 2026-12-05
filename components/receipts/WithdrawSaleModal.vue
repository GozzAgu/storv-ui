<template>
  <SDialog
    :open="modelValue"
    size="md"
    :title="receipt ? `Withdraw sale #${receipt.receiptNumber}` : 'Withdraw sale'"
    :dismissible="!submitting"
    @update:open="emit('update:modelValue', $event)"
  >
    <template #default>
      <form v-if="receipt" class="s-form" @submit.prevent="submit">
        <p class="s-field__hint s-withdraw__intro">
          For a sale recorded by mistake, when the items never left the shop. They go back into
          stock where they came from, and the sale is left out of your reports. For a customer
          returning something, use Refund instead.
        </p>

        <SStep
          :number="1"
          title="Choose what goes back into stock"
          :hint="
            lineCount > 1
              ? 'Untick anything that really was sold.'
              : 'This item goes back into stock.'
          "
          :done="picked.length > 0"
        >
          <template v-if="lineCount > 1" #aside>
            <span class="s-step__count">{{ picked.length }} of {{ lineCount }}</span>
          </template>
          <ul class="s-withdraw__lines">
            <li v-for="(line, index) in receipt.items" :key="index">
              <SCheckbox
                v-model="checked[index]"
                :label="lineLabel(line)"
                :description="lineDescription(line)"
                :disabled="lineCount === 1"
              />
            </li>
          </ul>
        </SStep>

        <SStep
          :number="2"
          title="Did the customer pay?"
          hint="So Storvv knows whether there’s money to give back."
          :done="paid !== ''"
        >
          <SSelect
            v-model="paid"
            label="Money taken"
            placeholder="Choose one"
            :options="paidOptions"
            required
          />
          <div v-if="paid !== '' && picked.length" class="s-record-summary s-withdraw__summary">
            <dl class="s-record-summary--stack">
              <div class="s-record-row">
                <dt>Sale total</dt>
                <dd class="s-record-row__value">
                  <template v-if="whole">Withdrawn</template>
                  <template v-else>
                    <del class="s-withdraw__was">{{ formatCurrency(receipt.total) }}</del>
                    {{ formatCurrency(newTotal) }}
                  </template>
                </dd>
              </div>
              <div v-if="refundDue > 0" class="s-record-row">
                <dt>To give back to the customer</dt>
                <dd class="s-record-row__value s-record-totals__value--warning">
                  {{ formatCurrency(refundDue) }}
                </dd>
              </div>
            </dl>
          </div>
        </SStep>

        <SStep
          :number="3"
          title="Say why"
          hint="Kept with the sale’s history so everyone can see why it changed."
          :done="reasonValid"
        >
          <STextarea
            v-model="reason"
            label="Reason"
            placeholder="e.g. Marked sold on the wrong phone, customer bought the 128GB"
            :rows="2"
            :maxlength="RECEIPT_EDIT_LIMITS.reason"
            :error="reasonError"
            required
          />
        </SStep>
      </form>
    </template>

    <template #footer>
      <SStepSummary v-if="receipt">
        <template v-if="!picked.length">Choose what goes back into stock.</template>
        <template v-else-if="paid === ''">Say whether the customer paid.</template>
        <template v-else-if="!reasonValid">Now say why.</template>
        <template v-else>
          <strong>{{ units }}</strong> {{ units === 1 ? 'unit goes' : 'units go' }} back into stock
        </template>
      </SStepSummary>
      <SDialogActions
        :primary-label="whole ? 'Withdraw sale' : 'Withdraw items'"
        primary-variant="danger"
        :primary-loading="submitting"
        :primary-disabled="!canSubmit"
        :cancel-disabled="submitting"
        @cancel="emit('update:modelValue', false)"
        @primary="submit"
      />
    </template>
  </SDialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import SCheckbox from '~/components/s/SCheckbox.vue'
import SDialog from '~/components/s/SDialog.vue'
import SDialogActions from '~/components/s/SDialogActions.vue'
import SSelect from '~/components/s/SSelect.vue'
import SStep from '~/components/s/SStep.vue'
import SStepSummary from '~/components/s/SStepSummary.vue'
import STextarea from '~/components/s/STextarea.vue'
import type { Receipt, ReceiptItem } from '~/stores/receipts'
import { useSalesApi, toSaleApiError } from '~/composables/useSalesApi'
import { useAppToast } from '~/composables/useAppToast'
import { usePreferences } from '~/composables/usePreferences'
import { useInventoryStore } from '~/stores/inventory'
import { invalidateFolderItemCaches } from '~/utils/inventory-items-firestore'
import { RECEIPT_EDIT_LIMITS } from '~/utils/receipt-edit'
import { roundMoney } from '~/utils/receipt-balance'

/**
 * Withdraws a sale marked sold by mistake (POST /api/sales/withdraw). The server puts each item
 * back where it came from and keeps the sale on record, out of reports.
 */
const props = defineProps<{
  modelValue: boolean
  receipt: Receipt | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  withdrawn: [receiptId: string]
}>()

const salesApi = useSalesApi()
const toast = useAppToast()
const inventoryStore = useInventoryStore()
const { formatCurrency } = usePreferences()

const checked = ref<boolean[]>([])
const paid = ref<'' | 'yes' | 'no'>('')
const reason = ref('')
const reasonTouched = ref(false)
const submitting = ref(false)

const paidOptions = [
  { value: 'yes', label: 'Yes, the customer paid' },
  { value: 'no', label: 'No money was taken' },
]

watch(
  () => props.modelValue,
  (open) => {
    if (!open || !props.receipt) return
    checked.value = (props.receipt.items ?? []).map(() => true)
    paid.value = ''
    reason.value = ''
    reasonTouched.value = false
  },
  { immediate: true }
)

watch(reason, () => (reasonTouched.value = true))

const lineCount = computed(() => props.receipt?.items?.length ?? 0)
const picked = computed(() =>
  checked.value.flatMap((on, index) => (on && index < lineCount.value ? [index] : []))
)
const whole = computed(() => picked.value.length === lineCount.value)
const units = computed(() =>
  picked.value.reduce(
    (n, i) => n + Math.max(1, Math.floor(props.receipt?.items?.[i]?.quantity || 1)),
    0
  )
)

const newTotal = computed(() => {
  const r = props.receipt
  if (!r) return 0
  if (whole.value) return 0
  const removed = picked.value.reduce((sum, i) => {
    const line = r.items[i]
    return sum + (Number(line?.price) || 0) * Math.max(1, Math.floor(line?.quantity || 1))
  }, 0)
  return roundMoney(Math.max(0, (Number(r.total) || 0) - removed))
})

/** Only when the customer paid: what they paid over the new total. Same sum as the server. */
const refundDue = computed(() => {
  const r = props.receipt
  if (!r || paid.value !== 'yes') return 0
  const paidSoFar = roundMoney(
    typeof r.amountPaid === 'number' ? r.amountPaid : Number(r.total) || 0
  )
  return roundMoney(Math.max(0, paidSoFar - newTotal.value))
})

function lineLabel(line: ReceiptItem): string {
  const name = line.itemName || 'Product'
  return line.quantity > 1 ? `${name} × ${line.quantity}` : name
}

function lineDescription(line: ReceiptItem): string {
  return [line.serialNo, formatCurrency((Number(line.price) || 0) * (line.quantity || 1))]
    .filter(Boolean)
    .join(' · ')
}

const reasonValid = computed(() => reason.value.trim().length >= 3)
const reasonError = computed(() =>
  reasonTouched.value && reason.value.trim().length > 0 && !reasonValid.value
    ? 'Add a few words about why'
    : undefined
)

const canSubmit = computed(
  () => !submitting.value && picked.value.length > 0 && paid.value !== '' && reasonValid.value
)

async function submit() {
  const r = props.receipt
  if (!r || !canSubmit.value) return
  submitting.value = true
  try {
    const result = await salesApi.withdrawSale(
      r.id,
      reason.value.trim(),
      paid.value === 'yes',
      whole.value ? [] : picked.value
    )
    // Stock changed on the server: drop cached lists so Inventory shows the items back
    const folderIds = new Set(
      [...(r.folderIds ?? []), r.folderId, ...r.items.map((l) => l.folderId)].filter(
        (id): id is string => !!id
      )
    )
    for (const folderId of folderIds) {
      invalidateFolderItemCaches(folderId)
      delete inventoryStore.items[folderId]
    }
    const back = `${result.returned} ${
      result.returned === 1 ? 'unit is' : 'units are'
    } back in stock.`
    toast.success(
      result.refundDue > 0
        ? `${back} Give ${formatCurrency(result.refundDue)} back to the customer.`
        : back
    )
    emit('withdrawn', r.id)
    emit('update:modelValue', false)
  } catch (err) {
    toast.error(toSaleApiError(err, 'Could not withdraw the sale').message)
  } finally {
    submitting.value = false
  }
}
</script>

<style scoped>
.s-withdraw__intro {
  margin: 0;
}

.s-withdraw__lines {
  display: flex;
  flex-direction: column;
  gap: var(--s-space-1);
  margin: 0;
  padding: 0;
  list-style: none;
}

.s-withdraw__summary {
  margin-top: var(--s-space-1-5);
}

.s-withdraw__summary dl {
  margin: 0;
}

.s-withdraw__was {
  margin-right: var(--s-space-1);
  color: var(--s-text-muted);
  font-weight: 400;
}
</style>
