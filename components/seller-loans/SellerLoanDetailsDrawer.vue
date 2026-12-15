<template>
  <SDialog
    placement="right"
    :open="modelValue"
    :title="loan ? `Loan to ${loan.partyName || 'borrower'}` : 'Stock loan'"
    size="md"
    @update:open="(value: boolean) => emit('update:modelValue', value)"
  >
    <template #default>
      <div v-if="loan" class="s-form">
        <div class="s-record-meta">
          <span class="s-loan-drawer__badges">
            <SBadge :tone="STOCK_LOAN_STATUS_TONES[loan.status]" size="md">{{
              formatSellerLoanStatusLabel(loan.status)
            }}</SBadge>
            <SBadge v-if="loan.soldUndoneAt" tone="warning" size="md">Sold undone</SBadge>
          </span>
          <span class="s-record-meta__date">{{ unitLabel }}</span>
        </div>

        <p v-if="loan.soldUndoneAt" class="s-form-meta s-loan-drawer__undone" role="note">
          Marked sold by mistake, then undone<template v-if="undoneBy"> by {{ undoneBy }}</template>
          · {{ formatSaleWhen(loan.soldUndoneAt).label }}.
          <template v-if="loan.soldUndoneReason"> Reason: {{ loan.soldUndoneReason }}</template>
        </p>

        <section class="s-form-section">
          <h3 class="s-form-section__title">Borrower</h3>
          <div class="s-record-party s-record-party--avatar">
            <SCustomerAvatar :name="loan.partyName || 'Borrower'" size="sm" />
            <div class="s-record-party__text">
              <p class="s-record-party__name">{{ loan.partyName || 'Borrower' }}</p>
              <p v-if="loan.partyPhone" class="s-record-party__meta">{{ loan.partyPhone }}</p>
            </div>
          </div>
          <p v-if="loan.partyNotes" class="s-loan__note">Notes: {{ loan.partyNotes }}</p>
        </section>

        <section class="s-form-section">
          <h3 class="s-form-section__title">
            Items <span class="s-form-section__count">{{ loan.lines.length }}</span>
          </h3>
          <StockItemDetailsList
            :items="itemRows"
            :label="`Units lent to ${loan.partyName}`"
            show-empty
          />
        </section>

        <section class="s-form-section">
          <h3 class="s-form-section__title">History</h3>
          <dl class="s-record-summary s-record-summary--stack">
            <div v-for="row in historyRows" :key="row.key" class="s-record-row">
              <dt>{{ row.label }}</dt>
              <dd class="s-record-row__value" :title="row.title || undefined">{{ row.value }}</dd>
            </div>
          </dl>
          <p v-if="loan.soldReceiptNumber && saleHref" class="s-loan__note">
            Recorded as sale
            <NuxtLink :to="saleHref" class="s-lead__link">#{{ loan.soldReceiptNumber }}</NuxtLink>
            on the Sales page.
          </p>
          <p v-if="loan.rejectionReason" class="s-loan__note">
            Rejected: {{ loan.rejectionReason }}
          </p>
        </section>
      </div>
    </template>

    <template v-if="loan && hasFooterActions" #footer>
      <SButton v-if="actions.includes('cancel')" variant="danger" @click="emit('cancel', loan)">
        Cancel request
      </SButton>
      <SButton v-if="actions.includes('reject')" variant="danger" @click="emit('reject', loan)">
        Reject
      </SButton>
      <SButton v-if="canUndoSold" @click="emit('undo-sold', loan)">
        <template #leading><Undo2 :size="16" :stroke-width="2" aria-hidden="true" /></template>
        Undo sold
      </SButton>
      <SButton v-if="actions.includes('return')" @click="emit('return', loan)">
        Return to stock
      </SButton>
      <SButton
        v-if="actions.includes('mark_sold')"
        variant="primary"
        @click="emit('mark-sold', loan)"
      >
        Mark sold
      </SButton>
      <SButton v-if="actions.includes('approve')" variant="primary" @click="emit('approve', loan)">
        Approve loan
      </SButton>
    </template>
  </SDialog>
</template>

<script setup lang="ts">
import SCustomerAvatar from '~/components/s/SCustomerAvatar.vue'
import { computed } from 'vue'
import { Undo2 } from '~/icons'
import SBadge from '~/components/s/SBadge.vue'
import SButton from '~/components/s/SButton.vue'
import SDialog from '~/components/s/SDialog.vue'
import StockItemDetailsList from '~/components/inventory/StockItemDetailsList.vue'
import type { SellerLoanOut } from '~/stores/sellerLoanOuts'
import type { StockItemRow } from '~/utils/stock-item-details'
import { STOCK_LOAN_STATUS_TONES, type StockLoanAction } from '~/types/stock-loans'
import { formatSellerLoanStatusLabel } from '~/utils/status-labels'
import { formatSaleWhen } from '~/utils/sale-display'
import { decidedByName } from '~/utils/decided-by'

const props = defineProps<{
  modelValue: boolean
  loan: SellerLoanOut | null
  itemRows: StockItemRow[]
  /** Actions this viewer may take now (from the stock loan policy). */
  actions: StockLoanAction[]
  /** The owner or staff with "Withdraw sales marked sold by mistake"; the server checks again. */
  canUndoSold: boolean
  viewerUid?: string
  /** Link to the sale "mark sold" recorded, when there is one. */
  saleHref?: string
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  approve: [loan: SellerLoanOut]
  reject: [loan: SellerLoanOut]
  cancel: [loan: SellerLoanOut]
  return: [loan: SellerLoanOut]
  'mark-sold': [loan: SellerLoanOut]
  'undo-sold': [loan: SellerLoanOut]
}>()

const unitLabel = computed(() => {
  const n = props.loan?.lines.length ?? 0
  return `${n} unit${n === 1 ? '' : 's'}`
})

const undoneBy = computed(() =>
  props.loan
    ? decidedByName(props.loan.soldUndoneByName, props.loan.soldUndoneBy, props.viewerUid)
    : null
)

const hasFooterActions = computed(() => props.actions.length > 0 || props.canUndoSold)

interface HistoryRow {
  key: string
  label: string
  value: string
  title?: string
}

function whenRow(
  key: string,
  label: string,
  date: Date | undefined,
  who?: string | null
): HistoryRow | null {
  if (!date) return null
  const when = formatSaleWhen(date)
  return {
    key,
    label,
    value: who ? `${when.label} · ${who}` : when.label,
    title: when.title,
  } satisfies HistoryRow
}

/** Oldest first: lent, approved, sold undone, then how it closed. */
const historyRows = computed<HistoryRow[]>(() => {
  const loan = props.loan
  if (!loan) return []
  const viewer = props.viewerUid
  const rows = [
    whenRow('lent', 'Lent', loan.createdAt),
    whenRow(
      'approved',
      loan.autoApproved ? 'Approved (automatically)' : 'Approved',
      loan.approvedAt,
      decidedByName(loan.approvedByName, loan.approvedBy, viewer)
    ),
    whenRow('undone', 'Sold undone', loan.soldUndoneAt, undoneBy.value),
    loan.status === 'sold' ? whenRow('sold', 'Sold by borrower', loan.soldAt) : null,
    loan.status === 'returned' ? whenRow('returned', 'Returned', loan.returnedAt) : null,
    loan.status === 'rejected'
      ? whenRow(
          'rejected',
          'Rejected',
          loan.rejectedAt,
          decidedByName(loan.rejectedByName, loan.rejectedBy, viewer)
        )
      : null,
  ]
  return rows.filter((row): row is HistoryRow => row !== null)
})
</script>

<style scoped>
.s-loan-drawer__badges {
  display: inline-flex;
  flex-wrap: wrap;
  gap: var(--s-space-half);
}

.s-loan-drawer__undone {
  margin: 0;
  padding: var(--s-space-1) var(--s-space-1-5);
  border-radius: var(--s-radius-sm);
  background: var(--s-warning-soft, var(--s-surface-hover));
  color: var(--s-text-2);
}
</style>
