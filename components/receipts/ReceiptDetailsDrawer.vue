<template>
  <SDialog
    placement="right"
    :open="modelValue"
    :title="receipt ? `Sale #${receipt.receiptNumber}` : 'Sale details'"
    size="md"
    @update:open="(value: boolean) => emit('update:modelValue', value)"
  >
    <template #default>
      <div v-if="receipt" class="s-form">
        <div class="s-record-meta">
          <span class="s-receipt-drawer__badges">
            <SBadge :tone="statusTone" size="md">{{ statusLabel }}</SBadge>
            <SBadge v-if="receipt.edited" tone="warning" size="md">Edited</SBadge>
            <SBadge v-if="receipt.priceCorrected" tone="neutral" size="md">Price corrected</SBadge>
          </span>
          <span class="s-record-meta__date">{{ formatDate(receipt.date) }}</span>
        </div>
        <p v-if="receipt.edited" class="s-form-meta s-receipt-drawer__edited">
          Last edited
          <template v-if="receipt.lastEditedByName"> by {{ receipt.lastEditedByName }}</template>
          <template v-if="receipt.lastEditedAt"> · {{ formatDate(receipt.lastEditedAt) }}</template>
        </p>
        <p v-if="receipt.withdrawn" class="s-form-meta" role="note">
          Withdrawn<template v-if="receipt.withdrawnByName">
            by {{ receipt.withdrawnByName }}</template
          ><template v-if="receipt.withdrawnAt"> · {{ formatDate(receipt.withdrawnAt) }}</template
          >.
          {{
            isStockLoanSale
              ? 'The items went back out on loan and this sale is left out of reports.'
              : 'The items went back into stock and this sale is left out of reports.'
          }}
          <template v-if="receipt.withdrawReason"> Reason: {{ receipt.withdrawReason }}</template>
        </p>
        <p v-else-if="isStockLoanSale" class="s-form-meta" role="note">
          Sold by {{ receipt.customerName || 'the borrower' }} through a stock loan. To reverse it,
          use Undo sold on the loan in Stock lent out.
        </p>

        <section class="s-form-section">
          <h3 class="s-form-section__title">Customer</h3>
          <div class="s-record-party s-record-party--avatar">
            <SCustomerAvatar
              :name="receipt.customerName"
              :walk-in="!receipt.customerName"
              size="sm"
            />
            <div class="s-record-party__text">
              <p class="s-record-party__name">{{ receipt.customerName || 'Walk-in customer' }}</p>
              <p v-if="receipt.customerPhone || receipt.customerEmail" class="s-record-party__meta">
                {{ [receipt.customerPhone, receipt.customerEmail].filter(Boolean).join(' · ') }}
              </p>
            </div>
          </div>
        </section>

        <section class="s-form-section">
          <h3 class="s-form-section__title">
            Items <span class="s-form-section__count">{{ itemCount }}</span>
          </h3>
          <ReceiptTableLineItems
            :items="receipt.items"
            :items-count-fallback="receipt.itemsCount"
          />
        </section>

        <section v-if="receipt.withdrawnItems?.length" class="s-form-section">
          <h3 class="s-form-section__title">
            Back in stock
            <span class="s-form-section__count">{{ withdrawnCount }}</span>
          </h3>
          <p class="s-field__hint s-receipt-drawer__withdrawn-hint">
            Taken off this sale because they were marked sold by mistake.
          </p>
          <ReceiptTableLineItems :items="receipt.withdrawnItems" />
        </section>

        <section
          v-if="receipt.refundedItems?.length || receipt.refunds?.length"
          class="s-form-section"
        >
          <h3 class="s-form-section__title">
            Refunded
            <span class="s-form-section__count">{{ formatCurrency(refundedTotal) }}</span>
          </h3>
          <ReceiptTableLineItems
            v-if="receipt.refundedItems?.length"
            :items="receipt.refundedItems"
            hide-profit
          />
          <ul class="s-record-rows s-receipt-drawer__refunds">
            <li
              v-for="(refund, idx) in receipt.refunds ?? []"
              :key="idx"
              class="s-receipt-drawer__refund"
            >
              <span class="s-record-row">
                <span>
                  {{ refund.whole ? 'Rest of the sale' : refundItemsLine(refund.items) }}
                </span>
                <span class="s-record-row__value">{{ formatCurrency(refund.amount) }}</span>
              </span>
              <span class="s-form-meta">
                {{ refund.method || 'Not recorded' }} · {{ formatDate(refund.at)
                }}<template v-if="refund.byName"> · by {{ refund.byName }}</template>
                <template v-if="refund.amount < refund.linesValue - 0.005">
                  · shop kept {{ formatCurrency(refund.linesValue - refund.amount) }}</template
                >
              </span>
              <span v-if="refund.reason" class="s-form-meta">Reason: {{ refund.reason }}</span>
            </li>
          </ul>
        </section>

        <template v-if="v2Sale">
          <PaymentTimeline :receipt="receipt" @record-payment="emit('record-payment', receipt!)" />
          <PaymentLinksPanel v-if="!paymentLinksOff" :receipt="receipt" />
        </template>

        <!-- Balance-due: paid/balance summary + payment history -->
        <div v-else-if="isOutstanding" class="s-record-summary s-record-summary--warning">
          <dl class="s-record-totals">
            <div>
              <dt class="s-record-totals__label">Total</dt>
              <dd class="s-record-totals__value">
                {{ formatCurrency(receiptSaleTotal(receipt)) }}
              </dd>
            </div>
            <div>
              <dt class="s-record-totals__label">Paid</dt>
              <dd class="s-record-totals__value s-record-totals__value--success">
                {{ formatCurrency(amountPaid) }}
              </dd>
            </div>
            <div>
              <dt class="s-record-totals__label">Balance</dt>
              <dd class="s-record-totals__value s-record-totals__value--warning">
                {{ formatCurrency(balanceDue) }}
              </dd>
            </div>
          </dl>
          <div v-if="receipt.payments?.length" class="s-record-history">
            <h4 class="s-record-history__title">Payment history</h4>
            <ul class="s-record-rows">
              <li v-for="(p, idx) in receipt.payments" :key="idx" class="s-record-row">
                <span>{{ p.method }} · {{ formatDate(p.paidAt) }}</span>
                <span class="s-record-row__value">{{ formatCurrency(p.amount) }}</span>
              </li>
            </ul>
          </div>
        </div>

        <!-- Completed/other: simple total + payment method -->
        <dl v-if="!isOutstanding || v2Sale" class="s-record-summary s-record-summary--stack">
          <div class="s-record-row">
            <dt>Payment</dt>
            <dd class="s-record-row__value">{{ receipt.paymentMethod }}</dd>
          </div>
          <template v-if="showCommission">
            <div class="s-record-row">
              <dt>Items</dt>
              <dd class="s-record-row__value">
                {{ formatCurrency(receiptSaleTotal(receipt)) }}
              </dd>
            </div>
            <div class="s-record-row">
              <dt>
                Commission<template v-if="receipt.commissionOwedToName">
                  · {{ receipt.commissionOwedToName }}</template
                >
              </dt>
              <dd class="s-record-row__value">
                {{ formatCurrency(receipt.commissionAmount ?? 0) }}
                <span class="s-form-meta"> · {{ commissionStatusLabel }}</span>
              </dd>
            </div>
          </template>
          <div v-if="receipt.notes" class="s-record-row">
            <dt>Note</dt>
            <dd class="s-record-row__value">{{ receipt.notes }}</dd>
          </div>
          <div class="s-record-row s-record-row--total">
            <dt>Total</dt>
            <dd class="s-record-row__value">
              {{ formatCurrency(receiptSaleTotal(receipt)) }}
            </dd>
          </div>
        </dl>

        <SettleCorrectionCard v-if="receipt.correctionDue && !v2Sale" :receipt="receipt" />

        <p v-if="isOutstanding && !v2Sale && receipt.notes" class="s-form-meta">
          <strong>Note:</strong> {{ receipt.notes }}
        </p>

        <ReceiptEditHistory :receipt="receipt" />
      </div>
    </template>

    <template #footer>
      <div class="s-dialog__foot-start">
        <SButton @click="emit('preview', receipt!)">
          <template #leading>
            <EyeIcon :size="16" :stroke-width="2" aria-hidden="true" />
          </template>
          Preview receipt
        </SButton>
        <SButton @click="emit('print', receipt!)">
          <template #leading>
            <PrinterIcon :size="16" :stroke-width="2" aria-hidden="true" />
          </template>
          Print / PDF
        </SButton>
      </div>
      <SButton v-if="canEditSaleDetails" @click="emit('edit', receipt!)">
        <template #leading>
          <PencilSquareIcon :size="16" :stroke-width="2" aria-hidden="true" />
        </template>
        Edit
      </SButton>
      <SButton v-if="showCorrectPrice" @click="emit('correct-price', receipt!)">
        Correct price
      </SButton>
      <SButton v-if="showWithdraw" @click="emit('withdraw', receipt!)">Withdraw</SButton>
      <SButton v-if="isOutstanding && canClose" variant="danger" @click="emit('cancel', receipt!)">
        Cancel order
      </SButton>
      <SButton v-if="receipt?.status === 'completed' && canClose" @click="emit('refund', receipt!)">
        Refund
      </SButton>
      <SButton
        v-if="isOutstanding && !v2Sale"
        variant="primary"
        @click="emit('record-payment', receipt!)"
      >
        Record payment
      </SButton>
    </template>
  </SDialog>
</template>

<script setup lang="ts">
import SCustomerAvatar from '~/components/s/SCustomerAvatar.vue'
import SDialog from '~/components/s/SDialog.vue'
import { computed } from 'vue'
import SBadge from '~/components/s/SBadge.vue'
import SButton from '~/components/s/SButton.vue'
import ReceiptTableLineItems from '~/components/receipts/ReceiptTableLineItems.vue'
import { EyeIcon, PencilSquareIcon, PrinterIcon } from '~/utils/app-icons'
import ReceiptEditHistory from '~/components/receipts/ReceiptEditHistory.vue'
import SettleCorrectionCard from '~/components/receipts/SettleCorrectionCard.vue'
import { saleAllowsPriceCorrection, saleAllowsWithdrawal } from '~/utils/sale-corrections'
import { isDemoModeActive } from '~/utils/demo-mode'
import type { Receipt } from '~/stores/receipts'
import { receiptAmountPaid, receiptBalanceDue, receiptSaleTotal } from '~/utils/receipt-balance'
import { getReceiptDisplayStatus } from '~/utils/receipt-status'
import { receiptRefundedAmount, type ReceiptRefundEntry } from '~/utils/receipt-refunds'
import { usePermissions } from '~/composables/usePermissions'
import { usePreferences } from '~/composables/usePreferences'
import PaymentTimeline from '~/components/payments/PaymentTimeline.vue'
import PaymentLinksPanel from '~/components/payments/PaymentLinksPanel.vue'
import { isPaymentLinksComingSoon } from '~/utils/payment-links-launch'
import { isV2Sale } from '~/utils/payments-v2-tenders'

const paymentLinksOff = isPaymentLinksComingSoon()

const props = defineProps<{
  modelValue: boolean
  receipt: Receipt | null
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  preview: [receipt: Receipt]
  print: [receipt: Receipt]
  'record-payment': [receipt: Receipt]
  cancel: [receipt: Receipt]
  refund: [receipt: Receipt]
  edit: [receipt: Receipt]
  'correct-price': [receipt: Receipt]
  withdraw: [receipt: Receipt]
}>()

const { canEditReceipts, canEditSaleDetails, canViewProfitAndCost, can, isStaff } = usePermissions()

/** Server-only actions; demo mode has no server to send them to. */
const showCorrectPrice = computed(
  () =>
    !!props.receipt &&
    !isDemoModeActive() &&
    can('receipts', 'correctPrice') &&
    saleAllowsPriceCorrection(props.receipt)
)
const showWithdraw = computed(
  () =>
    !!props.receipt &&
    !isDemoModeActive() &&
    can('receipts', 'withdraw') &&
    saleAllowsWithdrawal(props.receipt, !isStaff.value)
)
const withdrawnCount = computed(() =>
  (props.receipt?.withdrawnItems ?? []).reduce((sum, item) => sum + (item.quantity || 0), 0)
)

const showCommission = computed(
  () => canViewProfitAndCost.value && (props.receipt?.commissionAmount ?? 0) > 0
)
const commissionStatusLabel = computed(() => {
  if (props.receipt?.commissionStatus === 'paid') return 'Paid'
  if (props.receipt?.commissionStatus === 'cancelled') return 'Cancelled'
  return 'Owed'
})
const { formatCurrency } = usePreferences()

const isStockLoanSale = computed(() => props.receipt?.source === 'stock_loan')
const refundedTotal = computed(() => (props.receipt ? receiptRefundedAmount(props.receipt) : 0))

/** "Charger × 2, Case" for one refund. */
function refundItemsLine(items: ReceiptRefundEntry['items']): string {
  return items.map((i) => (i.quantity > 1 ? `${i.name} × ${i.quantity}` : i.name)).join(', ')
}
const { access: paymentsAccess } = usePaymentsV2()

const v2Sale = computed(
  () => !!props.receipt && paymentsAccess.value.enabled && isV2Sale(props.receipt)
)
/** V2 sales close through the server, which allows the owner or payments.refund holders. */
const canClose = computed(() =>
  v2Sale.value ? paymentsAccess.value.canRefund : canEditReceipts.value
)

const isOutstanding = computed(() => props.receipt?.status === 'balance_due')
const amountPaid = computed(() => (props.receipt ? receiptAmountPaid(props.receipt) : 0))
const balanceDue = computed(() => (props.receipt ? receiptBalanceDue(props.receipt) : 0))

const statusLabel = computed(() =>
  props.receipt ? getReceiptDisplayStatus(props.receipt).label : ''
)
const itemCount = computed(() =>
  props.receipt
    ? (props.receipt.items ?? []).reduce((sum, item) => sum + (item.quantity || 0), 0) ||
      props.receipt.itemsCount ||
      0
    : 0
)

const statusTone = computed(() =>
  props.receipt ? getReceiptDisplayStatus(props.receipt).tone : 'neutral'
)

function formatDate(d: Date | { toDate?: () => Date } | string | undefined) {
  if (!d) return ''
  const date =
    d && typeof d === 'object' && 'toDate' in d && typeof d.toDate === 'function'
      ? d.toDate()
      : d instanceof Date
      ? d
      : new Date(d as string)
  return date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}
</script>

<style scoped>
.s-receipt-drawer__badges {
  display: inline-flex;
  flex-wrap: wrap;
  gap: var(--s-space-1);
}

.s-receipt-drawer__withdrawn-hint {
  margin: 0 0 var(--s-space-1);
}

.s-receipt-drawer__refunds {
  margin-top: var(--s-space-1);
}

.s-receipt-drawer__refund {
  display: flex;
  flex-direction: column;
  gap: var(--s-space-half);
}

.s-receipt-drawer__edited {
  margin: calc(var(--s-space-1) * -1) 0 0;
}
</style>
