<template>
  <ClientOnly>
    <div class="ds-root s-c">
      <!-- Initial loading -->
      <template v-if="!canViewSales">
        <div class="s-page s-sales">
          <SPageHeader :title="branchPageTitle('Sales')">
            <template #eyebrow>
              <p class="s-page-header__eyebrow">Sales</p>
            </template>
          </SPageHeader>
          <SCard>
            <SEmptyState
              title="You don't have access to sales"
              description="Ask the account owner to give you access to sales."
            >
              <template #icon><Lock :size="24" :stroke-width="1.75" /></template>
            </SEmptyState>
          </SCard>
        </div>
      </template>

      <template v-else-if="isInitialLoading">
        <div class="s-page s-sales" aria-busy="true">
          <SPageHeader :title="branchPageTitle('Sales')">
            <template #eyebrow>
              <p class="s-page-header__eyebrow">Sales</p>
            </template>
          </SPageHeader>
          <div class="s-metrics" aria-hidden="true">
            <div v-for="i in 4" :key="i" class="s-metrics__item">
              <SSkeleton width="64px" height="12px" />
              <SSkeleton width="96px" height="24px" />
            </div>
          </div>
          <SCard flush>
            <ul class="s-list" aria-label="Loading sales">
              <li v-for="i in 8" :key="i" class="s-list__item" aria-hidden="true">
                <div class="s-list__main">
                  <SSkeleton width="40%" height="14px" />
                  <SSkeleton width="25%" height="12px" />
                </div>
                <SSkeleton width="72px" height="14px" />
              </li>
            </ul>
          </SCard>
        </div>
      </template>

      <template v-else>
        <div class="s-page s-sales" data-receipts-page>
          <template v-if="!isEditSalePage">
            <SPageHeader :title="branchPageTitle('Sales')">
              <template #eyebrow>
                <p class="s-page-header__eyebrow">Sales</p>
              </template>
              <template v-if="showLowStockNudge" #middle>
                <LowStockNudge
                  :items="lowStockItems"
                  :inventory-to="inventoryRoutePath"
                  @dismiss="dismissLowStockNudge"
                />
              </template>
              <template #actions>
                <HideFiguresToggle />
                <template v-if="canCreate">
                  <SButton @click="openQuickSaleModal">
                    <template #leading
                      ><QrCode :size="16" :stroke-width="1.75" aria-hidden="true"
                    /></template>
                    Quick sale
                  </SButton>
                  <SButton variant="primary" @click="openCreateReceiptModal">
                    <template #leading
                      ><Plus :size="16" :stroke-width="2" aria-hidden="true"
                    /></template>
                    New sale
                  </SButton>
                </template>
              </template>
            </SPageHeader>

            <OfflineSalesCard
              @recorded="receiptsStore.fetchReceipts({ force: true, scope: 'all' })"
            />

            <dl v-if="!receiptsStore.loading" class="s-metrics" aria-label="Sales summary">
              <div
                v-for="metric in receiptsHeaderMetrics"
                :key="metric.key"
                class="s-metrics__item"
              >
                <dt class="s-metrics__label">{{ metric.label }}</dt>
                <dd
                  class="s-metrics__value"
                  :class="metric.tone && `s-metrics__value--${metric.tone}`"
                >
                  {{ metric.value }}
                </dd>
              </div>
            </dl>

            <div class="s-table-card s-dept-table">
              <div class="s-table-card__head s-table-card__head--onebar">
                <!-- Bulk selection takes over the bar while sales are ticked -->
                <div
                  v-if="
                    activeTab === 'receipts' &&
                    canSelectReceipts &&
                    selectedReceiptsForBulk.length > 0
                  "
                  class="s-toolbar s-toolbar--selection"
                  role="region"
                  aria-label="Bulk actions"
                >
                  <SCheckbox
                    :model-value="allReceiptsOnPageSelected"
                    :label="`${selectedReceiptsForBulk.length} selected`"
                    @update:model-value="toggleSelectAllReceipts"
                  />
                  <div class="s-toolbar__end">
                    <SButton variant="ghost" size="sm" @click="selectedReceiptsForBulk = []"
                      >Clear</SButton
                    >
                    <SButton
                      variant="secondary"
                      size="sm"
                      :loading="exportingSelectedReceipts"
                      @click="exportSelectedReceipts"
                    >
                      <template #leading
                        ><Download :size="14" :stroke-width="2" aria-hidden="true"
                      /></template>
                      Export
                    </SButton>
                    <SButton
                      v-if="canDeleteReceipts"
                      variant="danger"
                      size="sm"
                      @click="openBulkDeleteReceiptsModal"
                    >
                      <template #leading
                        ><Trash2 :size="14" :stroke-width="2" aria-hidden="true"
                      /></template>
                      Delete
                    </SButton>
                  </div>
                </div>

                <template v-else>
                  <!-- Primary navigation + quick filters, one tap each -->
                  <div class="s-quickviews" role="group" aria-label="Sales views">
                    <button
                      v-for="view in receiptQuickViews"
                      :key="view.key"
                      type="button"
                      class="s-quickview"
                      :class="{ 's-quickview--active': activeReceiptQuickViewKey === view.key }"
                      :aria-pressed="activeReceiptQuickViewKey === view.key"
                      @click="applyReceiptQuickView(view)"
                    >
                      {{ view.label }}
                    </button>
                  </div>

                  <div v-if="activeTab === 'receipts' && !receiptsStore.loading" class="s-toolbar">
                    <SSearch
                      v-model="searchQuery"
                      class="s-toolbar__search"
                      placeholder="Search sales"
                      label="Search by sale number, item, customer, amount, payment, status or date"
                    />
                    <div class="s-toolbar__filter">
                      <SSelect
                        v-model="dateFilter"
                        :options="receiptDateFilterSelectOptions"
                        aria-label="Date range"
                      />
                    </div>
                  </div>
                  <div
                    v-else-if="activeTab === 'outstanding' && !receiptsStore.loading"
                    class="s-toolbar"
                  >
                    <SSearch
                      v-model="outstandingSearchQuery"
                      class="s-toolbar__search"
                      placeholder="Search by any detail"
                    />
                  </div>
                </template>
              </div>

              <!-- Sales -->
              <section v-if="activeTab === 'receipts'" class="s-sales__section" aria-label="Sales">
                <SCard v-if="receiptsStore.loading" flush aria-busy="true">
                  <ul class="s-list" aria-label="Loading sales">
                    <li v-for="i in 8" :key="i" class="s-list__item" aria-hidden="true">
                      <div class="s-list__main">
                        <SSkeleton width="40%" height="14px" />
                        <SSkeleton width="25%" height="12px" />
                      </div>
                      <SSkeleton width="72px" height="14px" />
                    </li>
                  </ul>
                </SCard>

                <SCard v-else-if="sortedFilteredReceipts.length === 0">
                  <SEmptyState
                    illustrated
                    :title="hasReceiptFilters ? 'No sales found' : 'Your sales will show up here'"
                    :description="
                      hasReceiptFilters
                        ? 'Nothing matches those filters yet. Try clearing them to see every sale.'
                        : 'Record your first sale and watch your revenue, payments and best-sellers build up here.'
                    "
                  >
                    <template #icon>
                      <SearchX v-if="hasReceiptFilters" :size="24" :stroke-width="1.75" />
                      <ReceiptText v-else :size="24" :stroke-width="1.75" />
                    </template>
                    <template v-if="hasReceiptFilters || canCreate" #actions>
                      <SButton v-if="hasReceiptFilters" @click="clearReceiptFilters"
                        >Clear filters</SButton
                      >
                      <SButton v-else variant="primary" @click="openCreateReceiptModal">
                        <template #leading
                          ><Plus :size="16" :stroke-width="2" aria-hidden="true"
                        /></template>
                        New sale
                      </SButton>
                    </template>
                  </SEmptyState>
                </SCard>

                <template v-else>
                  <!-- Phone: one row per sale -->
                  <SCard flush class="s-only-sm">
                    <ul class="s-list">
                      <li v-for="receipt in paginatedReceipts" :key="receipt.id">
                        <div
                          :data-receipt-row="receipt.id"
                          class="s-list__item"
                          :class="{ 's-list__item--flash': flashReceiptId === receipt.id }"
                        >
                          <SCheckbox
                            v-if="canSelectReceipts"
                            :model-value="isReceiptSelected(receipt)"
                            :aria-label="`Select sale ${receipt.receiptNumber}`"
                            @update:model-value="
                              (checked) => toggleReceiptSelection(receipt, checked)
                            "
                          />
                          <button
                            type="button"
                            class="s-list__main s-list__hit"
                            @click="handleViewReceipt(receipt)"
                          >
                            <span
                              class="s-list__primary"
                              :class="{ 's-walk-in': isWalkInCustomer(receipt.customerName) }"
                              >{{
                                isWalkInCustomer(receipt.customerName)
                                  ? 'Walk-in'
                                  : receipt.customerName
                              }}</span
                            >
                            <span class="s-list__secondary">
                              {{ formatSaleWhen(receipt.date).label }} · #{{
                                receipt.receiptNumber
                              }}
                              <template v-if="receipt.edited"> · Edited</template>
                            </span>
                          </button>
                          <div class="s-list__end">
                            <span
                              class="s-list__value"
                              :class="{ 's-amount--void': receipt.status === 'refunded' }"
                              >{{ formatCurrency(receiptSaleTotal(receipt)) }}</span
                            >
                            >
                            <SBadge
                              v-if="receipt.status !== 'completed'"
                              :tone="getReceiptDisplayStatus(receipt).tone"
                            >
                              {{ getReceiptDisplayStatus(receipt).label }}
                            </SBadge>
                          </div>
                          <SIconButton
                            label="Sale actions"
                            size="sm"
                            :data-receipt-actions-anchor="receipt.id"
                            aria-haspopup="menu"
                            :aria-expanded="openReceiptMenuId === receipt.id"
                            @click="toggleReceiptMenu(receipt.id)"
                          >
                            <EllipsisVertical :size="16" :stroke-width="2" aria-hidden="true" />
                          </SIconButton>
                        </div>
                      </li>
                    </ul>
                  </SCard>

                  <!-- Tablet and desktop: table -->
                  <div class="s-table-wrap s-hide-sm">
                    <table class="s-table">
                      <thead>
                        <tr>
                          <th v-if="canSelectReceipts" scope="col" class="s-table__check">
                            <SCheckbox
                              :model-value="allReceiptsOnPageSelected"
                              aria-label="Select all sales on this page"
                              @update:model-value="toggleSelectAllReceipts"
                            />
                          </th>
                          <th
                            v-for="column in visibleReceiptColumns"
                            :key="column.key"
                            scope="col"
                            :class="column.class"
                            :aria-sort="ariaSort(column.key)"
                          >
                            <SSortHeader
                              :label="column.label"
                              :direction="sortDirection(column.key)"
                              :align="column.align"
                              @sort="toggleSort(column.key)"
                            />
                          </th>
                          <th scope="col" class="s-table__actions">
                            <span class="ds-sr-only">Actions</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr
                          v-for="receipt in paginatedReceipts"
                          :key="receipt.id"
                          :data-receipt-row="receipt.id"
                          class="s-table__row--interactive"
                          :class="{
                            's-table__row--flash': flashReceiptId === receipt.id,
                            's-table__row--selected': isReceiptSelected(receipt),
                          }"
                          tabindex="0"
                          @click="handleViewReceipt(receipt)"
                          @keydown.enter.self="handleViewReceipt(receipt)"
                        >
                          <td v-if="canSelectReceipts" class="s-table__check" @click.stop>
                            <SCheckbox
                              :model-value="isReceiptSelected(receipt)"
                              :aria-label="`Select sale ${receipt.receiptNumber}`"
                              @update:model-value="
                                (checked) => toggleReceiptSelection(receipt, checked)
                              "
                            />
                          </td>
                          <td>
                            <span class="s-table__inline">
                              <!-- The number copies itself: no separate copy button taking width -->
                              <button
                                type="button"
                                class="s-sale-no"
                                title="Copy sale number"
                                :aria-label="`Copy sale number ${receipt.receiptNumber}`"
                                @click.stop="copyReceiptNumber(receipt.receiptNumber)"
                                @keydown.enter.stop
                              >
                                {{ receipt.receiptNumber }}
                              </button>
                              <SBadge v-if="receipt.isSwapIn" tone="info" size="sm">Swap</SBadge>
                              <span
                                v-if="receipt.edited"
                                class="s-sale-edited"
                                role="img"
                                :aria-label="editedTitle(receipt)"
                                :title="editedTitle(receipt)"
                              >
                                <PencilLine :size="12" :stroke-width="2" aria-hidden="true" />
                              </span>
                            </span>
                          </td>
                          <td class="s-hide-lg s-table__muted">
                            <span
                              v-if="summarizeSaleItems(receipt.items).first"
                              class="s-items-cell"
                            >
                              <span class="s-table__clip">{{
                                summarizeSaleItems(receipt.items).first
                              }}</span>
                              <span
                                v-if="summarizeSaleItems(receipt.items).more"
                                class="s-items-cell__more"
                                :title="getReceiptLineItemsPreview(receipt)"
                                >+{{ summarizeSaleItems(receipt.items).more }} more</span
                              >
                            </span>
                            <template v-else>{{ EMPTY_CELL }}</template>
                          </td>
                          <td
                            class="s-table__num s-dept-table__money"
                            :class="{ 's-amount--void': receipt.status === 'refunded' }"
                            :title="
                              receipt.status === 'refunded' ? 'Refunded: not counted' : undefined
                            "
                          >
                            {{ formatCurrency(receiptSaleTotal(receipt)) }}
                          </td>
                          <td>
                            <span
                              v-if="isWalkInCustomer(receipt.customerName)"
                              class="s-team__cell"
                            >
                              <SCustomerAvatar walk-in />
                              <span class="s-walk-in">Walk-in</span>
                            </span>
                            <span v-else class="s-team__cell">
                              <SCustomerAvatar :name="receipt.customerName" />
                              <span class="s-table__primary s-table__clip">{{
                                receipt.customerName
                              }}</span>
                            </span>
                          </td>
                          <td class="s-hide-lg s-table__muted">
                            <PaymentMethodLabel :method="receipt.paymentMethod" />
                          </td>
                          <td>
                            <SBadge :tone="getReceiptDisplayStatus(receipt).tone" dot>
                              {{ getReceiptDisplayStatus(receipt).label }}
                            </SBadge>
                          </td>
                          <td
                            class="s-hide-md s-table__muted s-table__nowrap"
                            :title="formatSaleWhen(receipt.date).title"
                          >
                            {{ formatSaleWhen(receipt.date).label }}
                          </td>
                          <td v-if="showCreatedByColumn" class="s-hide-lg">
                            <span class="s-dept-table__manager">
                              <SAvatar :name="sellerName(receipt)" size="sm" />
                              <span class="s-table__clip">{{ sellerName(receipt) }}</span>
                            </span>
                          </td>
                          <td class="s-table__actions" @click.stop>
                            <SIconButton
                              label="Sale actions"
                              size="sm"
                              :data-receipt-actions-anchor="receipt.id"
                              aria-haspopup="menu"
                              :aria-expanded="openReceiptMenuId === receipt.id"
                              @click="toggleReceiptMenu(receipt.id)"
                            >
                              <EllipsisVertical :size="16" :stroke-width="2" aria-hidden="true" />
                            </SIconButton>
                          </td>
                        </tr>
                      </tbody>
                      <!-- What everything matching the filters adds up to (not just this page) -->
                      <tfoot v-if="canViewFinancials" class="s-table__totals" @click.stop>
                        <tr>
                          <td v-if="canSelectReceipts" class="s-table__check" />
                          <td
                            v-for="column in visibleReceiptColumns"
                            :key="column.key"
                            :class="column.class"
                          >
                            <template v-if="column.key === 'receiptNumber'">
                              <span class="s-table__totals-label">
                                {{ filteredReceiptTotals.count }}
                                {{ filteredReceiptTotals.count === 1 ? 'sale' : 'sales' }}
                              </span>
                            </template>
                            <template v-else-if="column.key === 'customerName'">
                              <span class="s-table__totals-note">
                                <button
                                  v-if="filteredReceiptTotals.outstanding > 0"
                                  type="button"
                                  class="s-table__totals-link"
                                  @click="activeTab = 'outstanding'"
                                >
                                  {{ formatCurrency(filteredReceiptTotals.outstanding) }}
                                  outstanding
                                </button>
                                <template
                                  v-if="
                                    filteredReceiptTotals.outstanding > 0 &&
                                    filteredReceiptTotals.refunded > 0
                                  "
                                >
                                  ·
                                </template>
                                <template v-if="filteredReceiptTotals.refunded > 0">
                                  {{ formatCurrency(filteredReceiptTotals.refunded) }} refunded
                                </template>
                              </span>
                            </template>
                            <template v-else-if="column.key === 'total'">
                              <span class="s-table__totals-value">{{
                                formatCurrency(filteredReceiptTotals.total)
                              }}</span>
                            </template>
                          </td>
                          <td class="s-table__actions" />
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  <SPagination
                    :current-page="currentPage"
                    v-model:page-size="itemsPerPage"
                    :page-size-options="pageSizeOptions"
                    :total="sortedFilteredReceipts.length"
                    label="Sales pagination"
                    @page-change="handlePageChange"
                  />
                </template>
              </section>

              <!-- Outstanding (balance due) -->
              <section
                v-else-if="activeTab === 'outstanding'"
                class="s-sales__section"
                aria-label="Outstanding"
              >
                <SCard v-if="receiptsStore.loading" flush aria-busy="true">
                  <ul class="s-list" aria-label="Loading outstanding payments">
                    <li v-for="i in 6" :key="i" class="s-list__item" aria-hidden="true">
                      <div class="s-list__main">
                        <SSkeleton width="40%" height="14px" />
                        <SSkeleton width="25%" height="12px" />
                      </div>
                      <SSkeleton width="72px" height="14px" />
                    </li>
                  </ul>
                </SCard>

                <SCard v-else-if="filteredOutstandingReceipts.length === 0">
                  <SEmptyState
                    illustrated
                    title="You're all paid up"
                    description="No balances owing right now. Sales recorded with a balance due will appear here until they're settled."
                  >
                    <template #icon><CircleCheck :size="24" :stroke-width="1.75" /></template>
                  </SEmptyState>
                </SCard>

                <div v-else class="s-table-wrap">
                  <table class="s-table">
                    <thead>
                      <tr>
                        <th scope="col" class="s-hide-sm">Sale</th>
                        <th scope="col">Customer</th>
                        <th scope="col" class="s-hide-md">Items</th>
                        <th scope="col" class="s-table__num s-hide-sm">Total</th>
                        <th scope="col" class="s-table__num s-hide-sm">Paid</th>
                        <th scope="col" class="s-table__num">Balance</th>
                        <th scope="col"><span class="ds-sr-only">Actions</span></th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr
                        v-for="row in filteredOutstandingReceipts"
                        :key="row.id"
                        class="s-table__row--interactive"
                        tabindex="0"
                        @click="viewOutstandingReceipt(row)"
                        @keydown.enter.self="viewOutstandingReceipt(row)"
                      >
                        <td class="s-hide-sm">
                          <span class="s-sale-no">{{ row.receiptNumber }}</span>
                          <span
                            class="s-table__secondary"
                            :title="formatSaleWhen(row.date).title"
                            >{{ formatSaleWhen(row.date).label }}</span
                          >
                        </td>
                        <td>
                          <span v-if="isWalkInCustomer(row.customerName)" class="s-walk-in"
                            >Walk-in</span
                          >
                          <span v-else class="s-table__primary">{{ row.customerName }}</span>
                          <span
                            v-if="row.customerPhone || row.customerEmail"
                            class="s-table__secondary"
                          >
                            {{
                              row.customerPhone ? maskPhone(row.customerPhone) : row.customerEmail
                            }}
                          </span>
                        </td>
                        <td class="s-hide-md">
                          <span v-if="summarizeSaleItems(row.items).first" class="s-items-cell">
                            <span class="s-table__secondary s-table__clip">{{
                              summarizeSaleItems(row.items).first
                            }}</span>
                            <span
                              v-if="summarizeSaleItems(row.items).more"
                              class="s-items-cell__more"
                              :title="getReceiptLineItemsPreview(row)"
                              >+{{ summarizeSaleItems(row.items).more }} more</span
                            >
                          </span>
                          <span v-else class="s-table__secondary">{{ EMPTY_CELL }}</span>
                        </td>
                        <td class="s-table__num s-hide-sm">
                          {{ formatCurrency(receiptSaleTotal(row)) }}
                        </td>
                        <td class="s-table__num s-hide-sm">
                          {{ formatCurrency(outstandingAmountPaid(row)) }}
                        </td>
                        <td class="s-table__num s-table__warning">
                          <span class="s-table__primary">{{
                            formatCurrency(outstandingBalanceDue(row))
                          }}</span>
                        </td>
                        <td @click.stop>
                          <div class="s-table__row-actions">
                            <SButton size="sm" variant="primary" @click="openRecordPayment(row)">
                              Record payment
                            </SButton>
                            <SButton
                              v-if="canEditReceipts"
                              size="sm"
                              variant="ghost"
                              class="s-hide-sm"
                              @click="cancelOutstandingReceipt(row)"
                            >
                              Cancel sale
                            </SButton>
                          </div>
                        </td>
                      </tr>
                    </tbody>
                    <tfoot class="s-table__totals">
                      <tr>
                        <td class="s-hide-sm" />
                        <td>
                          <span class="s-table__totals-label">
                            {{ filteredOutstandingReceipts.length }}
                            {{
                              filteredOutstandingReceipts.length === 1
                                ? 'open balance'
                                : 'open balances'
                            }}
                          </span>
                        </td>
                        <td class="s-hide-md" />
                        <td class="s-table__num s-hide-sm">
                          {{ formatCurrency(outstandingTotals.total) }}
                        </td>
                        <td class="s-table__num s-hide-sm">
                          {{ formatCurrency(outstandingTotals.paid) }}
                        </td>
                        <td class="s-table__num s-table__warning">
                          <span class="s-table__totals-value">{{
                            formatCurrency(outstandingTotals.due)
                          }}</span>
                        </td>
                        <td />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </section>
            </div>
          </template>
          <CreateReceiptModal
            v-model="showCreateReceiptModal"
            @receipt-created="handleReceiptCreated"
          />
          <QuickSaleModal v-model="showQuickSaleModal" @sale-completed="handleQuickSaleCompleted" />
          <ViewReceiptModal v-model="showViewReceiptModal" :receipt="selectedReceipt" />
          <ReceiptDetailsDrawer
            v-model="showReceiptDetailsDrawer"
            :receipt="selectedReceipt"
            @preview="previewReceiptFromDrawer"
            @print="previewReceiptFromDrawer"
            @record-payment="recordPaymentFromDrawer"
            @cancel="cancelFromDrawer"
            @refund="refundFromDrawer"
            @edit="editFromDrawer"
            @correct-price="correctPriceFromDrawer"
            @withdraw="withdrawFromDrawer"
          />
          <EditReceiptModal
            :variant="isEditSalePage ? 'page' : 'drawer'"
            :back="{ to: editSaleBack, label: 'Sales' }"
            v-model="showEditReceiptModal"
            :receipt="selectedReceipt"
            @edited="handleReceiptEdited"
          />
          <CorrectPriceModal
            v-model="showCorrectPriceModal"
            :receipt="selectedReceipt"
            @corrected="handleReceiptEdited"
          />
          <WithdrawSaleModal
            v-model="showWithdrawSaleModal"
            :receipt="selectedReceipt"
            @withdrawn="handleReceiptEdited"
          />
          <SDialog
            :open="showCancelConfirm"
            :title="cancelTarget ? `Cancel ${cancelTarget.receiptNumber}?` : 'Cancel order?'"
            description="The items it was holding go back into stock and the balance is cleared. This can’t be undone."
            size="sm"
            role="alertdialog"
            :dismissible="!cancelling"
            @update:open="(v: boolean) => { if (!v) closeCancelConfirm() }"
          >
            <template v-if="cancelNeedsReason" #default>
              <STextarea
                v-model="cancelReason"
                label="Reason for cancelling"
                placeholder="Why is this order being cancelled?"
                :rows="3"
                required
              />
            </template>
            <template #footer>
              <SButton :disabled="cancelling" data-autofocus @click="closeCancelConfirm">
                Keep order
              </SButton>
              <SButton variant="danger" :loading="cancelling" @click="confirmCancelOutstanding">
                Cancel &amp; release stock
              </SButton>
            </template>
          </SDialog>
          <ReturnReceiptModal
            v-model="showReturnReceiptModal"
            :receipt="selectedReceipt"
            @returned="handleReceiptReturned"
          />
          <BulkDeleteConfirmModal
            v-model="showBulkDeleteReceiptsModal"
            v-model:confirmed="bulkDeleteReceiptsConfirmed"
            title="Delete selected sales"
            entity-label="sale"
            :count="selectedReceiptsForBulk.length"
            :item-names="
              selectedReceiptsForBulk.map((r) => r.receiptNumber || r.customerName || r.id)
            "
            warning="This permanently deletes the selected sales. Associated customer balances may be affected. This cannot be undone."
            confirm-label="I understand these sales will be permanently deleted."
            :loading="isBulkDeletingReceipts"
            @update:model-value="
              (v) => {
                if (!v) bulkDeleteReceiptsConfirmed = false
              }
            "
            @confirm="handleConfirmBulkDeleteReceipts"
          />
          <DeleteReceiptModal
            v-model="showDeleteReceiptModal"
            :receipt="selectedReceipt"
            @confirmDelete="handleReceiptConfirmDelete"
          />
          <ReceiptTimelineModal v-model="showTimelineModal" :receipt="selectedReceipt" />
        </div>
      </template>
    </div>
    <template #fallback>
      <div class="ds-root s-c s-sales s-sales--fallback" role="status">
        <SSpinner :size="24" />
        <span class="ds-sr-only">Loading sales</span>
      </div>
    </template>
  </ClientOnly>

  <!-- Receipt actions (teleported; not clipped by table/card overflow) -->
  <SMenu
    ref="receiptMenuPanelRef"
    :open="Boolean(openReceiptMenuId && receiptForOpenMenu && receiptMenuFixedStyle)"
    :style="receiptMenuFixedStyle"
    menu-id="receipt"
    label="Sale actions"
    @close="closeReceiptMenu"
  >
    <SMenuItem label="View sale" :icon="Eye" @select="runReceiptMenuAction(handleViewReceipt)" />
    <SMenuItem
      label="History"
      :icon="History"
      @select="runReceiptMenuAction(handleViewReceiptTimeline)"
    />
    <SMenuItem
      label="Share on WhatsApp"
      :icon="MessageCircle"
      @select="runReceiptMenuAction(handleShareReceiptOnWhatsApp)"
    />
    <SMenuItem
      v-if="canEditSaleDetails"
      label="Edit sale"
      :icon="PencilSquareIcon"
      @select="runReceiptMenuAction(handleEditReceipt)"
    />
    <SMenuItem
      v-if="receiptForOpenMenu && canOfferCorrectPrice(receiptForOpenMenu)"
      label="Correct price"
      :icon="Tag"
      @select="runReceiptMenuAction(handleCorrectPrice)"
    />
    <SMenuItem
      v-if="receiptForOpenMenu && canOfferWithdraw(receiptForOpenMenu)"
      label="Withdraw sale"
      :icon="PackageCheck"
      @select="runReceiptMenuAction(handleWithdrawSale)"
    />
    <SMenuItem
      v-if="receiptForOpenMenu?.status === 'completed' && canEditReceipts"
      label="Refund"
      :icon="Undo2"
      @select="runReceiptMenuAction(handleRefundReceipt)"
    />
    <SMenuItem
      v-if="canDeleteReceipts"
      label="Delete"
      :icon="Trash2"
      danger
      @select="runReceiptMenuAction(handleDeleteReceipt)"
    />
  </SMenu>

  <BalanceDuePaymentModal
    v-model="showBalancePaymentModal"
    :receipt="balancePaymentReceipt"
    @completed="onBalancePaymentCompleted"
  />
</template>

<script setup lang="ts">
import { useTablePageSize } from '~/composables/useTablePageSize'
import BulkDeleteConfirmModal from '~/components/dashboard/BulkDeleteConfirmModal.vue'
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
import { PencilSquareIcon, ChevronRightIcon } from '~/utils/app-icons'
import {
  CircleCheck,
  Download,
  PencilLine,
  EllipsisVertical,
  Eye,
  History,
  PackageCheck,
  Lock,
  MessageCircle,
  Plus,
  QrCode,
  ReceiptText,
  SearchX,
  Tag,
  Trash2,
  Undo2,
} from '~/icons'
import SAvatar from '~/components/s/SAvatar.vue'
import SCustomerAvatar from '~/components/s/SCustomerAvatar.vue'
import SBadge from '~/components/s/SBadge.vue'
import SButton from '~/components/s/SButton.vue'
import SCard from '~/components/s/SCard.vue'
import SCheckbox from '~/components/s/SCheckbox.vue'
import SEmptyState from '~/components/s/SEmptyState.vue'
import SIconButton from '~/components/s/SIconButton.vue'
import SMenu from '~/components/s/SMenu.vue'
import SMenuItem from '~/components/s/SMenuItem.vue'
import SPageHeader from '~/components/s/SPageHeader.vue'
import HideFiguresToggle from '~/components/shell/HideFiguresToggle.vue'
import SPagination from '~/components/s/SPagination.vue'
import SSearch from '~/components/s/SSearch.vue'
import SSelect from '~/components/s/SSelect.vue'
import SSkeleton from '~/components/s/SSkeleton.vue'
import SSortHeader from '~/components/s/SSortHeader.vue'
import SSpinner from '~/components/s/SSpinner.vue'
// @ts-ignore
import CreateReceiptModal from '~/components/receipts/CreateReceiptModal.vue'
// @ts-ignore
import QuickSaleModal from '~/components/receipts/QuickSaleModal.vue'
// @ts-ignore
import ViewReceiptModal from '~/components/receipts/ViewReceiptModal.vue'
import ReceiptDetailsDrawer from '~/components/receipts/ReceiptDetailsDrawer.vue'
import OfflineSalesCard from '~/components/receipts/OfflineSalesCard.vue'
import LowStockNudge from '~/components/inventory/LowStockNudge.vue'
import { useLowStockItems } from '~/composables/useLowStockItems'
import { summarizeDaySales } from '~/utils/day-sales-summary'
import { getReceiptDisplayStatus } from '~/utils/receipt-status'
// @ts-ignore
import ReturnReceiptModal from '~/components/receipts/ReturnReceiptModal.vue'
import EditReceiptModal from '~/components/receipts/EditReceiptModal.vue'
import CorrectPriceModal from '~/components/receipts/CorrectPriceModal.vue'
import WithdrawSaleModal from '~/components/receipts/WithdrawSaleModal.vue'
import { saleAllowsPriceCorrection, saleAllowsWithdrawal } from '~/utils/sale-corrections'
import { isDemoModeActive } from '~/utils/demo-mode'
import { syncStockLoanSales } from '~/composables/useStockLoanSalesSync'
// @ts-ignore
import DeleteReceiptModal from '~/components/receipts/DeleteReceiptModal.vue'
// @ts-ignore
import ReceiptTimelineModal from '~/components/receipts/ReceiptTimelineModal.vue'
import { useReceiptsStore, type Receipt } from '~/stores/receipts'
import { useRecentItems } from '~/composables/useRecentItems'
import { useAuthStore } from '~/stores/auth'
import { useStoresStore } from '~/stores/stores'
import { usePermissions } from '~/composables/usePermissions'
import { useUser } from '~/composables/useUser'
import { useFirestore } from '~/composables/useFirestore'
import { useStaffStore } from '~/stores/staff'
import { collection, query, where, getDocs, doc, getDoc } from 'firebase/firestore'
import { useCopy } from '~/composables/useCopy'
import { usePreferences } from '~/composables/usePreferences'
import { useAppToast } from '~/composables/useAppToast'
import {
  getVisibleMenuAnchorElement,
  computeFixedAnchoredMenuStyle,
  isInsideAnchoredMenu,
} from '~/utils/menuAnchor'
import { EMPTY_CELL } from '~/utils/ui-empty'
import BalanceDuePaymentModal from '~/components/receipts/BalanceDuePaymentModal.vue'
import { isV2Sale } from '~/utils/payments-v2-tenders'
import { useDashboardPageRefreshRegister } from '~/composables/useDashboardPageRefresh'
import { receiptAmountPaid, receiptBalanceDue, receiptSaleTotal } from '~/utils/receipt-balance'
import { formatSaleWhen, isWalkInCustomer, summarizeSaleItems } from '~/utils/sale-display'
import { shareReceiptOnWhatsApp } from '~/utils/receipt-whatsapp-share'
import PaymentMethodLabel from '~/components/receipts/PaymentMethodLabel.vue'
import { maskPhone } from '~/utils/mask-phone'
import { useSensitiveAction } from '~/composables/useSensitiveAction'

definePageMeta({
  layout: 'dashboard',
  ssr: false,
})

useHead({
  title: 'Sales - Storvv',
})

const receiptsStore = useReceiptsStore()
const storesStore = useStoresStore()
const toast = useAppToast()
const { confirm: confirmSensitive } = useSensitiveAction()
const paymentsV2 = usePaymentsV2()
onMounted(() => void paymentsV2.loadAccess())
// Loans marked sold before sales were recorded get theirs now; the live list picks them up.
watch(
  () => storesStore.currentStoreId,
  (storeId) => void syncStockLoanSales(storeId),
  { immediate: true }
)
const authStore = useAuthStore()
const {
  canManage,
  canCreate,
  canEditReceipts,
  canEditSaleDetails,
  canDeleteReceipts,
  canViewFinancials,
  can,
  isStaff,
} = usePermissions()
const { getUserDocument } = useUser()
const { getFirestoreInstance } = useFirestore()
const staffStore = useStaffStore()
const { copyToClipboard } = useCopy()
const userStore = useUserStore()

// Copy functions
const copyReceiptNumber = (receiptNumber: string) => {
  copyToClipboard(receiptNumber, 'Receipt number')
}

const copyCustomerId = (customerId: string) => {
  copyToClipboard(customerId, 'Customer ID')
}

// Store creator names by UID
const creatorNames = ref<Record<string, string>>({})
const loadingCreators = ref(false)

// Tab management
const route = useRoute()
const router = useRouter()

// Low-stock nudge: a dismissible strip surfacing items that are running low, with a
// shortcut to Inventory. Dismissal is per-session so it comes back next visit (or once
// the shop restocks and the list changes).
const { lowStockItems, loadLowStock } = useLowStockItems()
const lowStockDismissed = ref(false)
const inventoryRoutePath = computed(() =>
  route.path.startsWith('/demo/') ? '/demo/dashboard/inventory' : '/dashboard/inventory'
)
const showLowStockNudge = computed(
  () => !lowStockDismissed.value && !receiptsStore.loading && lowStockItems.value.length > 0
)
function dismissLowStockNudge() {
  lowStockDismissed.value = true
  if (import.meta.client) sessionStorage.setItem('storvv:lowstock-nudge-dismissed', '1')
}

const highlightFromRoute = computed(() => {
  // `receipt` is what global search links to (`/dashboard/receipts?receipt=<id>`);
  // `highlight` is used internally (e.g. after undo/balance-payment actions).
  for (const key of ['receipt', 'highlight'] as const) {
    const raw = route.query[key]
    if (typeof raw === 'string' && raw.length > 0) return raw
    if (Array.isArray(raw) && typeof raw[0] === 'string') return raw[0]
  }
  return null
})

const flashReceiptId = ref<string | null>(null)
let receiptHighlightClearTimer: ReturnType<typeof setTimeout> | null = null

function clearReceiptHighlightTimer() {
  if (receiptHighlightClearTimer) {
    clearTimeout(receiptHighlightClearTimer)
    receiptHighlightClearTimer = null
  }
}

function stripHighlightQuery() {
  const hasReceipt = route.query.receipt != null && route.query.receipt !== ''
  const hasHighlight = route.query.highlight != null && route.query.highlight !== ''
  if (!hasReceipt && !hasHighlight) return
  const q = { ...route.query }
  delete q.receipt
  delete q.highlight
  delete q.open
  void router.replace({ query: q })
}

/** From a warranty search: show the receipt itself, which may be older than the sales loaded. */
let openingReceiptId = ''
async function openReceiptFromRoute(receiptId: string) {
  if (openingReceiptId === receiptId) return
  openingReceiptId = receiptId
  // On first load the watcher below runs before the rest of this page is set up.
  await nextTick()
  try {
    const receipt =
      receiptsStore.receipts.find((r) => r.id === receiptId) ??
      (await receiptsStore.fetchReceipt(receiptId))
    if (receipt) previewReceiptFromDrawer(receipt)
  } catch {
    toast.error("We couldn't open that receipt. Check your connection and try again.")
  } finally {
    stripHighlightQuery()
    openingReceiptId = ''
  }
}

function applyReceiptHighlight(receiptId: string) {
  clearReceiptHighlightTimer()
  flashReceiptId.value = receiptId
  if (import.meta.client) {
    const scrollToRow = () => {
      const el = getVisibleMenuAnchorElement('data-receipt-row', receiptId)
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
    nextTick(() => {
      scrollToRow()
      requestAnimationFrame(scrollToRow)
    })
  }
  receiptHighlightClearTimer = setTimeout(() => {
    flashReceiptId.value = null
    receiptHighlightClearTimer = null
    stripHighlightQuery()
  }, 5000)
}

const activeTab = ref<'receipts' | 'outstanding' | 'customers'>(
  (['receipts', 'outstanding', 'customers'].includes(String(route.query.tab))
    ? route.query.tab
    : 'receipts') as 'receipts' | 'outstanding' | 'customers'
)
const outstandingSearchQuery = ref('')
const showBalancePaymentModal = ref(false)
const balancePaymentReceipt = ref<Receipt | null>(null)
const openReceiptMenuId = ref<string | null>(null)

const toggleReceiptMenu = (receiptId: string) => {
  openReceiptMenuId.value = openReceiptMenuId.value === receiptId ? null : receiptId
}

// Handle ESC key to close menus
const handleKeyDown = (e: KeyboardEvent) => {
  if (e.key === 'Escape') {
    openReceiptMenuId.value = null
  }
}

// Watch for tab changes and update URL
watch(activeTab, (newTab) => {
  const q = { ...route.query, tab: newTab } as Record<string, string | string[] | null | undefined>
  if (newTab !== 'receipts') {
    delete q.highlight
    clearReceiptHighlightTimer()
    flashReceiptId.value = null
  }
  void router.replace({ query: q })
})

// Sidebar links (Sales / Customers) change the tab through the URL
watch(
  () => route.query.tab,
  (tab) => {
    // "Today" is a filter on the sales table, not a tab: resolve the deep link
    // (e.g. the dashboard's Today card) to the receipts list filtered to today.
    if (String(tab) === 'today') {
      dateFilter.value = 'today'
      if (activeTab.value !== 'receipts') activeTab.value = 'receipts'
      return
    }
    const next = (
      ['receipts', 'outstanding', 'customers'].includes(String(tab)) ? tab : 'receipts'
    ) as typeof activeTab.value
    if (next !== activeTab.value) activeTab.value = next
  }
)

// Initialize loading state synchronously on client (warm cache avoids flash)
const isInitialLoading = ref(receiptsStore.receipts.length === 0)
const { branchPageTitle } = useCurrentStoreLabel()
const { dashPath } = useDashboardPaths()

// Customers have their own page; old `?tab=customers` links land there.
watch(
  () => route.query.tab,
  (tab) => {
    if (tab !== 'customers') return
    const { tab: _tab, ...query } = route.query
    void router.replace({ path: dashPath('/customers'), query })
  },
  { immediate: true }
)

const searchQuery = ref('')
const statusFilter = ref('all')
// `?tab=today` is a deep link to the sales list filtered to today (see the tab watcher).
const dateFilter = ref(String(route.query.tab) === 'today' ? 'today' : 'all')
// Load pagination state from localStorage
const getInitialPage = (): number => {
  if (import.meta.client) {
    try {
      const saved = localStorage.getItem('receipts-page')
      return saved ? parseInt(saved, 10) : 1
    } catch (e) {
      return 1
    }
  }
  return 1
}
const currentPage = ref(getInitialPage())
const { pageSize: itemsPerPage, pageSizeOptions } = useTablePageSize('sales')

const formatPaymentMethod = (method: string | undefined) => {
  if (!method?.trim()) return EMPTY_CELL
  const m = method.trim()
  return m.charAt(0).toUpperCase() + m.slice(1)
}

const getReceiptLineItemsPreview = (receipt: Receipt): string => {
  if (!receipt.items?.length) return ''
  const names = receipt.items.map((i) => i.itemName).filter(Boolean)
  if (names.length === 0) return ''
  const max = 3
  if (names.length <= max) return names.join(', ')
  return `${names.slice(0, max).join(', ')} · +${names.length - max} more`
}

// Sorting state
const currentSort = ref<{ key: string; order: 'asc' | 'desc' }>({ key: 'date', order: 'desc' })

// Define sortable columns
const sortableColumns = [
  { key: 'receiptNumber', label: 'Sale #' },
  { key: 'customerName', label: 'Customer' },
  { key: 'date', label: 'Date' },
  { key: 'itemsCount', label: 'Items' },
  { key: 'total', label: 'Total' },
  { key: 'paymentMethod', label: 'Payment' },
  { key: 'status', label: 'Status' },
  { key: 'createdBy', label: 'Created By' },
]

// Filter receipts by current store for all computed properties
const currentStoreId = computed(() => storesStore.currentStoreId)

// Filter receipts by current store
const receipts = computed(() => {
  const storeId = currentStoreId.value
  if (!storeId) return []
  return receiptsStore.receipts.filter((receipt) => receipt.storeId === storeId)
})

const totalSales = computed(() => {
  const storeId = currentStoreId.value
  if (!storeId) return 0
  return receipts.value
    .filter((r) => r.status === 'completed')
    .reduce((sum, r) => sum + receiptSaleTotal(r), 0)
})

/** Same "sold today" as the Today tab: completed and part-paid sales. */
const todaySales = computed(() => {
  if (!currentStoreId.value) return 0
  const now = new Date()
  return summarizeDaySales(receipts.value, {
    day: now,
    now,
    viewerUid: authStore.currentUser?.uid ?? '',
    mode: 'everyone',
    canViewStoreTotals: true,
  }).sold
})

const todayReceipts = computed(() => {
  const today = new Date().toDateString()
  return receipts.value.filter((r) => new Date(r.date).toDateString() === today).length
})

const monthSales = computed(() => {
  const now = new Date()
  return receipts.value
    .filter((r) => {
      const receiptDate = new Date(r.date)
      return (
        r.status === 'completed' &&
        receiptDate.getMonth() === now.getMonth() &&
        receiptDate.getFullYear() === now.getFullYear()
      )
    })
    .reduce((sum, r) => sum + receiptSaleTotal(r), 0)
})

const monthReceipts = computed(() => {
  const now = new Date()
  return receipts.value.filter((r) => {
    const receiptDate = new Date(r.date)
    return (
      receiptDate.getMonth() === now.getMonth() && receiptDate.getFullYear() === now.getFullYear()
    )
  }).length
})

const outstandingReceipts = computed(() =>
  receipts.value
    .filter((r) => r.status === 'balance_due')
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
)

const receiptDateFilterSelectOptions = [
  { value: 'all', label: 'All dates' },
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This week' },
  { value: 'month', label: 'This month' },
]

// One-tap saved views above the table. Each preset maps onto the status/date filters
// that already exist; "Outstanding" is a shortcut to that tab.
type ReceiptQuickView = {
  key: string
  label: string
  status?: string
  date?: string
  tab?: 'outstanding'
}

// These chips are the Sales page's primary navigation (they replaced the old tab
// strip): most filter the sales list (Today is just a date filter); Outstanding
// opens its own view.
const receiptQuickViews: ReceiptQuickView[] = [
  { key: 'all', label: 'All sales', status: 'all', date: 'all' },
  { key: 'today', label: 'Today', status: 'all', date: 'today' },
  { key: 'week', label: 'This week', status: 'all', date: 'week' },
  { key: 'completed', label: 'Completed', status: 'completed', date: 'all' },
  { key: 'pending', label: 'Pending', status: 'pending', date: 'all' },
  { key: 'refunds', label: 'Refunds', status: 'refunded', date: 'all' },
  { key: 'edited', label: 'Edited', status: 'edited', date: 'all' },
  { key: 'outstanding', label: 'Outstanding', tab: 'outstanding' },
]

const activeReceiptQuickViewKey = computed(() => {
  if (activeTab.value === 'outstanding') return 'outstanding'
  const match = receiptQuickViews.find(
    (v) => !v.tab && v.status === statusFilter.value && v.date === dateFilter.value
  )
  return match?.key ?? null
})

function applyReceiptQuickView(view: ReceiptQuickView) {
  if (view.tab) {
    activeTab.value = view.tab
    return
  }
  activeTab.value = 'receipts'
  statusFilter.value = view.status ?? 'all'
  dateFilter.value = view.date ?? 'all'
}

const receiptTableColumns: Array<{
  key: string
  label: string
  class?: string
  align?: 'start' | 'end'
}> = [
  // Reference, what, money, who, how it was paid, status, when, by whom
  { key: 'receiptNumber', label: 'Sale' },
  { key: 'itemsCount', label: 'Items', class: 's-hide-lg' },
  { key: 'total', label: 'Total', class: 's-table__num', align: 'end' },
  { key: 'customerName', label: 'Customer' },
  { key: 'paymentMethod', label: 'Payment', class: 's-hide-lg' },
  { key: 'status', label: 'Status' },
  { key: 'date', label: 'Date', class: 's-hide-md' },
  { key: 'createdBy', label: 'Created by', class: 's-hide-lg' },
]

/** "Created by" only earns its space when more than one person rang up the sales in view. */
const showCreatedByColumn = computed(() => {
  const sellers = new Set(sortedFilteredReceipts.value.map((receipt) => sellerName(receipt)))
  return sellers.size > 1
})

const visibleReceiptColumns = computed(() =>
  receiptTableColumns.filter((column) => column.key !== 'createdBy' || showCreatedByColumn.value)
)

/** Anyone who can see the money can tick sales to export them; owners can also delete. */
const canSelectReceipts = computed(() => canDeleteReceipts.value || canViewFinancials.value)

/**
 * Totals for everything matching the current filters; refunds are listed apart, not added in.
 * "Outstanding" is what customers still owe on balance-due sales (the Outstanding tab).
 */
const filteredReceiptTotals = computed(() => {
  let total = 0
  let refunded = 0
  let outstanding = 0
  for (const receipt of sortedFilteredReceipts.value) {
    if (receipt.status === 'refunded') {
      refunded += receiptSaleTotal(receipt)
      continue
    }
    total += receiptSaleTotal(receipt)
  }
  // Money still owed lives on balance-due sales, which the Outstanding tab lists
  for (const receipt of outstandingReceipts.value) outstanding += outstandingBalanceDue(receipt)
  return { count: sortedFilteredReceipts.value.length, total, refunded, outstanding }
})

const exportingSelectedReceipts = ref(false)

async function exportSelectedReceipts() {
  if (selectedReceiptsForBulk.value.length === 0 || exportingSelectedReceipts.value) return
  exportingSelectedReceipts.value = true
  try {
    const [XLSX, { buildReceiptsWorkbook }] = await Promise.all([
      import('xlsx'),
      import('~/utils/store-data-export'),
    ])
    const wb = await buildReceiptsWorkbook(selectedReceiptsForBulk.value, {
      branchName: storesStore.currentStore?.name,
    })
    const date = new Date().toISOString().slice(0, 10)
    XLSX.writeFile(wb, `sales_${selectedReceiptsForBulk.value.length}_${date}.xlsx`)
    toast.success(
      `Exported ${selectedReceiptsForBulk.value.length} ${
        selectedReceiptsForBulk.value.length === 1 ? 'sale' : 'sales'
      }`
    )
  } catch (error) {
    console.error('[sales] export failed', error)
    toast.error('Could not export those sales. Please try again.')
  } finally {
    exportingSelectedReceipts.value = false
  }
}

const hasReceiptFilters = computed(
  () => Boolean(searchQuery.value) || statusFilter.value !== 'all' || dateFilter.value !== 'all'
)

function isReceiptSelected(receipt: Receipt): boolean {
  return selectedReceiptsForBulk.value.some((r) => r.id === receipt.id)
}

const allReceiptsOnPageSelected = computed(
  () =>
    paginatedReceipts.value.length > 0 &&
    selectedReceiptsForBulk.value.length === paginatedReceipts.value.length
)

function sortDirection(key: string): 'asc' | 'desc' | null {
  return currentSort.value.key === key ? currentSort.value.order : null
}

function ariaSort(key: string): 'ascending' | 'descending' | 'none' {
  const direction = sortDirection(key)
  if (direction === 'asc') return 'ascending'
  if (direction === 'desc') return 'descending'
  return 'none'
}

function runReceiptMenuAction(action: (receipt: Receipt) => unknown) {
  const receipt = receiptForOpenMenu.value
  if (receipt) action(receipt)
  openReceiptMenuId.value = null
}

async function handleShareReceiptOnWhatsApp(receipt: Receipt) {
  const result = await shareReceiptOnWhatsApp(receipt, {
    storeName: storesStore.currentStore?.name,
    formatCurrency,
    total: receiptSaleTotal(receipt),
  })
  if (result === 'clipboard') toast.success('Receipt copied. Paste it into WhatsApp')
  else if (result === 'cancelled') toast.error('Could not open WhatsApp. Please try again.')
}

function focusMenuAnchor(
  attribute: Parameters<typeof getVisibleMenuAnchorElement>[0],
  id: string | null
) {
  if (!id || !import.meta.client) return
  getVisibleMenuAnchorElement(attribute, id)?.focus()
}

function closeReceiptMenu() {
  const id = openReceiptMenuId.value
  openReceiptMenuId.value = null
  focusMenuAnchor('data-receipt-actions-anchor', id)
}

const filteredOutstandingReceipts = computed(() => {
  const q = outstandingSearchQuery.value.trim().toLowerCase()
  if (!q) return outstandingReceipts.value
  return outstandingReceipts.value.filter((r) => receiptSearchHaystack(r).includes(q))
})

/** What the open balances in view add up to: sale totals, paid so far and still owed. */
const outstandingTotals = computed(() =>
  filteredOutstandingReceipts.value.reduce(
    (sum, row) => ({
      total: sum.total + receiptSaleTotal(row),
      paid: sum.paid + outstandingAmountPaid(row),
      due: sum.due + outstandingBalanceDue(row),
    }),
    { total: 0, paid: 0, due: 0 }
  )
)

function outstandingAmountPaid(receipt: Receipt) {
  return receiptAmountPaid(receipt)
}

function outstandingBalanceDue(receipt: Receipt) {
  return receiptBalanceDue(receipt)
}

function openRecordPayment(receipt: Receipt) {
  balancePaymentReceipt.value = receipt
  showBalancePaymentModal.value = true
}

function viewOutstandingReceipt(receipt: Receipt) {
  selectedReceipt.value = receipt
  showReceiptDetailsDrawer.value = true
}

function previewReceiptFromDrawer(receipt: Receipt) {
  selectedReceipt.value = receipt
  showReceiptDetailsDrawer.value = false
  showViewReceiptModal.value = true
}

function recordPaymentFromDrawer(receipt: Receipt) {
  showReceiptDetailsDrawer.value = false
  openRecordPayment(receipt)
}

function cancelFromDrawer(receipt: Receipt) {
  showReceiptDetailsDrawer.value = false
  void cancelOutstandingReceipt(receipt)
}

function editFromDrawer(receipt: Receipt) {
  showReceiptDetailsDrawer.value = false
  handleEditReceipt(receipt)
}

const showEditReceiptModal = ref(false)
/** Desktop edits a sale on its own page (?view=edit-sale); phones keep the dialog. */
const { isPage: isEditSalePage, back: editSaleBack } = useRoutedFormPage(
  showEditReceiptModal,
  'edit-sale',
  { fromUrl: false }
)
const showCorrectPriceModal = ref(false)
const showWithdrawSaleModal = ref(false)

/** Server-only actions: hidden in demo mode, and for sales the server would refuse. */
function canOfferCorrectPrice(receipt: Receipt): boolean {
  return (
    !isDemoModeActive() && can('receipts', 'correctPrice') && saleAllowsPriceCorrection(receipt)
  )
}

function canOfferWithdraw(receipt: Receipt): boolean {
  return (
    !isDemoModeActive() &&
    can('receipts', 'withdraw') &&
    saleAllowsWithdrawal(receipt, !isStaff.value)
  )
}

function handleCorrectPrice(receipt: Receipt) {
  selectedReceipt.value = receipt
  showCorrectPriceModal.value = true
}

function handleWithdrawSale(receipt: Receipt) {
  selectedReceipt.value = receipt
  showWithdrawSaleModal.value = true
}

function correctPriceFromDrawer(receipt: Receipt) {
  showReceiptDetailsDrawer.value = false
  handleCorrectPrice(receipt)
}

function withdrawFromDrawer(receipt: Receipt) {
  showReceiptDetailsDrawer.value = false
  handleWithdrawSale(receipt)
}

function handleEditReceipt(receipt: Receipt) {
  selectedReceipt.value = receipt
  showEditReceiptModal.value = true
}

/** Reopen the sale so the person sees the change and its history entry. */
function handleReceiptEdited(receiptId: string) {
  const updated = receiptsStore.receipts.find((r) => r.id === receiptId)
  if (!updated) return
  selectedReceipt.value = updated
  showReceiptDetailsDrawer.value = true
}

function editedTitle(receipt: Receipt): string {
  const who = receipt.lastEditedByName ? ` by ${receipt.lastEditedByName}` : ''
  const when = receipt.lastEditedAt ? ` on ${formatDate(receipt.lastEditedAt)}` : ''
  return `Edited${who}${when}`
}

function refundFromDrawer(receipt: Receipt) {
  showReceiptDetailsDrawer.value = false
  handleRefundReceipt(receipt)
}

// Cancel an outstanding order through an in-app confirmation dialog (no browser alert/prompt).
const showCancelConfirm = ref(false)
const cancelTarget = ref<Receipt | null>(null)
const cancelReason = ref('')
const cancelling = ref(false)
const cancelNeedsReason = computed(
  () => !!cancelTarget.value && paymentsV2.access.value.enabled && isV2Sale(cancelTarget.value)
)

function cancelOutstandingReceipt(receipt: Receipt) {
  cancelTarget.value = receipt
  cancelReason.value = ''
  showCancelConfirm.value = true
}

function closeCancelConfirm() {
  if (cancelling.value) return
  showCancelConfirm.value = false
  cancelTarget.value = null
  cancelReason.value = ''
}

async function confirmCancelOutstanding() {
  const receipt = cancelTarget.value
  if (!receipt) return
  const v2 = paymentsV2.access.value.enabled && isV2Sale(receipt)
  if (!v2 && receipt.paymentSummary) {
    toast.error('This order has Payments V2 records, which are switched off. Nothing was changed.')
    closeCancelConfirm()
    return
  }
  let reason = ''
  if (v2) {
    reason = cancelReason.value.trim()
    if (!reason) {
      toast.error('A reason is required to cancel this order.')
      return
    }
  }
  if (!(await confirmSensitive('void'))) return
  cancelling.value = true
  try {
    if (v2) await receiptsStore.cancelBalanceDueReceiptV2(receipt.id, reason)
    else await receiptsStore.cancelBalanceDueReceipt(receipt.id)
    toast.success('Order cancelled and stock released.')
    showCancelConfirm.value = false
    cancelTarget.value = null
    cancelReason.value = ''
  } catch (e: unknown) {
    toast.error(paymentsErrorMessage(e, 'Could not cancel order'))
  } finally {
    cancelling.value = false
  }
}

async function onBalancePaymentCompleted(receiptId: string) {
  await receiptsStore.fetchReceipts({ force: true, scope: 'all' })
  const completed = receiptsStore.receipts.find((r) => r.id === receiptId)
  if (completed?.status === 'completed') {
    activeTab.value = 'receipts'
    flashReceiptId.value = receiptId
  }
}

// Everything about a sale that the table can show, flattened into one lowercase
// string so a free-text query can match ANY field: sale number, items (and SKUs),
// customer, phone, email, notes, amount, payment method, status, date or who
// recorded it.
function receiptSearchHaystack(r: Receipt): string {
  const total = receiptSaleTotal(r)
  const when = formatSaleWhen(r.date)
  return [
    r.receiptNumber,
    r.customerName,
    isWalkInCustomer(r.customerName) ? 'walk-in walkin' : '',
    r.customerEmail,
    r.customerPhone,
    r.notes,
    (r.items ?? [])
      .map((i) => [i.itemName, (i as { sku?: string }).sku].filter(Boolean).join(' '))
      .join(' '),
    r.paymentMethod,
    getReceiptDisplayStatus(r).label,
    r.status,
    when.label,
    when.title,
    sellerName(r),
    formatCurrency(total),
    String(total ?? ''),
    r.isSwapIn ? 'swap swap-in' : '',
    r.edited ? 'edited' : '',
  ]
    .filter(Boolean)
    .join(' \u2022 ')
    .toLowerCase()
}

const filteredReceipts = computed(() => {
  let result = receipts.value.filter((r) => r.status !== 'balance_due')

  // Search filter — match against every field shown in the table
  const query = searchQuery.value.trim().toLowerCase()
  if (query) {
    result = result.filter((r) => receiptSearchHaystack(r).includes(query))
  }

  // Status filter
  if (statusFilter.value !== 'all') {
    result =
      statusFilter.value === 'edited'
        ? result.filter((r) => r.edited === true)
        : result.filter((r) => r.status === statusFilter.value)
  }

  // Date filter
  if (dateFilter.value !== 'all') {
    const now = new Date()
    result = result.filter((r) => {
      const receiptDate = new Date(r.date)
      switch (dateFilter.value) {
        case 'today':
          return receiptDate.toDateString() === now.toDateString()
        case 'week':
          const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
          return receiptDate >= weekAgo
        case 'month':
          return (
            receiptDate.getMonth() === now.getMonth() &&
            receiptDate.getFullYear() === now.getFullYear()
          )
        default:
          return true
      }
    })
  }

  return result
})

const sortedFilteredReceipts = computed(() => {
  const result = [...filteredReceipts.value]

  result.sort((a, b) => {
    let aValue: any
    let bValue: any

    switch (currentSort.value.key) {
      case 'receiptNumber':
        aValue = a.receiptNumber
        bValue = b.receiptNumber
        break
      case 'customerName':
        aValue = a.customerName
        bValue = b.customerName
        break
      case 'date':
        aValue = new Date(a.date).getTime()
        bValue = new Date(b.date).getTime()
        break
      case 'itemsCount':
        aValue = a.itemsCount
        bValue = b.itemsCount
        break
      case 'total':
        aValue = receiptSaleTotal(a)
        bValue = receiptSaleTotal(b)
        break
      case 'paymentMethod':
        aValue = a.paymentMethod
        bValue = b.paymentMethod
        break
      case 'status':
        // Custom sort order for status
        const statusOrder = ['completed', 'pending', 'refunded']
        aValue = statusOrder.indexOf(a.status)
        bValue = statusOrder.indexOf(b.status)
        break
      case 'createdBy':
        aValue = a.createdByUserName || getCreatorName(a.actualCreator || a.createdBy)
        bValue = b.createdByUserName || getCreatorName(b.actualCreator || b.createdBy)
        break
      default:
        return 0
    }

    // Handle undefined/null values
    if (aValue === undefined || aValue === null) return 1
    if (bValue === undefined || bValue === null) return -1

    // String comparison
    if (typeof aValue === 'string' && typeof bValue === 'string') {
      return currentSort.value.order === 'asc'
        ? aValue.localeCompare(bValue)
        : bValue.localeCompare(aValue)
    }

    // Numeric comparison
    const aNum = typeof aValue === 'number' ? aValue : parseFloat(aValue) || 0
    const bNum = typeof bValue === 'number' ? bValue : parseFloat(bValue) || 0

    return currentSort.value.order === 'asc' ? aNum - bNum : bNum - aNum
  })

  return result
})

const paginatedReceipts = computed(() => {
  const start = (currentPage.value - 1) * itemsPerPage.value
  const end = start + itemsPerPage.value
  return sortedFilteredReceipts.value.slice(start, end)
})

const receiptForOpenMenu = computed(() => {
  const id = openReceiptMenuId.value
  if (!id) return null
  return sortedFilteredReceipts.value.find((r) => r.id === id) ?? null
})

const receiptsHeaderMetrics = computed(() => {
  if (activeTab.value === 'outstanding') {
    const rows = filteredOutstandingReceipts.value
    const balanceTotal = rows.reduce((sum, row) => sum + outstandingBalanceDue(row), 0)
    return [
      {
        key: 'open',
        label: 'Open balances',
        value: String(rows.length),
        tone: rows.length > 0 ? ('warning' as const) : undefined,
      },
      {
        key: 'due',
        label: 'Balance due',
        value: formatCurrency(balanceTotal, { wholeNoDecimals: true }),
        tone: balanceTotal > 0 ? ('warning' as const) : undefined,
      },
    ]
  }

  const inStore = receipts.value.length
  const shown = sortedFilteredReceipts.value.length

  const totals: Array<{ key: string; label: string; value: string; tone?: 'warning' }> =
    canViewFinancials.value
      ? [
          {
            key: 'completed',
            label: 'Completed',
            value: formatCurrency(totalSales.value, { wholeNoDecimals: true }),
          },
          {
            key: 'today',
            label: 'Today',
            value: formatCurrency(todaySales.value, { wholeNoDecimals: true }),
          },
          {
            key: 'month',
            label: 'This month',
            value: formatCurrency(monthSales.value, { wholeNoDecimals: true }),
          },
        ]
      : []

  return [
    {
      key: 'in-store',
      label: shown !== inStore ? 'Sales shown' : 'Sales',
      value: shown !== inStore ? `${shown} / ${inStore}` : String(inStore),
    },
    ...totals,
    {
      key: 'outstanding',
      label: 'Outstanding',
      value: String(outstandingReceipts.value.length),
      tone: outstandingReceipts.value.length > 0 ? ('warning' as const) : undefined,
    },
  ]
})

const receiptMenuFixedStyle = ref<Record<string, string> | null>(null)
/** The menu exposes its rendered card as `panel` so we can measure it */
type ContextMenuHandle = { panel: HTMLElement | null } | null
const receiptMenuPanelRef = ref<ContextMenuHandle>(null)

function updateReceiptMenuPosition() {
  const id = openReceiptMenuId.value
  if (!id || !import.meta.client) {
    receiptMenuFixedStyle.value = null
    return
  }
  const el = getVisibleMenuAnchorElement('data-receipt-actions-anchor', id)
  if (!el) {
    receiptMenuFixedStyle.value = null
    return
  }
  const r = el.getBoundingClientRect()
  const estimatedMenuHeight = receiptMenuPanelRef.value?.panel?.offsetHeight || 240
  receiptMenuFixedStyle.value = computeFixedAnchoredMenuStyle(r, {
    estimatedMenuHeight,
    margin: 4,
    viewportPadding: 8,
  })
}

function addReceiptMenuPositionListeners() {
  if (!import.meta.client) return
  window.addEventListener('scroll', updateReceiptMenuPosition, true)
  window.addEventListener('resize', updateReceiptMenuPosition)
}

function removeReceiptMenuPositionListeners() {
  if (!import.meta.client) return
  window.removeEventListener('scroll', updateReceiptMenuPosition, true)
  window.removeEventListener('resize', updateReceiptMenuPosition)
}

let receiptMenuOutsideHandler: ((e: MouseEvent) => void) | null = null

function removeReceiptMenuOutsideListener() {
  if (receiptMenuOutsideHandler && import.meta.client) {
    document.removeEventListener('click', receiptMenuOutsideHandler, true)
    receiptMenuOutsideHandler = null
  }
}

watch(openReceiptMenuId, (id) => {
  removeReceiptMenuOutsideListener()
  removeReceiptMenuPositionListeners()
  receiptMenuFixedStyle.value = null
  if (!id || !import.meta.client) return

  nextTick(() => {
    updateReceiptMenuPosition()
    addReceiptMenuPositionListeners()
  })

  receiptMenuOutsideHandler = (e: MouseEvent) => {
    const t = e.target as HTMLElement | null
    if (isInsideAnchoredMenu(t)) return
    if (t?.closest?.('[data-receipt-actions-anchor]')) return
    openReceiptMenuId.value = null
    removeReceiptMenuOutsideListener()
  }

  nextTick(() => {
    // second pass after DOM paints so we position using real panel size
    requestAnimationFrame(() => updateReceiptMenuPosition())
    setTimeout(() => {
      if (openReceiptMenuId.value && receiptMenuOutsideHandler) {
        document.addEventListener('click', receiptMenuOutsideHandler, true)
      }
    }, 0)
  })
})

// Reset to first page when filters change
watch([searchQuery, statusFilter, dateFilter, currentSort], () => {
  currentPage.value = 1
})

const toggleSort = (key: string) => {
  if (currentSort.value.key === key) {
    currentSort.value.order = currentSort.value.order === 'asc' ? 'desc' : 'asc'
  } else {
    currentSort.value.key = key
    currentSort.value.order = 'asc'
  }
}

const isColumnSortable = (key: string) => {
  return sortableColumns.some((col) => col.key === key)
}

// Use formatCurrency from preferences (which includes the correct currency symbol)
const { formatCurrency } = usePreferences()

const formatDate = (date: string | Date) => {
  const dateObj = date instanceof Date ? date : new Date(date)
  return dateObj.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}

const formatTime = (date: string | Date) => {
  const dateObj = date instanceof Date ? date : new Date(date)
  return dateObj.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  })
}

const resetFilters = () => {
  searchQuery.value = ''
  statusFilter.value = 'all'
  dateFilter.value = 'all'
  currentPage.value = 1
  if (import.meta.client) {
    try {
      localStorage.setItem('receipts-page', '1')
    } catch (e) {
      // Ignore localStorage errors
    }
  }
}

watch(
  [highlightFromRoute, isInitialLoading, activeTab],
  async () => {
    const id = highlightFromRoute.value
    if (!id || isInitialLoading.value || activeTab.value !== 'receipts') return
    if (route.query.open) return openReceiptFromRoute(id)
    await nextTick()
    let idx = sortedFilteredReceipts.value.findIndex((r) => r.id === id)
    if (idx === -1) {
      resetFilters()
      await nextTick()
      idx = sortedFilteredReceipts.value.findIndex((r) => r.id === id)
    }
    if (idx === -1) return
    const page = Math.floor(idx / itemsPerPage.value) + 1
    if (currentPage.value !== page) {
      currentPage.value = page
      await nextTick()
    }
    applyReceiptHighlight(id)
  },
  { flush: 'post', immediate: true }
)

const handlePageChange = (page: number) => {
  currentPage.value = page
  // Save to localStorage
  if (import.meta.client) {
    try {
      localStorage.setItem('receipts-page', page.toString())
    } catch (e) {
      // Ignore localStorage errors
    }
  }
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

// Watch for page changes to persist
watch(currentPage, (newPage) => {
  openReceiptMenuId.value = null
  if (import.meta.client && activeTab.value === 'receipts') {
    try {
      localStorage.setItem('receipts-page', newPage.toString())
    } catch (e) {
      // Ignore localStorage errors
    }
  }
})

const showCreateReceiptModal = ref(false)
const showQuickSaleModal = ref(false)

/** Desktop opens the full New sale page; phones keep the full-screen drawer. */
const isWideScreen = useMinWidthQuery(1024)
const canViewSales = computed(() => can('receipts', 'view'))

const openCreateReceiptModal = () => {
  if (!canCreate.value) return
  if (isWideScreen.value) {
    void router.push(dashPath('sales/new'))
    return
  }
  showCreateReceiptModal.value = true
}

const clearReceiptFilters = () => {
  searchQuery.value = ''
  statusFilter.value = 'all'
  dateFilter.value = 'all'
}

const openQuickSaleModal = () => {
  if (!canCreate.value) return
  showQuickSaleModal.value = true
}

const handleQuickSaleCompleted = async () => {
  showQuickSaleModal.value = false
  await receiptsStore.fetchReceipts({ scope: 'all' })
  await loadCreatorNames()
}

const handleReceiptCreated = async (receipt: Receipt) => {
  // Receipt is already added to store by the modal, but we need to refresh to ensure it appears
  showCreateReceiptModal.value = false
  // Refresh receipts list to ensure staff-created receipts appear
  await receiptsStore.fetchReceipts({ scope: 'all' })
  // Reload creator names after receipts are refreshed
  await loadCreatorNames()
}

const selectedReceipt = ref<Receipt | null>(null)
const showViewReceiptModal = ref(false)
const showReceiptDetailsDrawer = ref(false)
const showReturnReceiptModal = ref(false)
const showTimelineModal = ref(false)
const showDeleteReceiptModal = ref(false)

// Bulk delete receipts
const selectedReceiptsForBulk = ref<Receipt[]>([])
const showBulkDeleteReceiptsModal = ref(false)
const bulkDeleteReceiptsConfirmed = ref(false)
const isBulkDeletingReceipts = ref(false)
const toggleReceiptSelection = (receipt: Receipt, checked: boolean) => {
  const idx = selectedReceiptsForBulk.value.findIndex((r) => r.id === receipt.id)
  if (checked && idx === -1) selectedReceiptsForBulk.value.push(receipt)
  else if (!checked && idx !== -1) selectedReceiptsForBulk.value.splice(idx, 1)
}
const toggleSelectAllReceipts = (checked: boolean) => {
  if (checked) selectedReceiptsForBulk.value = [...paginatedReceipts.value]
  else selectedReceiptsForBulk.value = []
}
const openBulkDeleteReceiptsModal = () => {
  bulkDeleteReceiptsConfirmed.value = false
  showBulkDeleteReceiptsModal.value = true
}
const handleConfirmBulkDeleteReceipts = async () => {
  if (!bulkDeleteReceiptsConfirmed.value || selectedReceiptsForBulk.value.length === 0) return
  isBulkDeletingReceipts.value = true
  const ids = selectedReceiptsForBulk.value.map((r) => r.id)
  const count = ids.length
  try {
    for (const id of ids) {
      await receiptsStore.deleteReceipt(id)
    }
    selectedReceiptsForBulk.value = []
    showBulkDeleteReceiptsModal.value = false
    bulkDeleteReceiptsConfirmed.value = false
    await receiptsStore.fetchReceipts({ scope: 'all' })
    await loadCreatorNames()
    toast.success(`${count} sale${count !== 1 ? 's' : ''} deleted`)
  } catch (error: any) {
    toast.error(error.message || 'Failed to delete some sales')
  } finally {
    isBulkDeletingReceipts.value = false
  }
}

const { addRecentItem } = useRecentItems()

const handleViewReceiptTimeline = (receipt: Receipt) => {
  selectedReceipt.value = receipt
  showTimelineModal.value = true
}

const handleViewReceipt = (receipt: Receipt) => {
  selectedReceipt.value = receipt
  showReceiptDetailsDrawer.value = true

  addRecentItem({
    id: receipt.id,
    type: 'receipt',
    name: `Receipt #${receipt.receiptNumber}`,
    path: `/dashboard/receipts?receipt=${receipt.id}`,
    metadata: {
      receiptNumber: receipt.receiptNumber,
    },
  })
}

const handleRefundReceipt = (receipt: Receipt) => {
  selectedReceipt.value = receipt
  showReturnReceiptModal.value = true
}

const handleReceiptReturned = async (receipt: Receipt) => {
  showReturnReceiptModal.value = false
  selectedReceipt.value = null
  // Refresh receipts list
  await receiptsStore.fetchReceipts({ scope: 'all' })
}

const handleDeleteReceipt = (receipt: Receipt) => {
  selectedReceipt.value = receipt
  showDeleteReceiptModal.value = true
}

const handleReceiptConfirmDelete = (receipt: Receipt) => {
  showDeleteReceiptModal.value = false
  selectedReceipt.value = null

  const removed = receiptsStore.removeReceiptOptimistically(receipt.id)
  if (!removed) return

  toast.deletedWithUndo(
    'Receipt deleted',
    () => {
      receiptsStore.restoreReceipt(receipt)
    },
    async () => {
      try {
        await receiptsStore.deleteReceipt(receipt.id)
        await loadCreatorNames()
      } catch (error: any) {
        toast.error(error.message || 'Failed to delete sale')
      }
    },
    5000
  )
}

// Function to fetch creator name for a given UID
const getCreatorName = (uid: string): string => {
  if (!uid) return 'Unknown'
  return creatorNames.value[uid] || 'Loading...'
}

/** Who rang up a sale, for the "Created by" column. */
function sellerName(receipt: Receipt): string {
  return (
    receipt.createdByUserName ||
    getCreatorName(
      ((receipt as { actualCreator?: string }).actualCreator || receipt.createdBy) as string
    )
  )
}

// Load creator names for all unique creator UIDs in receipts
const loadCreatorNames = async () => {
  if (loadingCreators.value || receipts.value.length === 0) return

  loadingCreators.value = true
  const { isDemoModeActive } = await import('~/utils/demo-mode')
  if (isDemoModeActive()) {
    const uniqueCreatorUids = [
      ...new Set(
        receipts.value.map((r) => (r as any).actualCreator || r.createdBy).filter(Boolean)
      ),
    ]
    for (const uid of uniqueCreatorUids) {
      creatorNames.value[uid] = 'Demo User'
    }
    loadingCreators.value = false
    return
  }

  const db = getFirestoreInstance()
  if (!db) {
    loadingCreators.value = false
    return
  }

  try {
    // Get unique creator UIDs from receipts (use actualCreator if available, otherwise createdBy)
    const uniqueCreatorUids = [
      ...new Set(
        receipts.value.map((r) => (r as any).actualCreator || r.createdBy).filter(Boolean)
      ),
    ]

    // Fetch names for all unique creators
    await Promise.all(
      uniqueCreatorUids.map(async (uid) => {
        if (creatorNames.value[uid]) return // Already loaded

        try {
          // Staff already in memory cost no read
          const cachedStaff = staffStore.staff.find((s) => s.authUid === uid)
          if (cachedStaff) {
            const fullName = `${cachedStaff.firstName || ''} ${cachedStaff.lastName || ''}`.trim()
            if (fullName) {
              creatorNames.value[uid] = fullName
              return
            }
          }

          // Then the users collection (super admin)
          const userData = await getUserDocument(uid)
          if (userData?.name) {
            creatorNames.value[uid] = userData.name
            return
          }

          // If not found in cache, try legacy staff collection (for migration)
          try {
            const staffRef = collection(db, 'staff')
            const staffQuery = query(staffRef, where('authUid', '==', uid))
            const staffSnapshot = await getDocs(staffQuery)

            if (!staffSnapshot.empty && staffSnapshot.docs.length > 0) {
              const staffDoc = staffSnapshot.docs[0]
              if (staffDoc) {
                const staffData = staffDoc.data()
                const fullName = `${staffData.firstName || ''} ${staffData.lastName || ''}`.trim()
                if (fullName) {
                  creatorNames.value[uid] = fullName
                  return
                }
              }
            }
          } catch (legacyError: any) {
            console.warn(
              `Could not fetch from legacy staff collection for ${uid}:`,
              legacyError.message
            )
          }

          // Last resort: this store's staff list, loaded once (never a scan of every account)
          if (staffStore.staff.length === 0) await staffStore.fetchStaff().catch(() => {})
          const listedStaff = staffStore.staff.find((s) => s.authUid === uid)
          const listedName = listedStaff
            ? `${listedStaff.firstName || ''} ${listedStaff.lastName || ''}`.trim() ||
              listedStaff.email
            : ''
          if (listedName) {
            creatorNames.value[uid] = listedName
            return
          }

          // If still not found, use UID as fallback
          creatorNames.value[uid] = 'Unknown User'
        } catch (error: any) {
          console.warn(`Failed to fetch creator name for ${uid}:`, error.message)
          creatorNames.value[uid] = 'Unknown User'
        }
      })
    )
  } catch (error: any) {
    console.error('Error loading creator names:', error)
  } finally {
    loadingCreators.value = false
  }
}

async function reloadReceiptsPage() {
  if (!authStore.currentUser) return
  await receiptsStore.fetchReceipts({ force: true, scope: 'all' })
  await loadCreatorNames()
}

useDashboardPageRefreshRegister(reloadReceiptsPage)

// Load receipts on mount
onMounted(async () => {
  // Add keyboard listener for ESC key
  if (import.meta.client) {
    window.addEventListener('keydown', handleKeyDown)
  }

  // Only run on client
  if (import.meta.server) return

  if (route.query.new === '1') {
    openCreateReceiptModal()
    const { new: _new, ...rest } = route.query
    void router.replace({ query: rest })
  }

  // Set initial loading state (skip skeleton when we already have warm receipts)
  isInitialLoading.value = receiptsStore.receipts.length === 0 && receiptsStore.loading

  // Wait for auth to finish loading before loading receipts
  if (authStore.loading) {
    let resolved = false
    await new Promise((resolve) => {
      const unwatch = watch(
        () => authStore.loading,
        (val) => {
          if (!val && !resolved) {
            resolved = true
            unwatch()
            resolve(true)
          }
        }
      )

      // Timeout after 5 seconds
      setTimeout(() => {
        if (!resolved) {
          resolved = true
          unwatch()
          resolve(true)
        }
      }, 5000)
    })
  }

  // Only load receipts if user is authenticated
  if (authStore.currentUser) {
    try {
      await receiptsStore.fetchReceipts({
        force: Boolean(highlightFromRoute.value),
        scope: 'all',
      })
      await loadCreatorNames()
    } catch (error: any) {
      console.error('Error loading receipts:', error.message || error)
    }
  }

  // Low-stock nudge: restore this session's dismissal, then load inventory stats in
  // the background so the strip can appear without holding up the sales list.
  if (import.meta.client) {
    lowStockDismissed.value =
      sessionStorage.getItem('storvv:lowstock-nudge-dismissed') === '1'
    if (!lowStockDismissed.value) void loadLowStock()
  }

  await new Promise((resolve) => setTimeout(resolve, 300))
  isInitialLoading.value = false
})

// Cleanup keyboard listener and restore body overflow
onBeforeUnmount(() => {
  clearReceiptHighlightTimer()
  if (import.meta.client) {
    window.removeEventListener('keydown', handleKeyDown)
    removeReceiptMenuOutsideListener()
    removeReceiptMenuPositionListeners()
    document.body.style.overflow = ''
  }
})

// Watch for auth state changes
watch(
  () => authStore.currentUser,
  async (user) => {
    if (user && receiptsStore.receipts.length === 0) {
      try {
        await receiptsStore.fetchReceipts({ scope: 'all' })
        // Load creator names after receipts are loaded
        await loadCreatorNames()
      } catch (error: any) {
        console.error('Error loading receipts:', error.message || error)
      }
    }
  },
  { immediate: false }
)

// Watch for receipts changes and load creator names
// Watch for store changes and refetch receipts
watch(
  () => storesStore.currentStoreId,
  async (newStoreId, oldStoreId) => {
    if (newStoreId && newStoreId !== oldStoreId && authStore.currentUser) {
      // console.log('[ReceiptsPage] Store changed, refetching receipts...')
      try {
        await receiptsStore.fetchReceipts({ scope: 'all' })
        // console.log('[ReceiptsPage] Receipts refetched after store change:', receiptsStore.receipts.length)
      } catch (error: any) {
        console.error(
          '[ReceiptsPage] Error refetching receipts after store change:',
          error.message || error
        )
      }
    }
  },
  { immediate: false }
)

watch(
  () => receiptsStore.receipts,
  async (newReceipts) => {
    if (newReceipts && newReceipts.length > 0) {
      await loadCreatorNames()
    }
  },
  { immediate: false }
)
</script>

<style scoped>
/*
 * Selecting a sale is shown by its checkbox (and the bulk toolbar), so the row
 * itself keeps its normal background instead of filling in. Hover still gets the
 * usual highlight, so the table stays calm when many rows are selected.
 */
.s-table__row--selected:not(:hover) {
  background: transparent;
}
</style>
