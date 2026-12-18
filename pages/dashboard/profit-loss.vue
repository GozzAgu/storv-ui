<template>
  <div class="ds-root s-c s-page s-pnl">
    <SPageHeader title="Earnings report">
      <template #description>
        What this branch made after the cost of goods, stock losses and running expenses.
      </template>
      <template v-if="ready" #actions>
        <HideFiguresToggle />
        <div class="s-pnl__filters" role="group" aria-label="Period">
          <SIconButton
            v-if="picksCalendar"
            label="Earlier period"
            size="sm"
            :disabled="!canStepBack"
            @click="step(-1)"
          >
            <ChevronLeft :size="16" :stroke-width="2" />
          </SIconButton>
          <SSelect
            :model-value="period.view"
            class="s-pnl__view"
            aria-label="Show by"
            :options="PROFIT_LOSS_VIEWS"
            @update:model-value="onViewChange"
          />
          <SSelect
            v-if="picksCalendar"
            :model-value="String(period.year)"
            class="s-pnl__year"
            aria-label="Year"
            :options="yearOptions"
            @update:model-value="onYearChange"
          />
          <SSelect
            v-if="showMonth"
            :model-value="String(period.month)"
            class="s-pnl__month"
            aria-label="Month"
            :options="monthOptions"
            @update:model-value="onMonthChange"
          />
          <SSelect
            v-if="showWeek"
            :model-value="String(period.week)"
            class="s-pnl__week"
            aria-label="Week of the month"
            :options="weekOptions"
            @update:model-value="onWeekChange"
          />
          <SIconButton
            v-if="picksCalendar"
            label="Later period"
            size="sm"
            :disabled="!canStepForward"
            @click="step(1)"
          >
            <ChevronRight :size="16" :stroke-width="2" />
          </SIconButton>
        </div>
        <SButton v-if="canRecordExpenses" @click="openNewExpense">
          <template #leading><Plus :size="16" :stroke-width="2" aria-hidden="true" /></template>
          Record expense
        </SButton>
      </template>
    </SPageHeader>

    <SCard v-if="needsStoreSelection">
      <SEmptyState
        title="Choose a branch"
        description="Earnings are kept per branch. Pick one to see its numbers."
      >
        <template #icon><Store :size="24" :stroke-width="1.75" aria-hidden="true" /></template>
        <template v-if="canManageBranches" #actions><InlineStorePicker /></template>
      </SEmptyState>
    </SCard>

    <SCard v-else-if="!canViewProfitAndCost">
      <SEmptyState
        title="Earnings report is hidden"
        description="Ask the business owner to turn on Financial figures for you in Staff & roles."
      >
        <template #icon><Lock :size="24" :stroke-width="1.75" aria-hidden="true" /></template>
      </SEmptyState>
    </SCard>

    <PlanGate
      v-else-if="!canUseSubscriptionFeature('analytics')"
      feature="analytics"
      description="See sales, cost of goods, stock losses and expenses add up to your net profit."
    />

    <div v-else-if="isLoading" class="s-page" role="status" aria-label="Loading earnings report">
      <div class="s-overview__stats">
        <SCard v-for="i in 4" :key="i"><SSkeleton :lines="2" height="20px" /></SCard>
      </div>
      <SCard><SSkeleton height="320px" /></SCard>
    </div>

    <template v-else>
      <p v-if="loadError" class="s-callout" role="alert">{{ loadError }}</p>

      <!-- The four figures that matter, against the period before -->
      <div class="s-overview__stats" aria-label="Summary">
        <SStat
          label="Sales"
          :value="money(statement.sales)"
          :delta="delta(statement.sales, previous?.sales)"
          :hint="`${statement.salesCount} ${statement.salesCount === 1 ? 'sale' : 'sales'}`"
        >
          <template #icon><ShoppingBag :size="16" :stroke-width="2" /></template>
        </SStat>
        <SStat
          label="Gross profit"
          :value="money(statement.grossProfit)"
          :delta="delta(statement.grossProfit, previous?.grossProfit)"
          :hint="marginHint(statement.grossMargin)"
          :tone="statement.grossProfit < 0 ? 'error' : undefined"
        >
          <template #icon><Coins :size="16" :stroke-width="2" /></template>
        </SStat>
        <!-- No up/down arrow: a rise in costs isn't good news, so the arrow's colour would mislead -->
        <SStat
          label="Expenses"
          :value="money(statement.totalExpenses + statement.stockLosses)"
          :hint="
            previous
              ? `${money(previous.totalExpenses + previous.stockLosses)} in ${range.previous.short}`
              : 'Running costs and stock losses'
          "
        >
          <template #icon><ReceiptText :size="16" :stroke-width="2" /></template>
        </SStat>
        <SStat
          label="Net profit"
          :value="money(statement.netProfit)"
          :delta="delta(statement.netProfit, previous?.netProfit)"
          :hint="netHint"
          :tone="statement.netProfit < 0 ? 'error' : 'success'"
        >
          <template #icon><Banknote :size="16" :stroke-width="2" /></template>
        </SStat>
      </div>

      <div class="s-pnl__grid">
        <!-- The statement, line by line -->
        <SCard flush class="s-pnl__statement" title="Statement" :description="range.label">
          <div class="s-table-wrap">
            <table class="s-table s-pnl__table">
              <caption class="ds-sr-only">
                Earnings for
                {{
                  range.label
                }}
              </caption>
              <thead>
                <tr>
                  <th scope="col">Line</th>
                  <th scope="col" class="s-table__num">{{ range.short }}</th>
                  <th v-if="previous" scope="col" class="s-table__num s-hide-sm">
                    {{ range.previous.short }}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr v-if="statement.discounts > 0 || previous?.discounts">
                  <th scope="row">Sales before discounts</th>
                  <td class="s-table__num">{{ money(statement.grossSales) }}</td>
                  <td v-if="previous" class="s-table__num s-hide-sm">
                    {{ money(previous.grossSales) }}
                  </td>
                </tr>
                <tr v-if="statement.discounts > 0 || previous?.discounts">
                  <th scope="row" class="s-pnl__indent">Discounts given</th>
                  <td class="s-table__num">{{ minus(statement.discounts) }}</td>
                  <td v-if="previous" class="s-table__num s-hide-sm">
                    {{ minus(previous.discounts) }}
                  </td>
                </tr>
                <tr class="s-pnl__subtotal">
                  <th scope="row">Sales</th>
                  <td class="s-table__num">{{ money(statement.sales) }}</td>
                  <td v-if="previous" class="s-table__num s-hide-sm">
                    {{ money(previous.sales) }}
                  </td>
                </tr>
                <tr>
                  <th scope="row" class="s-pnl__indent">Cost of goods sold</th>
                  <td class="s-table__num">{{ minus(statement.costOfGoods) }}</td>
                  <td v-if="previous" class="s-table__num s-hide-sm">
                    {{ minus(previous.costOfGoods) }}
                  </td>
                </tr>
                <tr class="s-pnl__subtotal">
                  <th scope="row">
                    Gross profit
                    <span class="s-table__secondary">{{ marginHint(statement.grossMargin) }}</span>
                  </th>
                  <td class="s-table__num" :class="tone(statement.grossProfit)">
                    {{ money(statement.grossProfit) }}
                  </td>
                  <td v-if="previous" class="s-table__num s-hide-sm">
                    {{ money(previous.grossProfit) }}
                  </td>
                </tr>
                <tr>
                  <th scope="row" class="s-pnl__indent">
                    <NuxtLink :to="lossesLink" class="s-pnl__link">Stock losses</NuxtLink>
                    <span v-if="statement.stockLossCount" class="s-table__secondary">
                      {{ statement.stockLossCount }}
                      {{ statement.stockLossCount === 1 ? 'write-off' : 'write-offs' }} at cost
                    </span>
                  </th>
                  <td class="s-table__num">{{ minus(statement.stockLosses) }}</td>
                  <td v-if="previous" class="s-table__num s-hide-sm">
                    {{ minus(previous.stockLosses) }}
                  </td>
                </tr>
                <tr v-for="line in expenseRows" :key="line.category">
                  <th scope="row" class="s-pnl__indent">
                    {{ line.label }}
                    <span v-if="line.count" class="s-table__secondary">
                      {{ line.count }} {{ line.count === 1 ? 'expense' : 'expenses' }}
                    </span>
                  </th>
                  <td class="s-table__num">{{ minus(line.amount) }}</td>
                  <td v-if="previous" class="s-table__num s-hide-sm">
                    {{ minus(line.previous) }}
                  </td>
                </tr>
                <tr v-if="expenseRows.length === 0">
                  <th scope="row" class="s-pnl__indent">
                    Running expenses
                    <span class="s-table__secondary">None recorded for this period</span>
                  </th>
                  <td class="s-table__num">{{ minus(0) }}</td>
                  <td v-if="previous" class="s-table__num s-hide-sm">
                    {{ minus(previous.totalExpenses) }}
                  </td>
                </tr>
              </tbody>
              <tfoot class="s-table__totals">
                <tr class="s-pnl__net">
                  <th scope="row">
                    <span class="s-table__totals-label">Net profit</span>
                    <span class="s-table__secondary">{{ marginHint(statement.netMargin) }}</span>
                  </th>
                  <td class="s-table__num">
                    <span class="s-table__totals-value" :class="tone(statement.netProfit)">
                      {{ money(statement.netProfit) }}
                    </span>
                  </td>
                  <td v-if="previous" class="s-table__num s-hide-sm">
                    {{ money(previous.netProfit) }}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </SCard>

        <!-- What the numbers include, and what to fix for a truer picture -->
        <SCard title="Good to know" class="s-pnl__notes">
          <ul class="s-pnl__facts">
            <li>
              <span>Refunds already taken off sales</span>
              <strong>{{ money(statement.refunds) }}</strong>
            </li>
            <li>
              <span>Of sales, still owed by customers</span>
              <strong>{{ money(statement.stillOwed) }}</strong>
            </li>
            <li v-if="statement.outputVat > 0">
              <span>Output VAT in sales (to remit, not profit)</span>
              <strong>{{ money(statement.outputVat) }}</strong>
            </li>
            <li>
              <span>Expenses recorded</span>
              <strong>{{ expensesInRange.length }}</strong>
            </li>
          </ul>
          <p v-if="statement.uncostedUnits" class="s-callout s-pnl__warn" role="note">
            <TriangleAlert :size="16" :stroke-width="2" aria-hidden="true" />
            <span>
              {{ statement.uncostedUnits }}
              {{ statement.uncostedUnits === 1 ? 'unit was' : 'units were' }} sold with no cost
              price, so their cost counts as zero and profit looks higher than it is. Add unit costs
              to those products in Inventory.
            </span>
          </p>
          <p v-if="statement.uncostedLossCount" class="s-callout s-pnl__warn" role="note">
            <TriangleAlert :size="16" :stroke-width="2" aria-hidden="true" />
            <span>
              {{ statement.uncostedLossCount }}
              {{ statement.uncostedLossCount === 1 ? 'write-off has' : 'write-offs have' }} no cost
              recorded and {{ statement.uncostedLossCount === 1 ? "isn't" : "aren't" }} counted.
            </span>
          </p>
          <p class="s-pnl__fine">
            Sales count on the day they were made, including those still waiting on a balance.
            Cancelled and fully refunded sales don't count.
          </p>
        </SCard>
      </div>

      <!-- The trend at a glance; the table under it has the exact numbers -->
      <ProfitLossTrendChart
        v-if="breakdown.length > 1"
        :months="trendPoints"
        :currency-symbol="currencySymbol"
        :description="breakdownLabel"
      />

      <!-- A year into months, a month into weeks, a week into days -->
      <SCard flush :title="breakdownTitle" :description="breakdownLabel">
        <div class="s-table-wrap">
          <table class="s-table s-pnl__ledger">
            <thead>
              <tr>
                <th scope="col">{{ range.unit }}</th>
                <th scope="col" class="s-table__num">Sales</th>
                <th scope="col" class="s-table__num s-hide-sm">Gross profit</th>
                <th scope="col" class="s-table__num s-hide-sm">Losses & expenses</th>
                <th scope="col" class="s-table__num">Net profit</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in breakdownRows" :key="row.key">
                <th scope="row">{{ row.label }}</th>
                <td class="s-table__num">{{ money(row.sales) }}</td>
                <td class="s-table__num s-hide-sm">{{ money(row.grossProfit) }}</td>
                <td class="s-table__num s-hide-sm">
                  {{ minus(row.totalExpenses + row.stockLosses) }}
                </td>
                <td class="s-table__num">
                  <span :class="tone(row.netProfit)">{{ money(row.netProfit) }}</span>
                  <span class="s-pnl__bar" aria-hidden="true">
                    <span
                      class="s-pnl__bar-fill"
                      :class="row.netProfit < 0 ? 's-pnl__bar-fill--loss' : ''"
                      :style="{ width: `${barWidth(row.netProfit)}%` }"
                    />
                  </span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </SCard>

      <!-- Every expense in the period -->
      <SCard flush title="Expenses" :description="range.label">
        <SEmptyState
          v-if="expensesInRange.length === 0"
          title="No expenses recorded"
          :description="
            canRecordExpenses
              ? 'Record rent, salaries, fuel and other running costs to see your true net profit.'
              : 'Expenses recorded by the owner or a manager show here.'
          "
        >
          <template #icon><Wallet :size="24" :stroke-width="1.75" aria-hidden="true" /></template>
          <template v-if="canRecordExpenses" #actions>
            <SButton @click="openNewExpense">Record expense</SButton>
          </template>
        </SEmptyState>
        <div v-else class="s-table-wrap">
          <table class="s-table s-pnl__ledger s-pnl__ledger--expenses">
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Expense</th>
                <th scope="col" class="s-table__num">Amount</th>
                <th scope="col" class="s-hide-sm">Recorded by</th>
                <th v-if="canEditExpenses || canDeleteExpenses" scope="col">
                  <span class="ds-sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="e in expensesInRange" :key="e.id">
                <td class="s-table__nowrap">{{ formatDay(e.spentOn) }}</td>
                <td>
                  <span class="s-table__primary s-pnl__name">
                    {{ EXPENSE_CATEGORY_LABELS[e.category] }}
                    <SBadge v-if="e.recurringId" tone="accent">Monthly</SBadge>
                  </span>
                  <span v-if="e.note" class="s-table__secondary">{{ e.note }}</span>
                </td>
                <td class="s-table__num">{{ money(e.amount) }}</td>
                <td class="s-hide-sm">
                  <span class="s-table__primary">{{ e.createdByName || EMPTY_CELL }}</span>
                  <span v-if="e.updatedByName" class="s-table__secondary">
                    Edited by {{ e.updatedByName }}
                  </span>
                </td>
                <td v-if="canEditExpenses || canDeleteExpenses" class="s-pnl__actions">
                  <!-- A month of a repeating expense is changed through the repeating expense -->
                  <template v-if="e.recurringId">
                    <SIconButton
                      v-if="canEditExpenses && activeRecurring(e.recurringId)"
                      :label="`Edit monthly ${EXPENSE_CATEGORY_LABELS[e.category]} expense`"
                      size="sm"
                      @click="openEditRecurring(activeRecurring(e.recurringId)!)"
                    >
                      <Pencil :size="16" :stroke-width="2" />
                    </SIconButton>
                  </template>
                  <template v-else>
                    <SIconButton
                      v-if="canEditExpenses"
                      :label="`Edit ${EXPENSE_CATEGORY_LABELS[e.category]} expense`"
                      size="sm"
                      @click="openEditExpense(e)"
                    >
                      <Pencil :size="16" :stroke-width="2" />
                    </SIconButton>
                    <SIconButton
                      v-if="canDeleteExpenses"
                      :label="`Delete ${EXPENSE_CATEGORY_LABELS[e.category]} expense`"
                      size="sm"
                      @click="deleting = e"
                    >
                      <Trash2 :size="16" :stroke-width="2" />
                    </SIconButton>
                  </template>
                </td>
              </tr>
            </tbody>
            <tfoot class="s-table__totals">
              <tr>
                <td colspan="2">
                  <span class="s-table__totals-label">
                    {{ expensesInRange.length }}
                    {{ expensesInRange.length === 1 ? 'expense' : 'expenses' }}
                  </span>
                </td>
                <td class="s-table__num">
                  <span class="s-table__totals-value">{{ money(statement.totalExpenses) }}</span>
                </td>
                <td class="s-hide-sm" />
                <td v-if="canEditExpenses || canDeleteExpenses" />
              </tr>
            </tfoot>
          </table>
        </div>
      </SCard>

      <!-- Costs that repeat every month -->
      <SCard
        v-if="expensesStore.recurring.length"
        flush
        title="Monthly expenses"
        description="These count as an expense every month on their day, until you stop them."
      >
        <div class="s-table-wrap">
          <table class="s-table">
            <thead>
              <tr>
                <th scope="col">Expense</th>
                <th scope="col" class="s-hide-sm">Paid</th>
                <th scope="col" class="s-table__num">Each month</th>
                <th v-if="canEditExpenses || canDeleteExpenses" scope="col">
                  <span class="ds-sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="r in expensesStore.recurring"
                :key="r.id"
                :class="{ 's-pnl__ended': !isRecurringActive(r) }"
              >
                <td>
                  <span class="s-table__primary s-pnl__name">
                    {{ EXPENSE_CATEGORY_LABELS[r.category] }}
                    <SBadge v-if="!isRecurringActive(r)">Stopped</SBadge>
                  </span>
                  <span v-if="r.note" class="s-table__secondary">{{ r.note }}</span>
                </td>
                <td class="s-hide-sm">
                  <span class="s-table__primary">{{ recurringWhen(r) }}</span>
                  <span class="s-table__secondary">{{ recurringSpan(r) }}</span>
                </td>
                <td class="s-table__num">{{ money(r.amount) }}</td>
                <td v-if="canEditExpenses || canDeleteExpenses" class="s-pnl__actions">
                  <template v-if="isRecurringActive(r) && canEditExpenses">
                    <SIconButton
                      :label="`Edit monthly ${EXPENSE_CATEGORY_LABELS[r.category]} expense`"
                      size="sm"
                      @click="openEditRecurring(r)"
                    >
                      <Pencil :size="16" :stroke-width="2" />
                    </SIconButton>
                    <SIconButton
                      :label="`Stop monthly ${EXPENSE_CATEGORY_LABELS[r.category]} expense`"
                      size="sm"
                      @click="confirming = { kind: 'stop', item: r }"
                    >
                      <Pause :size="16" :stroke-width="2" />
                    </SIconButton>
                  </template>
                  <SIconButton
                    v-if="canDeleteExpenses"
                    :label="`Delete monthly ${EXPENSE_CATEGORY_LABELS[r.category]} expense`"
                    size="sm"
                    @click="confirming = { kind: 'delete', item: r }"
                  >
                    <Trash2 :size="16" :stroke-width="2" />
                  </SIconButton>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </SCard>
    </template>

    <ExpenseDialog
      v-model:open="dialogOpen"
      :expense="editing"
      :recurring="editingRecurring"
      :save="saveExpense"
    />

    <SDialog
      :open="!!confirming"
      size="sm"
      role="alertdialog"
      :title="
        confirming?.kind === 'stop' ? 'Stop this monthly expense?' : 'Delete this monthly expense?'
      "
      :description="confirmDescription"
      :dismissible="!confirmBusy"
      @update:open="(v: boolean) => !v && (confirming = null)"
    >
      <p v-if="confirmError" class="s-field__error" role="alert">{{ confirmError }}</p>
      <template #footer>
        <SDialogActions
          :primary-label="confirming?.kind === 'stop' ? 'Stop repeating' : 'Delete from all months'"
          :primary-variant="confirming?.kind === 'stop' ? 'primary' : 'danger'"
          :primary-loading="confirmBusy"
          :cancel-disabled="confirmBusy"
          @cancel="confirming = null"
          @primary="confirmRecurring"
        />
      </template>
    </SDialog>

    <SDialog
      :open="!!deleting"
      size="sm"
      role="alertdialog"
      title="Delete this expense?"
      :description="deleteDescription"
      :dismissible="!removing"
      @update:open="(v: boolean) => !v && (deleting = null)"
    >
      <p v-if="deleteError" class="s-field__error" role="alert">{{ deleteError }}</p>
      <template #footer>
        <SDialogActions
          primary-label="Delete expense"
          primary-variant="danger"
          :primary-loading="removing"
          :cancel-disabled="removing"
          @cancel="deleting = null"
          @primary="confirmDelete"
        />
      </template>
    </SDialog>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import SButton from '~/components/s/SButton.vue'
import SBadge from '~/components/s/SBadge.vue'
import SCard from '~/components/s/SCard.vue'
import SDialog from '~/components/s/SDialog.vue'
import SDialogActions from '~/components/s/SDialogActions.vue'
import SEmptyState from '~/components/s/SEmptyState.vue'
import SIconButton from '~/components/s/SIconButton.vue'
import SPageHeader from '~/components/s/SPageHeader.vue'
import SSelect from '~/components/s/SSelect.vue'
import SSkeleton from '~/components/s/SSkeleton.vue'
import SStat from '~/components/s/SStat.vue'
import HideFiguresToggle from '~/components/shell/HideFiguresToggle.vue'
import PlanGate from '~/components/subscription/PlanGate.vue'
import InlineStorePicker from '~/components/dashboard/InlineStorePicker.vue'
import ExpenseDialog from '~/components/profit-loss/ExpenseDialog.vue'
import ProfitLossTrendChart from '~/components/profit-loss/ProfitLossTrendChart.vue'
import {
  Banknote,
  ChevronLeft,
  ChevronRight,
  Coins,
  Lock,
  Pause,
  Pencil,
  Plus,
  ReceiptText,
  ShoppingBag,
  Store,
  Trash2,
  TriangleAlert,
  Wallet,
} from '~/icons'
import { usePermissions } from '~/composables/usePermissions'
import { usePreferences } from '~/composables/usePreferences'
import { useSubscriptionFeatures } from '~/composables/useSubscriptionFeatures'
import { useBusinessCapabilities } from '~/composables/useBusinessCapabilities'
import { useDashboardPageRefreshRegister } from '~/composables/useDashboardPageRefresh'
import { useAppToast } from '~/composables/useAppToast'
import { useReceiptsStore, receiptsScopeStart, type ReceiptsScope } from '~/stores/receipts'
import { useInventoryStore, type InventoryItem } from '~/stores/inventory'
import { useWriteOffsStore } from '~/stores/writeOffs'
import { useExpensesStore } from '~/stores/expenses'
import { useStoresStore } from '~/stores/stores'
import { EMPTY_CELL } from '~/utils/ui-empty'
import {
  EXPENSE_CATEGORY_LABELS,
  isRecurringActive,
  recurringStopMonth,
  toDayKey,
  toMonthKey,
  type Expense,
  type ExpenseCategory,
  type ExpenseInput,
  type RecurringExpense,
} from '~/types/expenses'
import { buildProfitLoss, percentChange, profitLossBreakdown } from '~/utils/profit-loss'
import {
  MONTH_NAMES,
  PROFIT_LOSS_VIEWS,
  currentPeriod,
  isProfitLossView,
  isRollingView,
  periodHasStarted,
  profitLossPeriodRange,
  stepPeriod,
  type ProfitLossPeriod,
} from '~/utils/profit-loss-period'

definePageMeta({ layout: 'dashboard' })
useHead({ title: 'Earnings report - Storvv' })

const { formatCurrency, preferences } = usePreferences()
const currencySymbol = computed(() => preferences.value.currencySymbol || '₦')
const { canViewProfitAndCost, canRecordExpenses, canEditExpenses, canDeleteExpenses } =
  usePermissions()
const { canUse: canUseSubscriptionFeature } = useSubscriptionFeatures()
const { canManageBranches } = useBusinessCapabilities()
const toast = useAppToast()

const receiptsStore = useReceiptsStore()
const inventoryStore = useInventoryStore()
const writeOffsStore = useWriteOffsStore()
const expensesStore = useExpensesStore()
const storesStore = useStoresStore()

const period = ref<ProfitLossPeriod>(currentPeriod('month'))
const isLoading = ref(true)
const loadError = ref('')
const itemsById = ref<Map<string, InventoryItem>>(new Map())

const needsStoreSelection = computed(() => {
  const msg = (receiptsStore.error || '').toLowerCase()
  return msg.includes('no store selected') || msg.includes('select a store')
})
const ready = computed(
  () =>
    !needsStoreSelection.value &&
    canViewProfitAndCost.value &&
    canUseSubscriptionFeature('analytics')
)

const picksCalendar = computed(() => !isRollingView(period.value.view))
const showMonth = computed(() => period.value.view === 'month' || period.value.view === 'week')
const showWeek = computed(() => period.value.view === 'week')

const yearOptions = computed(() => {
  const nowY = new Date().getFullYear()
  const years = new Set<number>([period.value.year])
  for (let y = nowY; y >= nowY - 6; y--) years.add(y)
  return [...years]
    .sort((a, b) => b - a)
    .map((y) => ({ label: String(y), value: String(y), disabled: y > nowY }))
})

const monthOptions = computed(() =>
  MONTH_NAMES.map((label, month) => ({
    label,
    value: String(month),
    disabled: !periodHasStarted({ ...period.value, view: 'month', month, week: 0 }),
  }))
)

const weekOptions = computed(() => {
  const weeks = profitLossPeriodRange({ ...period.value, view: 'month' }).buckets
  return weeks.map((bucket, week) => ({
    label: bucket.label,
    value: String(week),
    disabled: bucket.start > new Date(),
  }))
})

function clampStarted(next: ProfitLossPeriod): ProfitLossPeriod {
  return periodHasStarted(next) ? next : currentPeriod(next.view)
}

function onViewChange(value: string | number | null | undefined) {
  if (!isProfitLossView(value)) return
  period.value = isRollingView(value)
    ? currentPeriod(value)
    : clampStarted({ ...period.value, view: value })
}

function onYearChange(value: string | number | null | undefined) {
  const year = Number(value)
  if (!Number.isInteger(year)) return
  period.value = clampStarted({ ...period.value, year })
}

function onMonthChange(value: string | number | null | undefined) {
  const month = Number(value)
  if (!Number.isInteger(month)) return
  period.value = clampStarted({ ...period.value, month, week: 0 })
}

function onWeekChange(value: string | number | null | undefined) {
  const week = Number(value)
  if (!Number.isInteger(week)) return
  period.value = clampStarted({ ...period.value, week })
}

function step(direction: 1 | -1) {
  const next = stepPeriod(period.value, direction)
  if (direction > 0 && !periodHasStarted(next)) return
  period.value = next
}

const canStepBack = computed(() => picksCalendar.value)
const canStepForward = computed(
  () => picksCalendar.value && periodHasStarted(stepPeriod(period.value, 1))
)

/** Sales and one-off expenses older than the last 13 months need a full history load. */
const historyScope = computed((): { receipts: ReceiptsScope; expensesSince: Date | null } => {
  const span = profitLossPeriodRange(period.value)
  const windowStart = receiptsScopeStart('year')
  const earliest = span.previous.start < span.start ? span.previous.start : span.start
  if (!windowStart || earliest >= windowStart) {
    return { receipts: 'year', expensesSince: windowStart }
  }
  return { receipts: 'all', expensesSince: null }
})

// ---- Data ----

async function load(force = false) {
  if (!ready.value) {
    isLoading.value = false
    return
  }
  if (receiptsStore.receipts.length === 0) isLoading.value = true
  loadError.value = ''
  try {
    const optional = (task: Promise<unknown>, label: string) =>
      task.catch((error) => console.warn(`Profit & loss: ${label} unavailable`, error))
    await Promise.all([
      receiptsStore.fetchReceipts({ force, scope: historyScope.value.receipts }),
      optional(writeOffsStore.fetchWriteOffs(force), 'stock losses'),
      expensesStore.fetchExpenses(force, historyScope.value.expensesSince),
      optional(
        inventoryStore.fetchFolders({ force }).then(async () => {
          const grouped = await inventoryStore.fetchFolderAvailabilityStats({ force })
          itemsById.value = new Map(
            Object.values(grouped)
              .flat()
              .map((i) => [i.id, i])
          )
        }),
        'products'
      ),
    ])
    if (expensesStore.error) loadError.value = expensesStore.error
  } catch (error) {
    console.error('Profit & loss: load failed', error)
    loadError.value = 'We couldn’t load everything. Some figures may be missing.'
  } finally {
    isLoading.value = false
  }
}

watch(
  [() => storesStore.currentStoreId, ready],
  ([id, ok], [prevId] = [undefined, false]) => {
    if (!id) {
      expensesStore.clearForStoreSwitch()
      return
    }
    if (ok) void load(prevId !== undefined && id !== prevId)
    else isLoading.value = false
  },
  { immediate: true }
)

useDashboardPageRefreshRegister(async () => {
  await load(true)
})

watch(historyScope, (next, prev) => {
  if (!ready.value || !prev) return
  const receiptsWider = next.receipts === 'all' && prev.receipts !== 'all'
  const expensesWider =
    next.expensesSince === null
      ? prev.expensesSince !== null
      : !!prev.expensesSince && next.expensesSince < prev.expensesSince
  if (receiptsWider || expensesWider) void load(false)
})

// ---- Figures ----

const input = computed(() => ({
  receipts: receiptsStore.receipts,
  writeOffs: writeOffsStore.writeOffs,
  expenses: expensesStore.allExpenses,
  itemLookup: (id: string) => itemsById.value.get(id) ?? null,
}))

const range = computed(() => profitLossPeriodRange(period.value))

const statement = computed(() => buildProfitLoss(input.value, range.value.start, range.value.end))

/** The period before, when its sales and expenses are loaded too. */
const previous = computed(() => {
  const prev = range.value.previous
  const windowStart = receiptsScopeStart('year')
  if (historyScope.value.receipts !== 'all' && windowStart && prev.start < windowStart) return null
  return buildProfitLoss(input.value, prev.start, prev.end)
})

const expenseRows = computed(() => {
  const prevByCat = new Map<ExpenseCategory, number>(
    (previous.value?.expenses ?? []).map((l) => [l.category, l.amount])
  )
  const rows = statement.value.expenses.map((l) => ({
    ...l,
    previous: prevByCat.get(l.category) ?? 0,
  }))
  // Categories only in the earlier period still get a row, so the columns add up.
  for (const l of previous.value?.expenses ?? []) {
    if (!rows.some((r) => r.category === l.category)) {
      rows.push({ ...l, amount: 0, count: 0, previous: l.amount })
    }
  }
  return rows
})

/** Oldest first: months of a year, weeks of a month, or days of a week. */
const breakdown = computed(() => profitLossBreakdown(input.value, range.value.buckets))
const breakdownRows = computed(() => [...breakdown.value].reverse())
const breakdownTitle = computed(() => {
  if (range.value.unit === 'Week') return 'Week by week'
  if (range.value.unit === 'Day') return 'Day by day'
  return 'Month by month'
})
const breakdownLabel = computed(() => {
  const rows = breakdown.value
  if (rows.length > 1) return `${rows[0]!.short} – ${rows[rows.length - 1]!.short}`
  return rows[0]?.label ?? range.value.label
})
const trendPoints = computed(() =>
  breakdown.value.map((row) => ({
    label: row.label,
    short: row.short,
    sales: row.sales,
    netProfit: row.netProfit,
  }))
)
const biggestSlice = computed(() =>
  Math.max(1, ...breakdown.value.map((row) => Math.abs(row.netProfit)))
)
function barWidth(value: number) {
  return Math.round((Math.abs(value) / biggestSlice.value) * 100)
}

const expensesInRange = computed(() => {
  const from = toDayKey(range.value.start)
  const to = toDayKey(range.value.end)
  return expensesStore.allExpenses.filter((e) => e.spentOn >= from && e.spentOn < to)
})

const netHint = computed(() => {
  const m = statement.value.netMargin
  if (m === null) return statement.value.netProfit < 0 ? 'A loss, with no sales' : 'No sales yet'
  return `${Math.round(m)}% of sales${statement.value.netProfit < 0 ? ' · a loss' : ''}`
})

const lossesLink = '/dashboard/analytics?tab=losses'

// ---- Formatting ----

function money(value: number) {
  return formatCurrency(value)
}
function minus(value: number) {
  return value > 0 ? `−${formatCurrency(value)}` : formatCurrency(0)
}
function tone(value: number) {
  return value < 0 ? 's-pnl__neg' : ''
}
function marginHint(margin: number | null) {
  return margin === null ? 'No sales' : `${Math.round(margin)}% margin`
}
function delta(now: number, before: number | undefined) {
  if (before === undefined) return undefined
  return percentChange(now, before) ?? undefined
}
function formatDay(day: string) {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y!, m! - 1, d!).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

// ---- Recording expenses ----

const dialogOpen = ref(false)
const editing = ref<Expense | null>(null)
const editingRecurring = ref<RecurringExpense | null>(null)

function openNewExpense() {
  editing.value = null
  editingRecurring.value = null
  dialogOpen.value = true
}
function openEditExpense(e: Expense) {
  editing.value = e
  editingRecurring.value = null
  dialogOpen.value = true
}
function openEditRecurring(r: RecurringExpense) {
  editing.value = null
  editingRecurring.value = r
  dialogOpen.value = true
}

async function saveExpense(value: ExpenseInput, repeat: boolean) {
  if (editingRecurring.value) {
    await expensesStore.updateRecurring(editingRecurring.value.id, value)
    toast.success('Monthly expense updated')
  } else if (editing.value) {
    await expensesStore.update(editing.value.id, value)
    toast.success('Expense updated')
  } else if (repeat) {
    await expensesStore.createRecurring(value)
    toast.success('Monthly expense added')
  } else {
    await expensesStore.create(value)
    toast.success('Expense recorded')
  }
}

// ---- Monthly expenses ----

/** The repeating expense behind a month's row, when it is still running. */
function activeRecurring(id: string) {
  const r = expensesStore.recurring.find((x) => x.id === id)
  return r && isRecurringActive(r) ? r : undefined
}

function monthLabel(month: string) {
  const [y, m] = month.split('-').map(Number) as [number, number]
  return new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })
}
function ordinal(day: number) {
  const rem = day % 100
  if (rem >= 11 && rem <= 13) return `${day}th`
  return `${day}${['th', 'st', 'nd', 'rd'][day % 10] ?? 'th'}`
}
function recurringWhen(r: RecurringExpense) {
  return `On the ${ordinal(r.dayOfMonth)}`
}
function recurringSpan(r: RecurringExpense) {
  const thisMonth = toMonthKey(new Date())
  if (r.startMonth > thisMonth) return `Starts ${monthLabel(r.startMonth)}`
  if (!r.endMonth) return `Since ${monthLabel(r.startMonth)}`
  if (r.endMonth === r.startMonth) return monthLabel(r.startMonth)
  return `${monthLabel(r.startMonth)} – ${monthLabel(r.endMonth)}`
}

const confirming = ref<{ kind: 'stop' | 'delete'; item: RecurringExpense } | null>(null)
const confirmBusy = ref(false)
const confirmError = ref('')
watch(confirming, () => (confirmError.value = ''))

const confirmDescription = computed(() => {
  const c = confirming.value
  if (!c) return ''
  const what = `${EXPENSE_CATEGORY_LABELS[c.item.category]}, ${money(c.item.amount)} a month`
  if (c.kind === 'delete') {
    return `${what}. It will be removed from every month, including months already past, so your earlier profit will change. This can't be undone.`
  }
  const end = recurringStopMonth(c.item)
  return end
    ? `${what}. Months up to ${monthLabel(end)} stay counted; it won't count after that.`
    : `${what}. It hasn't counted in any month yet, so it will simply be removed.`
})

async function confirmRecurring() {
  const c = confirming.value
  if (!c || confirmBusy.value) return
  confirmBusy.value = true
  try {
    if (c.kind === 'stop') {
      await expensesStore.stopRecurring(c.item.id)
      toast.success('Monthly expense stopped')
    } else {
      await expensesStore.removeRecurring(c.item.id)
      toast.success('Monthly expense deleted')
    }
    confirming.value = null
  } catch (err) {
    console.error('[expenses] monthly change failed', err)
    confirmError.value = 'We couldn’t save that change. Check your connection and try again.'
  } finally {
    confirmBusy.value = false
  }
}

const deleting = ref<Expense | null>(null)
const removing = ref(false)
const deleteError = ref('')
const deleteDescription = computed(() => {
  const e = deleting.value
  if (!e) return ''
  return `${EXPENSE_CATEGORY_LABELS[e.category]}, ${money(e.amount)} on ${formatDay(
    e.spentOn
  )}. It will no longer count against your profit. This can't be undone.`
})
watch(deleting, () => (deleteError.value = ''))

async function confirmDelete() {
  const e = deleting.value
  if (!e || removing.value) return
  removing.value = true
  try {
    await expensesStore.remove(e.id)
    toast.success('Expense deleted')
    deleting.value = null
  } catch (err) {
    console.error('[expenses] delete failed', err)
    deleteError.value = 'We couldn’t delete this expense. Check your connection and try again.'
  } finally {
    removing.value = false
  }
}
</script>

<style scoped>
.s-pnl__filters {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--s-space-1);
}

.s-pnl__view {
  min-width: 9.5rem;
}

.s-pnl__year {
  min-width: 5.5rem;
}

.s-pnl__month {
  min-width: 8.5rem;
}

.s-pnl__week {
  min-width: 11rem;
}

.s-pnl__grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: var(--s-space-3);
}

@media (min-width: 1024px) {
  .s-pnl__grid {
    grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
    align-items: start;
  }
}

.s-pnl__table th[scope='row'] {
  font-weight: 400;
  text-align: left;
}

.s-pnl__table th[scope='row'] .s-table__secondary {
  display: block;
}

.s-pnl .s-pnl__table th[scope='row'].s-pnl__indent {
  padding-left: calc(var(--s-space-3) + var(--s-space-2));
}

.s-pnl__subtotal th[scope='row'],
.s-pnl__subtotal td {
  background: color-mix(in srgb, var(--s-fill-2) 32%, transparent);
  font-weight: 600;
}

/* Tables sit flush in their cards: line the first and last columns up with the card title,
   drop the table's own shadow (the card already has one) and round the bottom with the card */
.s-pnl .s-table-wrap {
  border-radius: 0 0 var(--s-radius-lg) var(--s-radius-lg);
  background: transparent;
  box-shadow: none;
}

.s-pnl .s-table :is(th, td):first-child {
  padding-left: var(--s-space-3);
}

.s-pnl .s-table :is(th, td):last-child {
  padding-right: var(--s-space-3);
}

@media (max-width: 639px) {
  .s-pnl .s-table :is(th, td):first-child {
    padding-left: var(--s-space-2);
  }

  .s-pnl .s-table :is(th, td):last-child {
    padding-right: var(--s-space-2);
  }

  .s-pnl .s-pnl__table th[scope='row'].s-pnl__indent {
    padding-left: calc(var(--s-space-2) + var(--s-space-2));
  }
}

/* Column headers read as one quiet band that separates them from the figures below */
.s-pnl .s-table thead th {
  height: 38px;
  background: color-mix(in srgb, var(--s-fill-2) 28%, transparent);
  border-bottom-color: var(--s-border-strong, var(--s-divider));
}

.s-pnl .s-table tbody :is(th, td) {
  height: 46px;
  font-size: 0.8125rem;
  line-height: 1.15rem;
}

/* Slightly roomier figures so the amounts are easy to scan down each column */
.s-pnl .s-table tbody td.s-table__num {
  font-variant-numeric: tabular-nums;
  font-size: 0.84375rem;
}

/* The breakdown and expenses tables read as tidy ledgers: zebra rows + a gentle hover */
.s-pnl .s-pnl__ledger tbody tr:nth-child(even) > :is(th, td) {
  background: color-mix(in srgb, var(--s-fill-2) 16%, transparent);
}

.s-pnl .s-pnl__ledger tbody tr:hover > :is(th, td) {
  background: var(--s-surface-hover);
}

/* Net profit is the number that matters most in the breakdown — give it weight */
.s-pnl .s-pnl__ledger:not(.s-pnl__ledger--expenses) tbody td:last-child {
  font-weight: 600;
}

.s-pnl .s-table tfoot :is(th, td) {
  height: 60px;
}

.s-pnl .s-table tfoot tr:last-child > :first-child {
  border-bottom-left-radius: var(--s-radius-lg);
}

.s-pnl .s-table tfoot tr:last-child > :last-child {
  border-bottom-right-radius: var(--s-radius-lg);
}

.s-pnl__net .s-table__totals-value {
  font-size: 1.125rem;
}

.s-pnl__neg {
  color: var(--s-error);
}

.s-pnl__link {
  color: inherit;
  text-decoration: underline;
  text-decoration-color: var(--s-border-strong, currentColor);
  text-underline-offset: 3px;
}

.s-pnl__facts {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
}

.s-pnl__facts li {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--s-space-2);
  padding: var(--s-space-1-5) 0;
  border-bottom: 1px solid var(--s-divider);
  color: var(--s-text-muted);
  font: var(--s-text-small);
}

.s-pnl__facts li:first-child {
  padding-top: 0;
}

.s-pnl__facts strong {
  color: var(--s-text);
  font-variant-numeric: tabular-nums;
}

.s-pnl__warn {
  display: flex;
  gap: var(--s-space-1);
  align-items: flex-start;
  margin: var(--s-space-3) 0 0;
}

.s-pnl__warn svg {
  flex: none;
  margin-top: 2px;
}

.s-pnl__fine {
  margin: var(--s-space-2) 0 0;
  padding: var(--s-space-1-5) var(--s-space-2);
  border-radius: var(--s-radius-md, 12px);
  background: color-mix(in srgb, var(--s-fill-2) 40%, transparent);
  color: var(--s-text-muted);
  font: var(--s-text-small);
}

.s-pnl__bar {
  display: block;
  height: 3px;
  margin-top: 6px;
  margin-left: auto;
  width: 100%;
  max-width: 88px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--s-fill-2) 60%, transparent);
  overflow: hidden;
}

.s-pnl__bar-fill {
  display: block;
  height: 100%;
  margin-left: auto;
  border-radius: inherit;
  background: var(--s-success);
}

.s-pnl__bar-fill--loss {
  background: var(--s-error);
}

.s-pnl__name {
  display: inline-flex;
  align-items: center;
  gap: var(--s-space-1);
}

.s-pnl__ended :is(td, th) {
  color: var(--s-text-muted);
}

.s-pnl__actions {
  display: flex;
  /* Edit buttons line up down the column even when a row has no delete button */
  justify-content: flex-start;
  gap: var(--s-space-half);
  white-space: nowrap;
}
</style>
