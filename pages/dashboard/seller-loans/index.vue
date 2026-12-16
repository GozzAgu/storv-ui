<template>
  <div class="ds-root s-c s-page">
    <template v-if="!isFormPage">
      <SPageHeader title="Stock lent out">
        <template #description>
          Serial-numbered stock you've lent to resellers. Mark each loan sold or returned when
          they're done.
        </template>
        <template v-if="canStartLoan" #actions>
          <SButton variant="primary" @click="showLendDialog = true">
            <template #leading><Plus :size="16" :stroke-width="2" aria-hidden="true" /></template>
            Lend stock
          </SButton>
        </template>
      </SPageHeader>

      <SCard v-if="!canAccessByRole">
        <SEmptyState
          title="You don't have access to stock loans"
          description="Ask the account owner to give you access to stock loans."
        >
          <template #icon><Lock :size="24" :stroke-width="1.75" /></template>
        </SEmptyState>
      </SCard>

      <PlanGate
        v-else-if="!canAccessSellerLoansPlan"
        feature="seller_loans"
        description="Lend serial-numbered stock to resellers and track it until it's sold or returned."
      />

      <SCard v-else-if="!listPending && !storesStore.currentStoreId && !sellerLoansStore.loading">
        <SEmptyState
          title="Choose a branch"
          description="Stock loans are kept per branch. Pick one from the branch switcher to see its loans."
        >
          <template #icon><Store :size="24" :stroke-width="1.75" /></template>
        </SEmptyState>
      </SCard>

      <SCard v-else-if="listPending" flush aria-busy="true">
        <ul class="s-list" aria-label="Loading stock loans">
          <li v-for="i in 6" :key="i" class="s-list__item" aria-hidden="true">
            <div class="s-list__main">
              <SSkeleton width="40%" height="14px" />
              <SSkeleton width="25%" height="12px" />
            </div>
            <SSkeleton width="64px" height="20px" />
          </li>
        </ul>
      </SCard>

      <SCard v-else-if="sellerLoansStore.error">
        <SEmptyState title="Couldn't load stock loans" :description="sellerLoansStore.error">
          <template #icon><TriangleAlert :size="24" :stroke-width="1.75" /></template>
          <template #actions>
            <SButton @click="sellerLoansStore.fetchSellerLoanOuts(true)">Try again</SButton>
          </template>
        </SEmptyState>
      </SCard>

      <SCard v-else-if="sellerLoansStore.loans.length === 0">
        <SEmptyState
          title="No stock loans yet"
          description="Lend serial-numbered stock to a reseller and track it here until it's sold or returned. You can also tick items in Inventory and choose Stock loan."
        >
          <template #icon><Handshake :size="24" :stroke-width="1.75" /></template>
          <template #actions>
            <SButton v-if="canStartLoan" variant="primary" @click="showLendDialog = true">
              Lend stock
            </SButton>
            <SButton :variant="canStartLoan ? 'secondary' : 'primary'" :to="dashPath('/inventory')">
              Go to Inventory
            </SButton>
          </template>
        </SEmptyState>
      </SCard>

      <template v-else>
        <dl class="s-metrics">
          <div class="s-metrics__item">
            <dt class="s-metrics__label">Awaiting approval</dt>
            <dd class="s-metrics__value">{{ loanCountByStatus.pending_approval }}</dd>
          </div>
          <div class="s-metrics__item">
            <dt class="s-metrics__label">On loan</dt>
            <dd class="s-metrics__value">{{ loanCountByStatus.active }}</dd>
          </div>
          <div class="s-metrics__item">
            <dt class="s-metrics__label">Units out</dt>
            <dd class="s-metrics__value">{{ unitsOnLoan }}</dd>
          </div>
          <div class="s-metrics__item">
            <dt class="s-metrics__label">Sold by borrower</dt>
            <dd class="s-metrics__value">{{ loanCountByStatus.sold }}</dd>
          </div>
        </dl>

        <p v-if="loansAwaitingMe.length" class="s-notice" role="status">
          {{
            loansAwaitingMe.length === 1
              ? '1 stock loan is waiting for your approval.'
              : `${loansAwaitingMe.length} stock loans are waiting for your approval.`
          }}
          The goods stay in stock until you approve.
        </p>

        <section class="s-table-card" aria-label="Stock loans">
          <div class="s-table-card__head">
            <STabs v-model="statusFilter" :tabs="webLoanTabs" label="Loan status" />
          </div>

          <SCard v-if="filteredLoans.length === 0">
            <SEmptyState
              :title="emptyTitle"
              description="Loans move between these tabs as they are approved, sold or returned."
            >
              <template #icon><Handshake :size="24" :stroke-width="1.75" /></template>
              <template #actions>
                <SButton
                  v-if="canStartLoan && (statusFilter === 'active' || statusFilter === 'all')"
                  variant="primary"
                  @click="showLendDialog = true"
                >
                  Lend stock
                </SButton>
                <SButton v-if="statusFilter !== 'all'" @click="statusFilter = 'all'">
                  Show all loans
                </SButton>
              </template>
            </SEmptyState>
          </SCard>

          <template v-else>
            <!-- Phone -->
            <SCard flush class="s-only-sm">
              <ul class="s-list">
                <li v-for="loan in paginatedLoans" :key="loan.id">
                  <div class="s-list__item">
                    <SCustomerAvatar :name="loan.partyName" size="sm" />
                    <button
                      type="button"
                      class="s-list__main s-list__hit"
                      aria-haspopup="dialog"
                      @click="openLoanDetails(loan)"
                    >
                      <span class="s-list__primary">{{ loan.partyName }}</span>
                      <span class="s-list__secondary s-loan__items">{{ loanItemNames(loan) }}</span>
                      <span class="s-list__secondary" :title="formatSaleWhen(loan.createdAt).title"
                        >{{ unitLabel(loan) }} · {{ formatSaleWhen(loan.createdAt).label }}</span
                      >
                      <span v-if="loanDecision(loan)" class="s-list__secondary">{{
                        loanDecision(loan)
                      }}</span>
                    </button>
                    <span class="s-list__end">
                      <SBadge :tone="loanTone(loan.status)" size="sm">{{
                        formatSellerLoanStatusLabel(loan.status)
                      }}</SBadge>
                      <SBadge v-if="loan.soldUndoneAt" tone="warning" size="sm">Sold undone</SBadge>
                    </span>
                    <SIconButton
                      v-if="loanHasMenu(loan)"
                      :label="`Actions for loan to ${loan.partyName}`"
                      size="sm"
                      :data-stock-loan-actions-anchor="loan.id"
                      :disabled="loanActionBusyId === loan.id"
                      aria-haspopup="menu"
                      :aria-expanded="openLoanMenuId === loan.id"
                      @click="toggleLoanMenu(loan.id)"
                    >
                      <EllipsisVertical :size="16" :stroke-width="2" aria-hidden="true" />
                    </SIconButton>
                  </div>
                </li>
              </ul>
            </SCard>

            <!-- Tablet and desktop -->
            <div class="s-table-wrap s-hide-sm">
              <table class="s-table">
                <thead>
                  <tr>
                    <th scope="col">Items</th>
                    <th scope="col" class="s-table__num">Units</th>
                    <th scope="col">Borrower</th>
                    <th scope="col">Status</th>
                    <th scope="col">Lent</th>
                    <th scope="col" class="s-hide-md">Closed</th>
                    <th scope="col" class="s-table__actions">
                      <span class="ds-sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="loan in paginatedLoans"
                    :key="loan.id"
                    class="s-table__row--interactive"
                    tabindex="0"
                    :aria-label="`Open loan to ${loan.partyName}`"
                    @click="openLoanDetails(loan)"
                    @keydown.enter.self="openLoanDetails(loan)"
                  >
                    <td>
                      <div class="s-table__inline">
                        <SEntityIcon kind="item" />
                        <span class="s-table__primary s-loan__items">{{
                          loanItemNames(loan)
                        }}</span>
                      </div>
                    </td>
                    <td class="s-table__num">{{ loan.lines.length }}</td>
                    <td>
                      <div class="s-table__inline">
                        <SCustomerAvatar :name="loan.partyName" size="sm" />
                        <span>
                          <span class="s-table__primary">{{ loan.partyName }}</span>
                          <span
                            v-if="loan.partyPhone || loan.partyNotes"
                            class="s-table__secondary"
                          >
                            {{ loan.partyPhone || loan.partyNotes }}
                          </span>
                        </span>
                      </div>
                    </td>
                    <td>
                      <span class="s-loan__badges">
                        <SBadge :tone="loanTone(loan.status)" dot>{{
                          formatSellerLoanStatusLabel(loan.status)
                        }}</SBadge>
                        <SBadge v-if="loan.soldUndoneAt" tone="warning" size="sm"
                          >Sold undone</SBadge
                        >
                      </span>
                      <span v-if="loanDecision(loan)" class="s-table__secondary">{{
                        loanDecision(loan)
                      }}</span>
                    </td>
                    <td class="s-table__nowrap" :title="formatSaleWhen(loan.createdAt).title">
                      {{ formatSaleWhen(loan.createdAt).label }}
                    </td>
                    <td
                      class="s-hide-md s-table__nowrap"
                      :title="formatSaleWhen(loanClosedAt(loan)).title || undefined"
                    >
                      <span v-if="loanClosedAt(loan)">{{
                        formatSaleWhen(loanClosedAt(loan)).label
                      }}</span>
                      <span v-else class="s-table__muted">{{ EMPTY_CELL }}</span>
                    </td>
                    <td class="s-table__actions" @click.stop @keydown.stop>
                      <SIconButton
                        v-if="loanHasMenu(loan)"
                        :label="`Actions for loan to ${loan.partyName}`"
                        size="sm"
                        :data-stock-loan-actions-anchor="loan.id"
                        :disabled="loanActionBusyId === loan.id"
                        aria-haspopup="menu"
                        :aria-expanded="openLoanMenuId === loan.id"
                        @click="toggleLoanMenu(loan.id)"
                      >
                        <EllipsisVertical :size="16" :stroke-width="2" aria-hidden="true" />
                      </SIconButton>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <SPagination
              :current-page="currentPage"
              v-model:page-size="itemsPerPage"
              :page-size-options="pageSizeOptions"
              :total="filteredLoans.length"
              label="Stock loans pagination"
              @page-change="handlePageChange"
            />
          </template>
        </section>
      </template>
    </template>
    <SellerLoanDetailsDrawer
      v-model="showLoanDetails"
      :loan="detailsLoan"
      :item-rows="detailsLoan ? loanItemRows(detailsLoan) : []"
      :actions="detailsLoan ? loanActions(detailsLoan) : []"
      :can-undo-sold="detailsLoan ? canUndoSold(detailsLoan) : false"
      :viewer-uid="loanActor.uid"
      :sale-href="
        detailsLoan?.soldReceiptId
          ? dashPath(`/receipts?receipt=${encodeURIComponent(detailsLoan.soldReceiptId)}`)
          : undefined
      "
      @approve="(loan) => runFromDrawer(() => decideLoan(loan, 'approve'))"
      @cancel="(loan) => runFromDrawer(() => decideLoan(loan, 'cancel'))"
      @reject="(loan) => runFromDrawer(() => startReject(loan))"
      @return="(loan) => runFromDrawer(() => openReturnModal(loan))"
      @mark-sold="(loan) => runFromDrawer(() => openSoldModal(loan))"
      @undo-sold="(loan) => runFromDrawer(() => startUndoSold(loan))"
    />

    <SMenu
      :open="Boolean(openLoanMenuId && loanForOpenMenu && loanMenuFixedStyle)"
      :style="loanMenuFixedStyle"
      menu-id="stock-loan"
      label="Stock loan actions"
      @close="closeLoanMenu"
    >
      <SMenuItem
        v-if="openMenuActions.includes('approve')"
        label="Approve loan"
        :icon="CircleCheck"
        @select="handleLoanMenuApprove"
      />
      <SMenuItem
        v-if="openMenuActions.includes('mark_sold')"
        label="Mark sold by borrower"
        :icon="CircleCheck"
        @select="handleLoanMenuMarkSold"
      />
      <SMenuItem
        v-if="loanForOpenMenu && canUndoSold(loanForOpenMenu)"
        label="Undo sold"
        :icon="Undo2"
        @select="handleLoanMenuUndoSold"
      />
      <SMenuItem
        v-if="openMenuActions.includes('return')"
        label="Return to stock"
        :icon="Undo2"
        @select="handleLoanMenuReturnToStore"
      />
      <SMenuItem
        v-if="openMenuActions.includes('reject')"
        label="Reject"
        :icon="CircleX"
        danger
        @select="handleLoanMenuReject"
      />
      <SMenuItem
        v-if="openMenuActions.includes('cancel')"
        label="Cancel request"
        :icon="CircleX"
        danger
        @select="handleLoanMenuCancel"
      />
    </SMenu>

    <SDialog
      v-model:open="showReturnModal"
      role="alertdialog"
      size="sm"
      title="Return this stock?"
      :description="
        loanPendingReturn
          ? `${unitLabel(loanPendingReturn)} from ${
              loanPendingReturn.partyName
            } go back on your shelf as available.`
          : undefined
      "
      :dismissible="!confirmReturnLoading"
    >
      <p v-if="loanPendingReturn?.partyNotes" class="s-loan__note">
        Notes: {{ loanPendingReturn.partyNotes }}
      </p>
      <template #footer>
        <SButton :disabled="confirmReturnLoading" @click="closeReturnModal">Cancel</SButton>
        <SButton variant="primary" :loading="confirmReturnLoading" @click="confirmReturn"
          >Return to stock</SButton
        >
      </template>
    </SDialog>

    <SDialog
      v-model:open="showSoldModal"
      role="alertdialog"
      size="md"
      title="Mark as sold by the borrower?"
      :description="
        loanPendingSold
          ? `${unitLabel(loanPendingSold)} from ${
              loanPendingSold.partyName
            } leave your stock and are recorded as a sale to them, so it shows on the Sales page.`
          : undefined
      "
      :dismissible="!confirmSoldLoading"
    >
      <form
        v-if="loanPendingSold"
        id="stock-loan-sold-form"
        class="s-form"
        @submit.prevent="confirmMarkSold"
      >
        <p v-if="loanPendingSold.partyNotes" class="s-loan__note">
          Notes: {{ loanPendingSold.partyNotes }}
        </p>
        <ul class="s-record-rows">
          <li
            v-for="line in loanPendingSold.lines"
            :key="line.inventoryItemId"
            class="s-record-row s-loan-sale__line"
          >
            <span class="s-loan-sale__name">{{ line.itemSummary || 'Item' }}</span>
            <SInput
              :model-value="soldPrices[line.inventoryItemId] ?? null"
              type="number"
              inputmode="decimal"
              :label="`Sold for`"
              :placeholder="soldPricesLoading ? 'Loading price…' : 'Shelf price'"
              @update:model-value="(v) => setSoldPrice(line.inventoryItemId, v)"
            />
          </li>
        </ul>
        <SSelect v-model="soldPaymentMethod" label="Paid by" :options="soldMethodOptions" />
        <div class="s-record-row s-record-row--total">
          <span>Sale total</span>
          <span class="s-record-row__value">{{ formatCurrency(soldTotal) }}</span>
        </div>
        <p v-if="soldPriceError" class="s-field__error" role="alert">{{ soldPriceError }}</p>
      </form>
      <template #footer>
        <SButton :disabled="confirmSoldLoading" @click="closeSoldModal">Cancel</SButton>
        <SButton
          variant="primary"
          type="submit"
          form="stock-loan-sold-form"
          :loading="confirmSoldLoading"
          :disabled="Boolean(soldPriceError)"
          >Mark sold</SButton
        >
      </template>
    </SDialog>

    <SDialog
      :open="Boolean(loanPendingReject)"
      role="alertdialog"
      size="sm"
      title="Reject this stock loan?"
      :description="
        loanPendingReject
          ? `${unitLabel(loanPendingReject)} for ${
              loanPendingReject.partyName
            } go back on your shelf as available.`
          : undefined
      "
      :dismissible="loanActionBusyId === null"
      @update:open="
        (open: boolean) => {
          if (!open && loanActionBusyId === null) loanPendingReject = null
        }
      "
    >
      <form id="stock-loan-reject-form" class="s-form" @submit.prevent="confirmReject">
        <STextarea
          v-model="rejectReason"
          label="Reason"
          required
          :rows="3"
          placeholder="For example, this retailer still owes for the last loan"
        />
      </form>
      <template #footer>
        <SButton :disabled="loanActionBusyId !== null" @click="loanPendingReject = null"
          >Keep request</SButton
        >
        <SButton
          variant="danger"
          type="submit"
          form="stock-loan-reject-form"
          :loading="loanActionBusyId === loanPendingReject?.id"
          :disabled="!rejectReason.trim()"
          >Reject loan</SButton
        >
      </template>
    </SDialog>

    <SDialog
      :open="Boolean(loanPendingUndo)"
      role="alertdialog"
      size="sm"
      title="Undo sold?"
      :description="
        loanPendingUndo
          ? `For a loan marked sold by mistake. ${unitLabel(
              loanPendingUndo
            )} go back out on loan with ${
              loanPendingUndo.partyName
            }, and the loan is active again.${
              loanPendingUndo.soldReceiptNumber
                ? ` Sale #${loanPendingUndo.soldReceiptNumber} is withdrawn, so it leaves your sales totals.`
                : ''
            }`
          : undefined
      "
      :dismissible="!undoSoldLoading"
      @update:open="
        (open: boolean) => {
          if (!open && !undoSoldLoading) loanPendingUndo = null
        }
      "
    >
      <form id="stock-loan-undo-form" class="s-form" @submit.prevent="confirmUndoSold">
        <STextarea
          v-model="undoReason"
          label="Reason"
          required
          :rows="2"
          placeholder="For example, marked the wrong loan sold"
        />
        <p class="s-field__hint">
          The loan keeps a "Sold undone" label with your name, the time and this reason.
        </p>
      </form>
      <template #footer>
        <SButton :disabled="undoSoldLoading" @click="loanPendingUndo = null">Keep as sold</SButton>
        <SButton
          variant="primary"
          type="submit"
          form="stock-loan-undo-form"
          :loading="undoSoldLoading"
          :disabled="undoReason.trim().length < 3"
          >Undo sold</SButton
        >
      </template>
    </SDialog>

    <!-- Start a loan here: the form opens on "Pick the items to lend" -->
    <CreateSellerLoanModal
      v-model="showLendDialog"
      :variant="isFormPage ? 'page' : 'drawer'"
      :back="{ to: formPageBack, label: 'Stock lent out' }"
      @success="onLoanCreated"
    />
  </div>
</template>

<script setup lang="ts">
import SCustomerAvatar from '~/components/s/SCustomerAvatar.vue'
import SEntityIcon from '~/components/s/SEntityIcon.vue'
import { useFirstLoad } from '~/composables/useFirstLoad'
import { useTablePageSize } from '~/composables/useTablePageSize'
import { computed, ref, watch, onMounted, nextTick, onBeforeUnmount } from 'vue'
import {
  CircleCheck,
  CircleX,
  EllipsisVertical,
  Handshake,
  Lock,
  Plus,
  Store,
  TriangleAlert,
  Undo2,
} from '~/icons'
import SBadge from '~/components/s/SBadge.vue'
import SButton from '~/components/s/SButton.vue'
import SCard from '~/components/s/SCard.vue'
import SDialog from '~/components/s/SDialog.vue'
import SEmptyState from '~/components/s/SEmptyState.vue'
import SIconButton from '~/components/s/SIconButton.vue'
import SMenu from '~/components/s/SMenu.vue'
import SMenuItem from '~/components/s/SMenuItem.vue'
import SPageHeader from '~/components/s/SPageHeader.vue'
import SPagination from '~/components/s/SPagination.vue'
import SSkeleton from '~/components/s/SSkeleton.vue'
import STabs from '~/components/s/STabs.vue'
import STextarea from '~/components/s/STextarea.vue'
import SInput from '~/components/s/SInput.vue'
import SSelect from '~/components/s/SSelect.vue'
import PlanGate from '~/components/subscription/PlanGate.vue'
import CreateSellerLoanModal from '~/components/seller-loans/CreateSellerLoanModal.vue'
import SellerLoanDetailsDrawer from '~/components/seller-loans/SellerLoanDetailsDrawer.vue'
import { useStockItemDetailsLookup } from '~/composables/useStockItemDetailsLookup'
import { groupedItemNames, type StockItemRow } from '~/utils/stock-item-details'
import { formatSellerLoanStatusLabel } from '~/utils/status-labels'
import { EMPTY_CELL } from '~/utils/ui-empty'
import { formatSaleWhen } from '~/utils/sale-display'
import { useSellerLoanOutsStore, type SellerLoanOut } from '~/stores/sellerLoanOuts'
import { useStoresStore } from '~/stores/stores'
import { useInventoryStore } from '~/stores/inventory'
import { DEFAULT_PAYMENT_TENDERS } from '~/utils/payment-tenders'
import { saleUnitPrice } from '~/utils/sale-pricing'
import { syncStockLoanSales } from '~/composables/useStockLoanSalesSync'
import { usePreferences } from '~/composables/usePreferences'
import { usePermissions } from '~/composables/usePermissions'
import { isDemoModeActive } from '~/utils/demo-mode'
import { useSubscriptionFeatures } from '~/composables/useSubscriptionFeatures'
import { useAppToast } from '~/composables/useAppToast'
import { useStockLoanActor } from '~/composables/useStockLoanActor'
import { getApiErrorMessage } from '~/utils/api-error-message'
import { friendlyDisplayMessage } from '~/utils/friendly-error'
import { availableStockLoanActions } from '~/utils/stock-loan-policy'
import { decidedByLine } from '~/utils/decided-by'
import {
  STOCK_LOAN_STATUS_LABELS,
  STOCK_LOAN_STATUS_TONES,
  type StockLoanAction,
  type StockLoanStatus,
} from '~/types/stock-loans'
import {
  getVisibleMenuAnchorElement,
  computeFixedAnchoredMenuStyle,
  isInsideAnchoredMenu,
} from '~/utils/menuAnchor'

definePageMeta({
  layout: 'dashboard',
})

const { dashPath } = useDashboardPaths()

const sellerLoansStore = useSellerLoanOutsStore()
const storesStore = useStoresStore()
const inventoryStore = useInventoryStore()
const { formatCurrency } = usePreferences()
const { can } = usePermissions()
const { canUse: canUseSubscriptionFeature } = useSubscriptionFeatures()
const toast = useAppToast()

const canAccessByRole = computed(() => can('sellerLoans', 'view'))
const canAccessSellerLoansPlan = computed(() => canUseSubscriptionFeature('seller_loans'))

/** Same rule as Inventory's Stock loan button: create access, on a plan with stock loans, in a branch. */
const canStartLoan = computed(
  () =>
    can('sellerLoans', 'create') && canAccessSellerLoansPlan.value && !!storesStore.currentStoreId
)
const showLendDialog = ref(false)
/** Desktop shows the new-entry form as a full page (?view=new). */
const { isPage: isFormPage, back: formPageBack } = useRoutedFormPage(showLendDialog)

async function onLoanCreated() {
  await sellerLoansStore.fetchSellerLoanOuts(true)
  statusFilter.value = 'all'
}

type LoanStatusFilter = 'pending_approval' | 'active' | 'returned' | 'sold' | 'all'

const LOAN_TABS: readonly LoanStatusFilter[] = [
  'pending_approval',
  'active',
  'sold',
  'returned',
  'all',
]

const loanActor = useStockLoanActor()

function loanActions(loan: SellerLoanOut): StockLoanAction[] {
  return availableStockLoanActions(loan, loanActor.value)
}

/** Loans this user can approve right now. */
const loansAwaitingMe = computed(() =>
  sellerLoansStore.loans.filter((loan) => loanActions(loan).includes('approve'))
)

// Notifications link to ?tab=pending_approval so approvers land on what is waiting for them.
const requestedTab = useRoute().query.tab
const statusFilter = ref<LoanStatusFilter>(
  LOAN_TABS.includes(requestedTab as LoanStatusFilter)
    ? (requestedTab as LoanStatusFilter)
    : 'active'
)

/** The loan open in the side drawer, kept by id so it follows refreshes after an action. */
const detailsLoanId = ref<string | null>(null)
const showLoanDetails = ref(false)
const detailsLoan = computed(
  () => sellerLoansStore.loans.find((l) => l.id === detailsLoanId.value) ?? null
)

function openLoanDetails(loan: SellerLoanOut) {
  openLoanMenuId.value = null
  detailsLoanId.value = loan.id
  showLoanDetails.value = true
}

/** Close the drawer, then open the confirm step, so two dialogs never stack. */
function runFromDrawer(next: () => unknown) {
  showLoanDetails.value = false
  void next()
}

const loanCountByStatus = computed(() => {
  const rows = sellerLoansStore.loans
  const counts: Record<StockLoanStatus, number> = {
    pending_approval: 0,
    active: 0,
    returned: 0,
    sold: 0,
    rejected: 0,
    cancelled: 0,
  }
  for (const loan of rows) counts[loan.status] += 1
  return counts
})

const getInitialPage = (): number => {
  if (import.meta.client) {
    try {
      const saved = localStorage.getItem('seller-loans-page')
      return saved ? parseInt(saved, 10) : 1
    } catch {
      return 1
    }
  }
  return 1
}

const currentPage = ref(getInitialPage())
const { pageSize: itemsPerPage, pageSizeOptions } = useTablePageSize('stock-loans')

const filteredLoans = computed(() => {
  const rows = sellerLoansStore.loans
  const filter = statusFilter.value
  return filter === 'all' ? rows : rows.filter((l) => l.status === filter)
})

const emptyTitle = computed(() =>
  statusFilter.value === 'all'
    ? 'No loans'
    : `Nothing ${STOCK_LOAN_STATUS_LABELS[statusFilter.value].toLowerCase()}`
)

const webLoanTabs = computed(() => {
  const counts = loanCountByStatus.value
  return [
    { value: 'pending_approval', label: 'Awaiting approval', count: counts.pending_approval },
    { value: 'active', label: 'On loan', count: counts.active },
    { value: 'sold', label: 'Sold by borrower', count: counts.sold },
    { value: 'returned', label: 'Returned', count: counts.returned },
    { value: 'all', label: 'All', count: sellerLoansStore.loans.length },
  ]
})

const unitsOnLoan = computed(() =>
  sellerLoansStore.loans
    .filter((loan) => loan.status === 'active')
    .reduce((sum, loan) => sum + loan.lines.length, 0)
)

function unitLabel(loan: SellerLoanOut) {
  return `${loan.lines.length} unit${loan.lines.length === 1 ? '' : 's'}`
}

const { detailsFor } = useStockItemDetailsLookup()

/** Every item on the loan by name, e.g. "iPhone 13 × 2, Galaxy S22". */
function loanItemNames(loan: SellerLoanOut): string {
  return groupedItemNames(loan.lines.map((line) => line.itemSummary || 'Item'))
}

/** One row per unit with its serial, model and other details (looked up for older loans). */
function loanItemRows(loan: SellerLoanOut): StockItemRow[] {
  return loan.lines.map((line, index) => {
    const { details, loading } = detailsFor(
      { itemId: line.inventoryItemId, details: line.details },
      [loan.storeId]
    )
    return {
      key: `${line.inventoryItemId}-${index}`,
      name: line.itemSummary || 'Item',
      details,
      loading,
    }
  })
}

function loanTone(status: SellerLoanOut['status']) {
  return STOCK_LOAN_STATUS_TONES[status]
}

/** Who approved or rejected it: "Approved by Ada", "Rejected by you". */
function loanDecision(loan: SellerLoanOut): string | null {
  const viewer = loanActor.value.uid
  if (loan.status === 'rejected') {
    return decidedByLine('Rejected', loan.rejectedByName, loan.rejectedBy, viewer)
  }
  return decidedByLine('Approved', loan.approvedByName, loan.approvedBy, viewer)
}

function loanClosedAt(loan: SellerLoanOut): Date | undefined {
  if (loan.status === 'sold') return loan.soldAt
  if (loan.status === 'returned') return loan.returnedAt
  if (loan.status === 'rejected') return loan.rejectedAt
  return undefined
}

const paginatedLoans = computed(() => {
  const list = filteredLoans.value
  const start = (currentPage.value - 1) * itemsPerPage.value
  return list.slice(start, start + itemsPerPage.value)
})

function handlePageChange(page: number) {
  currentPage.value = page
  if (import.meta.client) {
    try {
      localStorage.setItem('seller-loans-page', String(page))
    } catch {
      // ignore
    }
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
}

watch(statusFilter, () => {
  currentPage.value = 1
  if (import.meta.client) {
    try {
      localStorage.setItem('seller-loans-page', '1')
    } catch {
      // ignore
    }
  }
})

watch(
  () => filteredLoans.value.length,
  (total) => {
    const maxPage = Math.max(1, Math.ceil(total / itemsPerPage.value) || 1)
    if (currentPage.value > maxPage) {
      currentPage.value = maxPage
    }
  }
)

watch(
  () => storesStore.currentStoreId,
  () => {
    if (storesStore.currentStoreId && canAccessSellerLoansPlan.value && canAccessByRole.value) {
      void trackFirstLoad(sellerLoansStore.fetchSellerLoanOuts(true))
    } else if (!storesStore.currentStoreId) {
      sellerLoansStore.clearForUiStoreSwitch()
    }
  }
)

onMounted(() => {
  if (canAccessSellerLoansPlan.value && canAccessByRole.value && storesStore.currentStoreId) {
    void trackFirstLoad(sellerLoansStore.fetchSellerLoanOuts(false))
    // Loans marked sold before sales were recorded get theirs now.
    void syncStockLoanSales(storesStore.currentStoreId).then((n) => {
      if (n > 0) void sellerLoansStore.fetchSellerLoanOuts(true)
    })
  }
})

const openLoanMenuId = ref<string | null>(null)
const toggleLoanMenu = (loanId: string) => {
  openLoanMenuId.value = openLoanMenuId.value === loanId ? null : loanId
}

const loanForOpenMenu = computed(() => {
  const id = openLoanMenuId.value
  if (!id) return null
  return sellerLoansStore.loans.find((l) => l.id === id && loanHasMenu(l)) ?? null
})

const loanMenuFixedStyle = ref<Record<string, string> | null>(null)

let loanMenuOutsideHandler: ((e: MouseEvent) => void) | null = null

function removeLoanMenuOutsideListener() {
  if (loanMenuOutsideHandler && import.meta.client) {
    document.removeEventListener('click', loanMenuOutsideHandler, true)
    loanMenuOutsideHandler = null
  }
}

function updateLoanMenuPosition() {
  const id = openLoanMenuId.value
  if (!id || !import.meta.client) {
    loanMenuFixedStyle.value = null
    return
  }
  const el = getVisibleMenuAnchorElement('data-stock-loan-actions-anchor', id)
  if (!el) {
    loanMenuFixedStyle.value = null
    return
  }
  const r = el.getBoundingClientRect()
  loanMenuFixedStyle.value = computeFixedAnchoredMenuStyle(r, {
    estimatedMenuHeight: 88,
    margin: 4,
    viewportPadding: 8,
  })
}

function addLoanMenuPositionListeners() {
  if (!import.meta.client) return
  window.addEventListener('scroll', updateLoanMenuPosition, true)
  window.addEventListener('resize', updateLoanMenuPosition)
}

function removeLoanMenuPositionListeners() {
  if (!import.meta.client) return
  window.removeEventListener('scroll', updateLoanMenuPosition, true)
  window.removeEventListener('resize', updateLoanMenuPosition)
}

watch(openLoanMenuId, (id) => {
  removeLoanMenuOutsideListener()
  removeLoanMenuPositionListeners()
  loanMenuFixedStyle.value = null
  if (!id || !import.meta.client) return

  nextTick(() => {
    updateLoanMenuPosition()
    addLoanMenuPositionListeners()
  })

  loanMenuOutsideHandler = (e: MouseEvent) => {
    const t = e.target as HTMLElement | null
    if (isInsideAnchoredMenu(t)) return
    if (t?.closest?.('[data-stock-loan-actions-anchor]')) return
    openLoanMenuId.value = null
    removeLoanMenuOutsideListener()
  }

  nextTick(() => {
    setTimeout(() => {
      if (openLoanMenuId.value && loanMenuOutsideHandler) {
        document.addEventListener('click', loanMenuOutsideHandler, true)
      }
    }, 0)
  })
})

onBeforeUnmount(() => {
  removeLoanMenuOutsideListener()
  removeLoanMenuPositionListeners()
})

function closeLoanMenu() {
  const id = openLoanMenuId.value
  openLoanMenuId.value = null
  if (id) nextTick(() => getVisibleMenuAnchorElement('data-stock-loan-actions-anchor', id)?.focus())
}

function handleLoanMenuMarkSold() {
  const loan = loanForOpenMenu.value
  if (!loan) {
    openLoanMenuId.value = null
    return
  }
  openLoanMenuId.value = null
  openSoldModal(loan)
}

function handleLoanMenuReturnToStore() {
  const loan = loanForOpenMenu.value
  if (!loan) {
    openLoanMenuId.value = null
    return
  }
  openLoanMenuId.value = null
  openReturnModal(loan)
}

const returningLoanId = ref<string | null>(null)
const markingSoldLoanId = ref<string | null>(null)
const decidingLoanId = ref<string | null>(null)
const loanActionBusyId = computed(
  () => returningLoanId.value ?? markingSoldLoanId.value ?? decidingLoanId.value
)

const openMenuActions = computed<StockLoanAction[]>(() =>
  loanForOpenMenu.value ? loanActions(loanForOpenMenu.value) : []
)

function takeMenuLoan(): SellerLoanOut | null {
  const loan = loanForOpenMenu.value
  openLoanMenuId.value = null
  return loan ?? null
}

function loanErrorMessage(error: unknown, fallback: string): string {
  return friendlyDisplayMessage(getApiErrorMessage(error, ''), fallback)
}

/** Approve, reject or cancel; the server re-checks who may and refuses stale or self approvals. */
async function decideLoan(
  loan: SellerLoanOut,
  action: 'approve' | 'reject' | 'cancel',
  reason?: string
): Promise<boolean> {
  decidingLoanId.value = loan.id
  try {
    await sellerLoansStore.runLoanAction(loan.id, action, reason)
    toast.success(
      {
        approve: `Approved. You can hand the goods to ${loan.partyName}.`,
        reject: 'Loan rejected. The items are available again.',
        cancel: 'Request cancelled. The items are available again.',
      }[action]
    )
    return true
  } catch (error: unknown) {
    console.error('[StockLoans] Action failed:', error)
    toast.error(loanErrorMessage(error, 'Couldn’t update this loan. Please try again.'))
    return false
  } finally {
    decidingLoanId.value = null
  }
}

function handleLoanMenuApprove() {
  const loan = takeMenuLoan()
  if (loan) void decideLoan(loan, 'approve')
}

function handleLoanMenuCancel() {
  const loan = takeMenuLoan()
  if (loan) void decideLoan(loan, 'cancel')
}

const loanPendingReject = ref<SellerLoanOut | null>(null)
const rejectReason = ref('')

function startReject(loan: SellerLoanOut | null) {
  loanPendingReject.value = loan
  rejectReason.value = ''
}

function handleLoanMenuReject() {
  startReject(takeMenuLoan())
}

async function confirmReject() {
  const loan = loanPendingReject.value
  const reason = rejectReason.value.trim()
  if (!loan || !reason || loanActionBusyId.value) return
  if (await decideLoan(loan, 'reject', reason)) loanPendingReject.value = null
}

const showReturnModal = ref(false)
const loanPendingReturn = ref<SellerLoanOut | null>(null)
const confirmReturnLoading = ref(false)

const showSoldModal = ref(false)
const loanPendingSold = ref<SellerLoanOut | null>(null)
const confirmSoldLoading = ref(false)

watch(showReturnModal, (open) => {
  if (!open && !confirmReturnLoading.value) {
    loanPendingReturn.value = null
  }
})

watch(showSoldModal, (open) => {
  if (!open && !confirmSoldLoading.value) {
    loanPendingSold.value = null
  }
})

function openReturnModal(loan: SellerLoanOut) {
  loanPendingReturn.value = loan
  showReturnModal.value = true
}

function closeReturnModal() {
  showReturnModal.value = false
  if (!confirmReturnLoading.value) {
    loanPendingReturn.value = null
  }
}

async function confirmReturn() {
  const loan = loanPendingReturn.value
  if (!loan) return
  returningLoanId.value = loan.id
  confirmReturnLoading.value = true
  try {
    await sellerLoansStore.returnSellerLoanOut(loan.id)
    toast.success('Stock returned. Items are available again in inventory.')
    showReturnModal.value = false
    loanPendingReturn.value = null
  } catch (e: unknown) {
    toast.error(loanErrorMessage(e, 'Couldn’t return this stock. Please try again.'))
  } finally {
    confirmReturnLoading.value = false
    returningLoanId.value = null
  }
}

function openSoldModal(loan: SellerLoanOut) {
  loanPendingSold.value = loan
  soldPrices.value = {}
  soldPaymentMethod.value = DEFAULT_PAYMENT_TENDERS[0] || 'Cash'
  showSoldModal.value = true
  void prefillSoldPrices(loan)
}

/** Price each unit sold for, per inventory item id; prefilled with its shelf price. */
const soldPrices = ref<Record<string, number | null>>({})
const soldPricesLoading = ref(false)
const soldPaymentMethod = ref('Cash')
const soldMethodOptions = DEFAULT_PAYMENT_TENDERS.map((m) => ({ value: m, label: m }))

function setSoldPrice(itemId: string, value: unknown) {
  soldPrices.value = {
    ...soldPrices.value,
    [itemId]: typeof value === 'number' && Number.isFinite(value) ? value : null,
  }
}

/** Looks each unit up once to show its shelf price; the server uses that price when left blank. */
async function prefillSoldPrices(loan: SellerLoanOut) {
  if (isDemoModeActive()) return
  soldPricesLoading.value = true
  try {
    await Promise.all(
      loan.lines.map(async (line) => {
        const item = await inventoryStore
          .fetchInventoryItemById(line.inventoryItemId, { storeId: loan.storeId })
          .catch(() => null)
        if (!item || loanPendingSold.value?.id !== loan.id) return
        if (soldPrices.value[line.inventoryItemId] != null) return
        setSoldPrice(line.inventoryItemId, saleUnitPrice(item))
      })
    )
  } finally {
    soldPricesLoading.value = false
  }
}

const soldTotal = computed(() =>
  Object.values(soldPrices.value).reduce<number>((sum, p) => sum + (p ?? 0), 0)
)
const soldPriceError = computed(() =>
  Object.values(soldPrices.value).some((p) => p !== null && p < 0) ? 'Prices can’t be below 0.' : ''
)

function closeSoldModal() {
  showSoldModal.value = false
  if (!confirmSoldLoading.value) {
    loanPendingSold.value = null
  }
}

/** Server only: the owner or staff with "Withdraw sales marked sold by mistake". */
function canUndoSold(loan: SellerLoanOut): boolean {
  return loan.status === 'sold' && !isDemoModeActive() && can('receipts', 'withdraw')
}

const loanPendingUndo = ref<SellerLoanOut | null>(null)
const undoReason = ref('')
const undoSoldLoading = ref(false)

function startUndoSold(loan: SellerLoanOut | null) {
  loanPendingUndo.value = loan
  undoReason.value = ''
}

function handleLoanMenuUndoSold() {
  startUndoSold(takeMenuLoan())
}

/** The row's ⋮ menu: any policy action, or Undo sold for those allowed to reverse it. */
function loanHasMenu(loan: SellerLoanOut): boolean {
  return loanActions(loan).length > 0 || canUndoSold(loan)
}

async function confirmUndoSold() {
  const loan = loanPendingUndo.value
  const reason = undoReason.value.trim()
  if (!loan || reason.length < 3 || undoSoldLoading.value) return
  undoSoldLoading.value = true
  try {
    await sellerLoansStore.undoSellerLoanOutSold(loan.id, reason)
    toast.success(`Undone. The items are out on loan with ${loan.partyName} again.`)
    loanPendingUndo.value = null
  } catch (e: unknown) {
    toast.error(loanErrorMessage(e, 'Couldn’t undo this. Please try again.'))
  } finally {
    undoSoldLoading.value = false
  }
}

async function confirmMarkSold() {
  const loan = loanPendingSold.value
  if (!loan) return
  markingSoldLoanId.value = loan.id
  confirmSoldLoading.value = true
  try {
    const prices = Object.fromEntries(
      Object.entries(soldPrices.value).filter(
        (entry): entry is [string, number] => entry[1] !== null
      )
    )
    await sellerLoansStore.markSellerLoanOutSold(loan.id, {
      prices,
      paymentMethod: soldPaymentMethod.value,
    })
    toast.success(
      isDemoModeActive()
        ? 'Items marked sold.'
        : 'Marked sold and recorded as a sale. You’ll find it on the Sales page.'
    )
    showSoldModal.value = false
    loanPendingSold.value = null
  } catch (e: unknown) {
    toast.error(loanErrorMessage(e, 'Couldn’t mark these items sold. Please try again.'))
  } finally {
    confirmSoldLoading.value = false
    markingSoldLoanId.value = null
  }
}

// Show the skeleton from the first frame until loans have loaded once
const { pending: listPending, track: trackFirstLoad } = useFirstLoad(
  () => sellerLoansStore.loading,
  () => sellerLoansStore.loans.length > 0
)
</script>
