<template>
  <SDialog
    :open="modelValue"
    size="md"
    :title="receipt ? `Correct a price on sale #${receipt.receiptNumber}` : 'Correct a price'"
    :dismissible="!submitting"
    @update:open="emit('update:modelValue', $event)"
  >
    <template #default>
      <form v-if="receipt" class="s-form" @submit.prevent="submit">
        <p class="s-field__hint s-price-fix__intro">
          For a price typed wrongly at the till. Enter what one unit should have cost. The sale’s
          total, what the customer owes and their spend are worked out again, and the receipt shows
          the change.
        </p>

        <SStep
          :number="1"
          title="Enter the right price"
          hint="Leave a line as it is to keep its price."
          :done="changes.length > 0 && !priceError"
        >
          <template v-if="changes.length" #aside>
            <span class="s-step__count">
              {{ changes.length }} {{ changes.length === 1 ? 'change' : 'changes' }}
            </span>
          </template>
          <ul class="s-price-fix__lines">
            <li v-for="(line, index) in receipt.items" :key="index" class="s-price-fix__line">
              <div class="s-price-fix__name">
                <span class="s-price-fix__item">{{ line.itemName || 'Product' }}</span>
                <span class="s-field__hint">
                  {{ line.quantity > 1 ? `${line.quantity} × ` : ''
                  }}{{ formatCurrency(line.price) }}
                  <template v-if="line.serialNo"> · {{ line.serialNo }}</template>
                </span>
              </div>
              <SInput
                v-model="prices[index]"
                :label="`Price for one, ${line.itemName || 'product'}`"
                class="s-price-fix__input"
                type="text"
                inputmode="decimal"
                autocomplete="off"
                :error="lineError(index)"
              />
            </li>
          </ul>
        </SStep>

        <SStep
          :number="2"
          title="Say why"
          hint="Kept with the sale’s history so everyone can see why it changed."
          :done="reasonValid"
        >
          <div v-if="changes.length" class="s-record-summary s-price-fix__summary">
            <dl class="s-record-summary--stack">
              <div class="s-record-row">
                <dt>Sale total</dt>
                <dd class="s-record-row__value">
                  <del class="s-price-fix__was">{{ formatCurrency(receipt.total) }}</del>
                  {{ formatCurrency(newTotal) }}
                </dd>
              </div>
              <div v-if="moneyNote" class="s-record-row">
                <dt>{{ moneyNote.label }}</dt>
                <dd class="s-record-row__value" :class="moneyNote.className">
                  {{ formatCurrency(moneyNote.amount) }}
                </dd>
              </div>
            </dl>
            <p v-if="needsPin" class="s-field__hint">
              A cut of more than 10% needs a manager’s PIN. You’ll be asked for it next.
            </p>
          </div>

          <STextarea
            v-model="reason"
            label="Reason for the correction"
            placeholder="e.g. Typed 450,000 instead of 540,000"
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
        <template v-if="changes.length === 0">Start by entering the right price.</template>
        <template v-else-if="priceError">Check the prices you entered.</template>
        <template v-else-if="!reasonValid">Now say why you’re correcting it.</template>
        <template v-else>
          New total <strong>{{ formatCurrency(newTotal) }}</strong> for sale #{{
            receipt.receiptNumber
          }}
        </template>
      </SStepSummary>
      <SDialogActions
        primary-label="Correct price"
        :primary-loading="submitting"
        :primary-disabled="!canSubmit"
        :cancel-disabled="submitting"
        @cancel="emit('update:modelValue', false)"
        @primary="submit"
      />
    </template>
  </SDialog>

  <ApprovalPinDialog
    v-model:open="approvalOpen"
    :reason="approvalReason"
    :error="approvalError"
    :busy="submitting"
    @approve="submitWithApproval"
  />
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import SDialog from '~/components/s/SDialog.vue'
import SDialogActions from '~/components/s/SDialogActions.vue'
import SStep from '~/components/s/SStep.vue'
import SStepSummary from '~/components/s/SStepSummary.vue'
import SInput from '~/components/s/SInput.vue'
import STextarea from '~/components/s/STextarea.vue'
import ApprovalPinDialog from '~/components/receipts/ApprovalPinDialog.vue'
import type { Receipt } from '~/stores/receipts'
import { useSalesApi, toSaleApiError, type SaleApproval } from '~/composables/useSalesApi'
import { useAppToast } from '~/composables/useAppToast'
import { usePreferences } from '~/composables/usePreferences'
import { RECEIPT_EDIT_LIMITS } from '~/utils/receipt-edit'
import { roundMoney } from '~/utils/receipt-balance'
import { discountNeedsApproval } from '~/utils/sale-pricing'

/**
 * Corrects mistyped prices on a recorded sale through the server (POST /api/sales/correct-price).
 * The server checks the permission, works out the money and asks for a manager PIN on big cuts.
 */
const props = defineProps<{
  modelValue: boolean
  receipt: Receipt | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  corrected: [receiptId: string]
}>()

const salesApi = useSalesApi()
const toast = useAppToast()
const { formatCurrency } = usePreferences()

const prices = ref<string[]>([])
const reason = ref('')
const reasonTouched = ref(false)
const submitting = ref(false)
const approvalOpen = ref(false)
const approvalReason = ref('')
const approvalError = ref<string | null>(null)

watch(
  () => props.modelValue,
  (open) => {
    if (!open || !props.receipt) return
    prices.value = (props.receipt.items ?? []).map((line) => String(line.price ?? ''))
    reason.value = ''
    reasonTouched.value = false
    approvalError.value = null
  },
  { immediate: true }
)

watch(reason, () => (reasonTouched.value = true))

function parsePrice(value: string | undefined): number | null {
  const cleaned = String(value ?? '').replace(/[,\s₦]/g, '')
  if (!cleaned) return null
  const n = Number(cleaned)
  return Number.isFinite(n) ? roundMoney(n) : null
}

function lineError(index: number): string | undefined {
  const value = parsePrice(prices.value[index])
  if (value === null) return 'Enter a price'
  if (value <= 0) return 'Enter a price above zero'
  return undefined
}

const priceError = computed(() =>
  (props.receipt?.items ?? []).some((_, index) => lineError(index) !== undefined)
)

const changes = computed(() =>
  (props.receipt?.items ?? []).flatMap((line, index) => {
    const price = parsePrice(prices.value[index])
    if (price === null || price <= 0) return []
    const from = roundMoney(Number(line.price) || 0)
    return Math.abs(price - from) < 0.005
      ? []
      : [{ index, price, from, quantity: Math.max(1, Math.floor(line.quantity || 1)) }]
  })
)

const newTotal = computed(() => {
  const r = props.receipt
  if (!r) return 0
  const diff = changes.value.reduce((sum, c) => sum + (c.price - c.from) * c.quantity, 0)
  return roundMoney((Number(r.total) || 0) + diff)
})

const paidSoFar = computed(() => {
  const r = props.receipt
  if (!r) return 0
  return roundMoney(typeof r.amountPaid === 'number' ? r.amountPaid : Number(r.total) || 0)
})

/** What the change means for money: the new balance on an order, or what to collect / give back. */
const moneyNote = computed(() => {
  const r = props.receipt
  if (!r || !changes.value.length) return null
  if (r.status === 'balance_due') {
    return {
      label: 'New balance',
      amount: roundMoney(Math.max(0, newTotal.value - paidSoFar.value)),
      className: 's-record-totals__value--warning',
    }
  }
  const due = roundMoney(newTotal.value - paidSoFar.value)
  if (!due) return null
  return due > 0
    ? {
        label: 'To collect from the customer',
        amount: due,
        className: 's-record-totals__value--warning',
      }
    : {
        label: 'To give back to the customer',
        amount: -due,
        className: 's-record-totals__value--warning',
      }
})

const needsPin = computed(() =>
  changes.value.some(
    (c) => c.price < c.from && discountNeedsApproval(c.from, roundMoney(c.from - c.price))
  )
)

const reasonValid = computed(() => reason.value.trim().length >= 3)
const reasonError = computed(() =>
  reasonTouched.value && reason.value.trim().length > 0 && !reasonValid.value
    ? 'Add a few words about why'
    : undefined
)

const canSubmit = computed(
  () => !submitting.value && changes.value.length > 0 && !priceError.value && reasonValid.value
)

async function send(approval?: SaleApproval) {
  if (!props.receipt) return
  submitting.value = true
  const receiptId = props.receipt.id
  try {
    const result = await salesApi.correctPrice(
      receiptId,
      changes.value.map((c) => ({ index: c.index, price: c.price })),
      reason.value.trim(),
      approval
    )
    approvalOpen.value = false
    const due = result.correctionDue
    toast.success(
      due > 0
        ? `Price corrected. Collect ${formatCurrency(due)} from the customer.`
        : due < 0
        ? `Price corrected. Give ${formatCurrency(-due)} back to the customer.`
        : 'Price corrected. The change is recorded in the sale’s history.'
    )
    emit('corrected', receiptId)
    emit('update:modelValue', false)
  } catch (err) {
    const error = toSaleApiError(err, 'Could not correct the price')
    if (error.code === 'APPROVAL_REQUIRED') {
      approvalReason.value = error.message
      approvalError.value = null
      approvalOpen.value = true
    } else if (approvalOpen.value) {
      approvalError.value = error.message
    } else {
      toast.error(error.message)
    }
  } finally {
    submitting.value = false
  }
}

function submit() {
  if (canSubmit.value) void send()
}

function submitWithApproval(approval: SaleApproval) {
  approvalError.value = null
  void send(approval)
}
</script>

<style scoped>
.s-price-fix__intro {
  margin: 0;
}

.s-price-fix__lines {
  display: flex;
  flex-direction: column;
  gap: var(--s-space-1-5);
  margin: 0;
  padding: 0;
  list-style: none;
}

.s-price-fix__line {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(8rem, 11rem);
  align-items: end;
  gap: var(--s-space-1-5);
}

@media (max-width: 520px) {
  .s-price-fix__line {
    grid-template-columns: 1fr;
  }
}

.s-price-fix__name {
  display: flex;
  flex-direction: column;
  gap: var(--s-space-half);
  min-width: 0;
  padding-bottom: var(--s-space-1);
}

.s-price-fix__item {
  font: var(--s-text-small);
  font-weight: 500;
  color: var(--s-text);
  overflow-wrap: anywhere;
}

.s-price-fix__input :deep(.s-field__label) {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}

.s-price-fix__summary {
  display: flex;
  flex-direction: column;
  gap: var(--s-space-1);
}

.s-price-fix__summary dl {
  margin: 0;
}

.s-price-fix__was {
  margin-right: var(--s-space-1);
  color: var(--s-text-muted);
  font-weight: 400;
}
</style>
