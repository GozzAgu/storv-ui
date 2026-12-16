<template>
  <div
    :data-inventory-subcategory-hub="showCategoryHub ? '' : undefined"
    class="ds-root s-c s-page s-inventory"
  >
    <!-- Loading -->
    <template v-if="isLoadingFolder">
      <SPageHeader :title="folder?.name || 'Category'" :back="inventoryBack">
        <template #eyebrow>
          <nav class="s-breadcrumb" aria-label="Breadcrumb">
            <NuxtLink to="/dashboard/inventory" class="s-breadcrumb__link">Inventory</NuxtLink>
          </nav>
        </template>
      </SPageHeader>
      <div
        v-if="loadingShowsCategoryHub"
        class="s-category-grid"
        role="status"
        aria-label="Loading subcategories"
      >
        <div
          v-for="i in 6"
          :key="i"
          class="s-category-card s-category-card--skeleton"
          aria-hidden="true"
        >
          <div class="s-category-card__panel">
            <SSkeleton width="24px" height="24px" />
            <SSkeleton width="70%" height="18px" />
            <SSkeleton width="45%" height="12px" />
          </div>
          <div class="s-category-card__foot">
            <SSkeleton width="40%" height="14px" />
          </div>
        </div>
      </div>
      <SCard v-else flush aria-busy="true">
        <ul class="s-list" aria-label="Loading products">
          <li v-for="i in 8" :key="i" class="s-list__item" aria-hidden="true">
            <div class="s-list__main">
              <SSkeleton width="40%" height="14px" />
              <SSkeleton width="25%" height="12px" />
            </div>
            <SSkeleton width="72px" height="14px" />
          </li>
        </ul>
      </SCard>
    </template>

    <!-- Category hub: subcategories live inside the parent folder -->
    <template v-if="!isLoadingFolder && showCategoryHub && !isSubcategoryPage">
      <SPageHeader :title="folder?.name || 'Category'" :back="inventoryBack">
        <template #eyebrow>
          <nav class="s-breadcrumb" aria-label="Breadcrumb">
            <template v-for="(crumb, index) in inventoryParentCrumbs" :key="crumb.href">
              <ChevronRight
                v-if="index > 0"
                class="s-breadcrumb__sep"
                :size="14"
                :stroke-width="2"
                aria-hidden="true"
              />
              <NuxtLink :to="crumb.href" class="s-breadcrumb__link">{{ crumb.label }}</NuxtLink>
            </template>
          </nav>
        </template>
        <template v-if="childFolders.length === 0" #description>
          Products live inside subcategories. Open one to add or manage stock.
        </template>
        <template #actions>
          <HideFiguresToggle v-if="childFolders.length > 0" />
          <SButton v-if="canAddSubcategories" variant="primary" @click="openCreateSubcategoryModal">
            <template #leading><Plus :size="16" :stroke-width="2" aria-hidden="true" /></template>
            Add subcategory
          </SButton>
        </template>
      </SPageHeader>

      <dl
        v-if="childFolders.length > 0"
        class="s-metrics s-metrics--line"
        aria-label="Subcategory summary"
      >
        <div v-for="metric in hubHeaderMetrics" :key="metric.key" class="s-metrics__item">
          <dt class="s-metrics__label">{{ metric.label }}</dt>
          <dd class="s-metrics__value" :class="metric.tone && `s-metrics__value--${metric.tone}`">
            {{ metric.value }}
          </dd>
        </div>
      </dl>

      <SCard v-if="childFolders.length === 0">
        <SEmptyState
          :title="`Organize ${folder?.name || 'this category'} with subcategories`"
          description="Create subcategories (for example Corolla and Camry under Toyota), then add products inside each one. Subcategories inherit this category's columns and settings."
        >
          <template #icon><FolderPlus :size="24" :stroke-width="1.75" /></template>
          <template v-if="canAddSubcategories" #actions>
            <SButton variant="primary" @click="openCreateSubcategoryModal">
              <template #leading><Plus :size="16" :stroke-width="2" aria-hidden="true" /></template>
              Add subcategory
            </SButton>
          </template>
        </SEmptyState>
      </SCard>

      <section v-else class="s-table-card s-inventory__section" aria-label="Subcategories">
        <div class="s-table-card__head">
          <STabs v-model="hubFilter" :tabs="hubFilterTabs" label="Filter subcategories" />

          <div
            v-if="canCreateInventoryFolders && selectedSubfoldersForBulk.length > 0"
            class="s-toolbar s-toolbar--selection"
            role="region"
            aria-label="Bulk actions"
          >
            <SCheckbox
              :model-value="allSubfoldersOnPageSelected"
              :label="`${selectedSubfoldersForBulk.length} selected`"
              @update:model-value="toggleSelectAllSubfolders()"
            />
            <div class="s-toolbar__end">
              <SButton variant="ghost" size="sm" @click="selectedSubfoldersForBulk = []">
                Clear
              </SButton>
              <SButton variant="danger" size="sm" @click="openBulkDeleteSubfoldersModal">
                <template #leading
                  ><Trash2 :size="14" :stroke-width="2" aria-hidden="true"
                /></template>
                Delete
              </SButton>
            </div>
          </div>
          <div v-else class="s-toolbar">
            <SSearch
              v-model="hubSearch"
              class="s-toolbar__search"
              placeholder="Search subcategories"
            />
            <div class="s-toolbar__filter">
              <SSelect v-model="hubSortBy" :options="hubSortOptions" aria-label="Sort by" />
            </div>
          </div>
        </div>

        <SEmptyState
          v-if="paginatedChildFolders.length === 0"
          title="No subcategories match"
          description="Try a different search or show all subcategories."
        >
          <template #icon><SearchX :size="24" :stroke-width="1.75" /></template>
          <template #actions>
            <SButton @click="clearHubFilters">Clear filters</SButton>
          </template>
        </SEmptyState>

        <div v-else class="s-category-grid">
          <InventoryCategoryCard
            v-for="child in paginatedChildFolders"
            :key="child.id"
            :name="child.name"
            :type="child.type"
            :item-count="subfolderDisplayStats(child).itemCount"
            :low-stock-count="subfolderDisplayStats(child).lowStockCount"
            :total-value="subfolderDisplayStats(child).totalValue"
            :value-label="
              canViewFinancials ? formatCurrency(subfolderDisplayStats(child).totalValue ?? 0) : ''
            "
            :selected="selectedSubfoldersForBulk.some((f) => f.id === child.id)"
            :has-serial-numbers="child.hasSerialNumbers"
            :allowed-department-ids="child.allowedDepartments"
            :resolve-department-name="getDepartmentName"
            :show-departments="!isStaff"
            :availability-stats="inventoryStore.folderAvailabilityStats[child.id] ?? null"
            :stats-loading="inventoryStore.availabilityStatsLoading"
            :track-profit="child.trackProfit === true"
            :gross-profit-on-hand="subfolderGrossProfitOnHand(child.id)"
            :show-profit="canViewProfitAndCost && child.trackProfit === true"
            :has-overlays="canCreateInventoryFolders"
            @click="navigateToSubfolder(child.id)"
          >
            <template v-if="canCreateInventoryFolders" #checkbox>
              <SCheckbox
                :model-value="selectedSubfoldersForBulk.some((f) => f.id === child.id)"
                :aria-label="`Select ${child.name}`"
                @update:model-value="(checked) => toggleSubfolderSelection(child, checked)"
              />
            </template>
            <template v-if="canCreateInventoryFolders" #menu>
              <SIconButton
                label="Subcategory options"
                size="sm"
                :data-folder-actions-anchor="child.id"
                aria-haspopup="menu"
                :aria-expanded="openSubfolderMenuId === child.id"
                @click="toggleSubfolderMenu(child.id)"
              >
                <EllipsisVertical :size="16" :stroke-width="2" aria-hidden="true" />
              </SIconButton>
            </template>
          </InventoryCategoryCard>
          <InventoryCategoryAddCard
            v-if="canAddSubcategories"
            label="New subcategory"
            @click="openCreateSubcategoryModal"
          />
        </div>
        <SPagination
          :current-page="hubCurrentPage"
          :page-size="hubItemsPerPage"
          :total="filteredChildFolders.length"
          label="Subcategories pagination"
          @page-change="handleHubPageChange"
        />
      </section>
    </template>

    <!-- Products -->
    <template
      v-if="
        !isLoadingFolder && !showCategoryHub && !isItemPage && !isDetailPage && !isSubcategoryPage
      "
    >
      <SPageHeader :title="folder?.name || 'Category'" :back="inventoryBack">
        <template #eyebrow>
          <nav class="s-breadcrumb" aria-label="Breadcrumb">
            <template v-for="(crumb, index) in inventoryParentCrumbs" :key="crumb.href">
              <ChevronRight
                v-if="index > 0"
                class="s-breadcrumb__sep"
                :size="14"
                :stroke-width="2"
                aria-hidden="true"
              />
              <NuxtLink :to="crumb.href" class="s-breadcrumb__link">{{ crumb.label }}</NuxtLink>
            </template>
          </nav>
        </template>
        <template #description>
          {{ folder?.itemCount ?? 0 }} {{ (folder?.itemCount ?? 0) === 1 ? 'item' : 'items' }}
          <template v-if="canViewFinancials">
            · {{ formatCurrency(totalInventoryValue) }} total value
          </template>
          <template v-if="isSearchActive && sortedFilteredItems.length !== baseItems.length">
            · {{ sortedFilteredItems.length }} shown
          </template>
        </template>
        <template v-if="canManageInventoryItems" #actions>
          <SButton :loading="isImporting" :disabled="isExporting" @click="fileInputRef?.click()">
            <template #leading
              ><Upload :size="16" :stroke-width="1.75" aria-hidden="true"
            /></template>
            Import
          </SButton>
          <SButton
            :loading="isExporting"
            :disabled="isImporting || (folder?.itemCount ?? 0) === 0"
            @click="handleExportToExcel"
          >
            <template #leading
              ><Download :size="16" :stroke-width="1.75" aria-hidden="true"
            /></template>
            Export
          </SButton>
          <SButton
            :disabled="isImporting || isExporting || (folder?.itemCount ?? 0) === 0"
            @click="openBulkPriceModal"
          >
            <template #leading
              ><Tags :size="16" :stroke-width="1.75" aria-hidden="true"
            /></template>
            Update prices
          </SButton>
          <SButton variant="primary" @click="openAddItemModal()">
            <template #leading><Plus :size="16" :stroke-width="2" aria-hidden="true" /></template>
            Add product
          </SButton>
        </template>
      </SPageHeader>

      <section class="s-table-card s-dept-table" aria-label="Products">
        <div class="s-table-card__head">
          <div
            v-if="showBulkRowSelection && selectedItemsForBulk.length > 0"
            class="s-toolbar s-toolbar--selection"
            role="region"
            aria-label="Bulk actions"
          >
            <SCheckbox
              :model-value="allSelectableItemsSelected"
              :label="`${selectedItemsForBulk.length} selected`"
              @update:model-value="(checked) => toggleSelectAll(checked)"
            />
            <div class="s-toolbar__end">
              <SButton variant="ghost" size="sm" @click="selectedItemsForBulk = []">Clear</SButton>
              <SButton
                v-if="canLoanToSellerUi"
                size="sm"
                :disabled="selectedItemsEligibleForSellerLoan.length === 0"
                :title="sellerLoanButtonTitle || undefined"
                @click="openCreateSellerLoanModal"
              >
                <template #leading
                  ><HandCoins :size="14" :stroke-width="2" aria-hidden="true"
                /></template>
                Stock loan
              </SButton>
              <template v-if="canManageInventoryItems">
                <SButton size="sm" @click="openBulkPriceModal">
                  <template #leading
                    ><Tags :size="14" :stroke-width="2" aria-hidden="true"
                  /></template>
                  Price
                </SButton>
                <SButton size="sm" @click="openBulkDiscountModal">
                  <template #leading
                    ><Tag :size="14" :stroke-width="2" aria-hidden="true"
                  /></template>
                  Discount
                </SButton>
                <SButton variant="danger" size="sm" @click="openBulkDeleteModal">
                  <template #leading
                    ><Trash2 :size="14" :stroke-width="2" aria-hidden="true"
                  /></template>
                  Delete
                </SButton>
              </template>
            </div>
          </div>
          <div v-else class="s-toolbar">
            <SSearch
              v-model="searchQuery"
              class="s-toolbar__search"
              placeholder="Search products"
              label="Search by name, SKU or serial number"
            />
            <div class="s-toolbar__filter">
              <SSelect
                :model-value="sortBy"
                :options="itemSortSelectOptions"
                aria-label="Sort by"
                @update:model-value="onItemSortSelect"
              />
            </div>
            <div class="s-toolbar__end s-hide-sm">
              <div class="s-toggle-group" role="group" aria-label="Layout">
                <button
                  type="button"
                  class="s-toggle-group__btn"
                  :aria-pressed="itemsViewMode === 'table'"
                  aria-label="Table view"
                  @click="withViewTransition(() => (itemsViewMode = 'table'), 'view')"
                >
                  <List :size="16" :stroke-width="1.75" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  class="s-toggle-group__btn"
                  :aria-pressed="itemsViewMode === 'shelf'"
                  aria-label="Shelf view"
                  @click="withViewTransition(() => (itemsViewMode = 'shelf'), 'view')"
                >
                  <LayoutGrid :size="16" :stroke-width="1.75" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </div>

        <SCard v-if="sortedFilteredItems.length === 0">
          <SEmptyState
            :title="searchQuery ? 'No products found' : 'No products yet'"
            :description="
              searchQuery
                ? 'Try a different name, SKU or serial number.'
                : 'Add your first product to track stock, pricing and serial numbers here, or import a spreadsheet.'
            "
          >
            <template #icon>
              <SearchX v-if="searchQuery" :size="24" :stroke-width="1.75" />
              <PackagePlus v-else :size="24" :stroke-width="1.75" />
            </template>
            <template v-if="searchQuery || canManageInventoryItems" #actions>
              <SButton v-if="searchQuery" @click="searchQuery = ''">Clear search</SButton>
              <template v-else>
                <SButton :loading="isImporting" @click="fileInputRef?.click()">
                  <template #leading
                    ><Upload :size="16" :stroke-width="1.75" aria-hidden="true"
                  /></template>
                  Import
                </SButton>
                <SButton variant="primary" @click="openAddItemModal()">
                  <template #leading
                    ><Plus :size="16" :stroke-width="2" aria-hidden="true"
                  /></template>
                  Add product
                </SButton>
              </template>
            </template>
          </SEmptyState>
        </SCard>

        <template v-else>
          <!-- Phone: one row per product -->
          <SCard flush class="s-only-sm">
            <ul class="s-list">
              <li v-for="item in paginatedItems" :key="item.id">
                <div
                  :data-item-row="item.id"
                  class="s-list__item s-product-row"
                  :class="{ 's-list__item--flash': flashItemId === item.id }"
                >
                  <SCheckbox
                    v-if="showBulkRowSelection && !isInventoryItemLocked(item)"
                    :model-value="isItemSelected(item)"
                    :aria-label="`Select ${getItemPrimaryLabel(item)}`"
                    @update:model-value="(checked) => toggleItemSelection(item, checked)"
                  />
                  <button
                    type="button"
                    class="s-list__main s-list__hit"
                    @click="openMobileItemDetail(item)"
                  >
                    <span class="s-list__primary">{{ getItemPrimaryLabel(item) }}</span>
                    <span class="s-list__secondary">
                      {{
                        [
                          item.sku || item.serialNumber || item.serialNo,
                          getItemSourceBadge(item)?.label,
                        ]
                          .filter(Boolean)
                          .join(' · ') || folder?.name
                      }}
                    </span>
                  </button>
                  <div class="s-list__end">
                    <span class="s-list__value">{{ getItemDisplayPrice(item) }}</span>
                    <InventoryStatusBadge :badge="getItemAvailability(item)" :inline-meta="false" />
                  </div>
                  <SIconButton
                    label="Product actions"
                    size="sm"
                    :disabled="isInventoryItemLocked(item)"
                    :data-item-actions-anchor="item.id"
                    aria-haspopup="menu"
                    :aria-expanded="openItemMenuId === item.id"
                    @click="toggleItemMenu(item.id)"
                  >
                    <EllipsisVertical :size="16" :stroke-width="2" aria-hidden="true" />
                  </SIconButton>
                </div>
              </li>
            </ul>
          </SCard>

          <!-- Tablet and desktop: shelf -->
          <div v-if="itemsViewMode === 'shelf'" class="s-product-grid s-hide-sm s-view-swap">
            <button
              v-for="item in paginatedItems"
              :key="item.id"
              type="button"
              class="s-product-card"
              :class="{ 's-product-card--flash': flashItemId === item.id }"
              @click="openMobileItemDetail(item)"
            >
              <span class="s-product-card__name">{{ getItemPrimaryLabel(item) }}</span>
              <span class="s-product-card__price">{{ getItemDisplayPrice(item) }}</span>
              <span class="s-product-card__foot">
                <InventoryStatusBadge :badge="getItemAvailability(item)" :inline-meta="false" />
                <span
                  v-if="item.sku || item.serialNumber || item.serialNo"
                  class="s-product-card__ref"
                >
                  {{ item.sku || item.serialNumber || item.serialNo }}
                </span>
              </span>
            </button>
          </div>

          <!-- Tablet and desktop: table -->
          <div v-else class="s-table-wrap s-hide-sm s-view-swap">
            <table class="s-table">
              <thead>
                <tr>
                  <th v-if="showBulkRowSelection" scope="col" class="s-table__check">
                    <SCheckbox
                      :model-value="allSelectableItemsSelected"
                      aria-label="Select all products"
                      @update:model-value="(checked) => toggleSelectAll(checked)"
                    />
                  </th>
                  <th
                    v-for="column in columns"
                    :key="column.key"
                    scope="col"
                    :class="{ 's-table__num': isNumericItemColumn(column) }"
                    :aria-sort="column.sortable ? itemAriaSort(column.key) : undefined"
                  >
                    <SSortHeader
                      v-if="column.sortable"
                      :label="column.label"
                      :direction="itemSortDirection(column.key)"
                      :align="isNumericItemColumn(column) ? 'end' : 'start'"
                      @sort="toggleSort(column.key)"
                    />
                    <template v-else>{{ column.label }}</template>
                  </th>
                  <th v-if="canManageInventoryItems" scope="col" class="s-table__actions">
                    <span class="ds-sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="item in paginatedItems"
                  :key="item.id"
                  :data-item-row="item.id"
                  :class="{
                    's-table__row--flash': flashItemId === item.id,
                    's-table__row--selected': isItemSelected(item),
                  }"
                >
                  <td v-if="showBulkRowSelection" class="s-table__check">
                    <SCheckbox
                      :model-value="isItemSelected(item)"
                      :disabled="isInventoryItemLocked(item)"
                      :aria-label="`Select ${getItemPrimaryLabel(item)}`"
                      @update:model-value="(checked) => toggleItemSelection(item, checked)"
                    />
                  </td>
                  <td
                    v-for="(column, colIndex) in columns"
                    :key="column.key"
                    :class="{ 's-table__num': isNumericItemColumn(column) }"
                  >
                    <!-- Inline edit (large screens); blur or Enter saves, Escape cancels -->
                    <div
                      v-if="
                        isLargeScreen &&
                        canManageInventoryItems &&
                        !isInventoryItemLocked(item) &&
                        isColumnEditable(column) &&
                        isEditingCell(item, column.key)
                      "
                      ref="inlineEditCellRef"
                      class="s-inline-edit"
                    >
                      <input
                        ref="inlineEditInputRef"
                        v-model="inlineEditValue"
                        type="text"
                        class="s-inline-edit__input"
                        :aria-label="`${column.label} for ${getItemPrimaryLabel(item)}`"
                        :inputmode="
                          column.type === 'currency' ||
                          column.type === 'number' ||
                          column.key.toLowerCase().includes('price')
                            ? 'decimal'
                            : 'text'
                        "
                        @blur="saveInlineEdit"
                        @keydown.enter="saveInlineEdit"
                        @keydown.esc="cancelInlineEdit"
                        @click.stop
                      />
                    </div>
                    <div
                      v-else
                      class="s-cell"
                      :class="{
                        's-cell--editable':
                          isLargeScreen &&
                          canManageInventoryItems &&
                          !isInventoryItemLocked(item) &&
                          isColumnEditable(column),
                      }"
                      @click="startInlineEdit(item, column)"
                    >
                      <template v-if="colIndex === 0">
                        <span
                          class="s-table__primary s-cell__name"
                          :title="getItemPrimaryLabel(item)"
                        >
                          {{ getItemPrimaryLabel(item) }}
                        </span>
                      </template>
                      <template v-else-if="isInventoryUnitCostColumn(column)">
                        <template v-if="getItemCostForDisplay(item) !== undefined">
                          {{ formatCurrency(getItemCostForDisplay(item)!) }}
                        </template>
                        <span v-else class="s-table__muted">{{ EMPTY_CELL }}</span>
                      </template>
                      <template v-else-if="isInventorySellPriceColumn(column)">
                        <InventoryPriceChange
                          v-if="getCheckoutPriceChange(item)"
                          v-bind="getCheckoutPriceChange(item)!"
                        />
                        <span v-else-if="item.discountedPrice !== undefined" class="s-price">
                          <span class="s-price__now">{{
                            formatCurrency(item.discountedPrice)
                          }}</span>
                          <span v-if="getItemDiscountLabel(item)" class="s-price__off">
                            {{ getItemDiscountLabel(item) }}
                          </span>
                          <s class="s-price__was">
                            {{ formatCurrency(item.originalPrice || item[column.key] || 0) }}
                          </s>
                        </span>
                        <SBadge
                          v-else-if="isItemMissingPrice(item, column)"
                          tone="warning"
                          title="Set a Unit Price before this product can be sold"
                        >
                          No price
                        </SBadge>
                        <template v-else>{{ formatCurrency(item[column.key] || 0) }}</template>
                      </template>
                      <template v-else-if="'type' in column && column.type === 'number'">
                        {{ formatNumber(item[column.key]) }}
                      </template>
                      <template
                        v-else-if="
                          ('type' in column && column.type === 'date') ||
                          column.key === 'dateIn' ||
                          column.key === 'dateOut'
                        "
                      >
                        <template v-if="item[column.key]">
                          <span
                            v-if="itemEventWhen(column.key, item[column.key])"
                            :title="itemEventWhen(column.key, item[column.key])!.title"
                            >{{ itemEventWhen(column.key, item[column.key])!.label }}</span
                          >
                          <template v-else>{{ formatItemDate(item[column.key]) }}</template>
                        </template>
                        <span v-else class="s-table__muted">{{ EMPTY_CELL }}</span>
                      </template>
                      <template v-else-if="column.key === 'margin'">
                        <span
                          v-if="getItemGrossProfit(item) !== null"
                          :class="getItemGrossProfit(item)! < 0 ? 's-table__error' : 's-table__muted'"
                        >
                          {{ getItemProfitLabel(item) }} ·
                          {{ formatMarginPercent(getItemMarginPercent(item)) }}
                        </span>
                        <span v-else class="s-table__muted">{{ EMPTY_CELL }}</span>
                      </template>
                      <template v-else-if="column.key === 'source'">
                        <InventorySourceBadge
                          v-if="getItemSourceBadge(item)"
                          :badge="getItemSourceBadge(item)!"
                        />
                        <span v-else class="s-table__muted">Stock</span>
                      </template>
                      <template v-else-if="column.key === 'availability'">
                        <InventoryStatusBadge :badge="getItemAvailability(item)" />
                      </template>
                      <template v-else-if="'type' in column && column.type === 'boolean'">
                        <SBadge :tone="item[column.key] ? 'success' : 'neutral'">
                          {{ item[column.key] ? 'Yes' : 'No' }}
                        </SBadge>
                      </template>
                      <span
                        v-else
                        class="s-cell__text"
                        :title="String(getItemDisplayValue(item[column.key]) ?? '')"
                      >
                        {{ getItemDisplayValue(item[column.key]) }}
                      </span>
                    </div>
                  </td>
                  <td v-if="canManageInventoryItems" class="s-table__actions">
                    <SIconButton
                      label="Product actions"
                      size="sm"
                      :disabled="isInventoryItemLocked(item)"
                      :data-item-actions-anchor="item.id"
                      aria-haspopup="menu"
                      :aria-expanded="openItemMenuId === item.id"
                      @click="toggleItemMenu(item.id)"
                    >
                      <EllipsisVertical :size="16" :stroke-width="2" aria-hidden="true" />
                    </SIconButton>
                  </td>
                </tr>
              </tbody>
              <!-- What every product matching the filters adds up to (not just this page) -->
              <tfoot v-if="itemTotals" class="s-table__totals">
                <tr>
                  <td v-if="showBulkRowSelection" class="s-table__check" />
                  <td
                    v-for="(column, colIndex) in columns"
                    :key="column.key"
                    :class="{ 's-table__num': isNumericItemColumn(column) }"
                  >
                    <span v-if="colIndex === 0" class="s-table__totals-label">
                      {{ itemTotals.count }} {{ itemTotals.count === 1 ? 'product' : 'products' }}
                    </span>
                    <span
                      v-else-if="column.key === itemTotalsQuantityKey && itemTotals.units !== null"
                      class="s-table__totals-value"
                      >{{ formatNumber(itemTotals.units) }}</span
                    >
                    <template v-else-if="column.key.toLowerCase() === 'price' && canViewFinancials">
                      <span class="s-table__totals-value">{{
                        formatCurrency(itemTotals.value)
                      }}</span>
                      <span class="s-table__totals-note"> in stock</span>
                    </template>
                  </td>
                  <td v-if="canManageInventoryItems" class="s-table__actions" />
                </tr>
              </tfoot>
            </table>
          </div>

          <SPagination
            :current-page="currentPage"
            :page-size="itemsPerPage"
            :page-size-options="pageSizeOptions"
            @update:page-size="onItemsPageSizeChange"
            :total="paginationTotal"
            label="Products pagination"
            @page-change="handlePageChange"
          />
        </template>
      </section>
    </template>

    <!-- Hidden file input for import -->
    <input
      v-if="canManageInventoryItems"
      ref="fileInputRef"
      type="file"
      accept=".xlsx,.xls"
      hidden
      @change="handleFileImport"
    />

    <!-- Mobile: read-only product details (matches desktop columns) -->
    <component
      :is="isDetailPage ? SPageFlow : SDialog"
      v-if="!isEditPage"
      placement="right"
      v-model:open="showMobileItemDetailPanel"
      :back="isDetailPage ? { to: route.path, label: folder?.name || 'Category' } : undefined"
      :title="
        isDetailPage && mobileDetailItem ? getItemPrimaryLabel(mobileDetailItem) : 'Product details'
      "
      :description="
        mobileDetailItem
          ? `${folder?.name || 'Category'} · ${formatAvailabilityLabel(
              getItemAvailability(mobileDetailItem)
            )}`
          : undefined
      "
      @update:open="(open: boolean) => { if (!open) mobileDetailItem = null }"
    >
      <div v-if="mobileDetailItem" class="s-form">
        <div v-if="isItemOutOnSellerLoan(mobileDetailItem)" class="s-callout s-inv-loan">
          <p class="s-inv-loan__title">Stock loan</p>
          <p v-if="mobileDetailItem.sellerLoanPartyName">
            {{ mobileDetailItem.sellerLoanPartyName }}
          </p>
          <p v-if="mobileDetailItem.sellerLoanPartyPhone" class="s-inv-detail__strong">
            {{ mobileDetailItem.sellerLoanPartyPhone }}
          </p>
        </div>
        <dl class="s-inv-detail">
          <div v-for="(column, colIndex) in columns" :key="column.key" class="s-inv-detail__row">
            <dt>
              {{ column.label }}
            </dt>
            <dd>
              <template v-if="colIndex === 0">
                <span class="s-inv-detail__strong">{{
                  getItemPrimaryLabel(mobileDetailItem)
                }}</span>
              </template>
              <template v-else>
                <div v-if="isInventoryUnitCostColumn(column)">
                  <span v-if="getItemCostForDisplay(mobileDetailItem) !== undefined">
                    {{ formatCurrency(getItemCostForDisplay(mobileDetailItem)!) }}
                  </span>
                  <span v-else class="s-inv-detail__muted">-</span>
                </div>
                <div v-else-if="isInventorySellPriceColumn(column)">
                  <dl v-if="mobilePriceChange" class="s-inv-price-change">
                    <div>
                      <dt>Sold for</dt>
                      <dd class="s-inv-detail__strong">
                        {{ formatCurrency(mobilePriceChange.sold) }}
                        <span
                          :class="
                            mobilePriceChange.sold > mobilePriceChange.initial
                              ? 's-inv-price-change__up'
                              : 's-inv-price-change__down'
                          "
                        >
                          {{ mobilePriceChange.sold > mobilePriceChange.initial ? '↑' : '↓' }}
                          {{ priceChangePercent(mobilePriceChange) }}
                        </span>
                      </dd>
                    </div>
                    <div>
                      <dt>Initial</dt>
                      <dd>{{ formatCurrency(mobilePriceChange.initial) }}</dd>
                    </div>
                    <div>
                      <dt>Changed by</dt>
                      <dd>{{ mobilePriceChange.by }}</dd>
                    </div>
                    <div v-if="mobilePriceChange.receiptId">
                      <dt>Sale</dt>
                      <dd>
                        <NuxtLink :to="mobilePriceChange.receiptTo" class="s-link">{{
                          receiptNumberFor(mobilePriceChange.receiptId)
                        }}</NuxtLink>
                        <template v-if="mobilePriceChange.soldOn">
                          · {{ mobilePriceChange.soldOn }}
                        </template>
                      </dd>
                    </div>
                  </dl>
                  <template v-else-if="mobileDetailItem.discountedPrice !== undefined">
                    <div class="s-inv-detail__price">
                      <span class="s-inv-detail__strong">
                        {{ formatCurrency(mobileDetailItem.discountedPrice) }}
                      </span>
                      <span
                        v-if="getItemDiscountLabel(mobileDetailItem)"
                        class="s-inv-detail__discount"
                      >
                        {{ getItemDiscountLabel(mobileDetailItem) }}
                      </span>
                    </div>
                    <span class="s-inv-detail__was">
                      {{
                        formatCurrency(
                          mobileDetailItem.originalPrice || mobileDetailItem[column.key] || 0
                        )
                      }}
                    </span>
                  </template>
                  <SBadge v-else-if="isItemMissingPrice(mobileDetailItem, column)" tone="warning">
                    No price
                  </SBadge>
                  <span v-else class="s-inv-detail__strong">{{
                    formatCurrency(mobileDetailItem[column.key] || 0)
                  }}</span>
                </div>
                <div v-else-if="'type' in column && column.type === 'number'">
                  {{ formatNumber(mobileDetailItem[column.key]) }}
                </div>
                <div v-else-if="'type' in column && column.type === 'date'">
                  <span v-if="mobileDetailItem[column.key]">{{
                    formatItemDate(mobileDetailItem[column.key])
                  }}</span>
                  <span v-else class="s-inv-detail__muted">-</span>
                </div>
                <div v-else-if="column.key === 'dateIn' || column.key === 'dateOut'">
                  <span v-if="mobileDetailItem[column.key]">{{
                    formatItemDate(mobileDetailItem[column.key])
                  }}</span>
                  <span v-else class="s-inv-detail__muted">-</span>
                </div>
                <div v-else-if="column.key === 'margin'">
                  <span :class="inventoryMarginClass(mobileDetailItem)">
                    {{ getItemMarginLabel(mobileDetailItem) }}
                  </span>
                </div>
                <div v-else-if="column.key === 'source'">
                  <InventorySourceBadge
                    v-if="getItemSourceBadge(mobileDetailItem)"
                    :badge="getItemSourceBadge(mobileDetailItem)!"
                  />
                  <span v-else class="s-inv-detail__muted">Stock</span>
                </div>
                <div v-else-if="column.key === 'availability'">
                  <InventoryStatusBadge :badge="getItemAvailability(mobileDetailItem)" />
                </div>
                <SBadge
                  v-else-if="'type' in column && column.type === 'boolean'"
                  :tone="mobileDetailItem[column.key] ? 'success' : 'neutral'"
                >
                  {{ mobileDetailItem[column.key] ? 'Yes' : 'No' }}
                </SBadge>
                <div v-else class="s-inv-detail__text">
                  {{ getItemDisplayValue(mobileDetailItem[column.key]) }}
                </div>
              </template>
            </dd>
          </div>
        </dl>
      </div>
      <template v-if="isDetailPage && mobileDetailItem" #aside>
        <section class="s-flow-history" aria-label="History">
          <h3 class="s-flow-cart__title">History</h3>
          <ItemTimelineModal
            :model-value="false"
            inline
            :item="mobileDetailItem"
            :folder-name="folder?.name"
          />
        </section>
      </template>
      <template v-if="isDetailPage && mobileDetailItem" #footer>
        <SButton @click="showMobileItemDetailPanel = false">Close</SButton>
        <SButton variant="primary" @click="handleEditItem(mobileDetailItem)">Edit product</SButton>
      </template>
    </component>

    <!-- Add and edit products: a full page on desktop (?view=add, ?editing=<id>), a slide-over on phones -->
    <component
      :is="isItemPage ? SPageFlow : SDialog"
      placement="right"
      :back="isItemPage ? itemPageBack : undefined"
      v-model:open="showAddItemModal"
      :title="
        editingItem
          ? 'Edit product'
          : folder?.hasSerialNumbers && !editingItem
          ? 'Add products with serial numbers'
          : 'Add product'
      "
      :description="
        folder?.hasSerialNumbers && !editingItem
          ? 'Enter shared details, then add serial numbers.'
          : editingItem
          ? 'Update product details.'
          : 'Add a new product to this category.'
      "
    >
      <form
        id="inventory-item-form"
        :class="folder?.hasSerialNumbers && !editingItem ? drawerFillClass : 's-form'"
        @submit.prevent="handleSaveItem"
      >
        <!-- Bulk add mode for serial numbers -->
        <template v-if="folder?.hasSerialNumbers && !editingItem">
          <SStep
            :number="1"
            title="Enter what these products have in common"
            hint="You type these once and they're copied to every product."
            :done="bulkSharedDetailsReady"
          >
            <div class="s-form-pair">
              <SInput
                v-model="itemForm.brand"
                label="Product model"
                required
                placeholder="Enter product model"
              />
              <template
                v-for="field in effectiveTemplateFields.filter(
                  (f) =>
                    f.name !== 'serialNo' &&
                    f.name !== 'serialNumber' &&
                    f.name !== 'brand' &&
                    f.name !== 'model' &&
                    !bulkUniqueFieldNames.has(f.name)
                )"
                :key="field.id"
              >
                <SInput
                  v-if="field.type === 'number'"
                  v-model.number="itemForm[field.name]"
                  type="number"
                  :label="field.label || field.name"
                  :required="field.required"
                  :placeholder="field.placeholder || `Enter ${field.label || field.name}`"
                />
                <SInput
                  v-else-if="field.type === 'currency'"
                  v-model.number="itemForm[field.name]"
                  type="number"
                  inputmode="decimal"
                  step="0.01"
                  min="0"
                  :label="field.label || field.name"
                  :required="field.required"
                  :placeholder="field.placeholder || '0.00'"
                >
                  <template #prefix>{{ currencySymbol }}</template>
                </SInput>
                <SSelect
                  v-else-if="field.type === 'select' && field.options"
                  v-model="itemForm[field.name]"
                  :label="field.label || field.name"
                  :required="field.required"
                  :options="itemSelectFieldOptions(field)"
                />
                <SField
                  v-else-if="field.type === 'date'"
                  :label="field.label || field.name"
                  :required="field.required"
                >
                  <template #default="{ id: controlId, describedBy }">
                    <div class="s-control">
                      <input
                        :id="controlId"
                        v-model="itemForm[field.name]"
                        type="date"
                        class="s-control__input"
                        :required="field.required"
                        :aria-describedby="describedBy"
                      />
                    </div>
                  </template>
                </SField>
                <SCheckbox
                  v-else-if="field.type === 'boolean'"
                  v-model="itemForm[field.name]"
                  :label="field.label || field.name"
                />
                <SInput
                  v-else
                  v-model="itemForm[field.name]"
                  :label="field.label || field.name"
                  :required="field.required"
                  :placeholder="field.placeholder || `Enter ${field.label || field.name}`"
                />
              </template>
              <InventoryUnitCostField
                v-if="showStandaloneUnitCostField"
                :model-value="itemForm.unitCost ?? null"
                :sell-price="getItemSellPrice(itemForm as InventoryItem)"
                @update:model-value="(value) => (itemForm.unitCost = value)"
              />
            </div>
          </SStep>

          <!-- Serial numbers fill the remaining drawer height -->
          <SStep
            :number="2"
            title="Add a serial number for each product"
            :hint="
              bulkUniqueFields.length > 0
                ? `Each serial number becomes its own product, with its own ${bulkUniqueFieldLabels}.`
                : 'Each serial number becomes its own product.'
            "
            :done="validBulkSerialNumbers.length > 0"
          >
            <template v-if="validBulkSerialNumbers.length > 0" #aside>
              <span class="s-step__count">{{ validBulkSerialNumbers.length }} added</span>
            </template>
            <p v-if="serialNumbers.length === 0" :class="emptyStateClass">
              No serial numbers yet. Select “Add serial number” to start.
            </p>
            <SerialUniqueRows
              v-else
              v-model:serials="serialNumbers"
              v-model:values="serialUniqueValues"
              :class="drawerFillScrollClass"
              :unique-fields="bulkUniqueFields"
              @remove="removeSerialNumber"
            />
            <div class="s-inv-actions">
              <SButton size="sm" @click="addSerialNumber">
                <template #leading>
                  <Plus :size="16" :stroke-width="2" aria-hidden="true" />
                </template>
                Add serial number
              </SButton>
            </div>
          </SStep>
        </template>

        <!-- Single item mode (add or edit) -->
        <template v-else>
          <div v-if="effectiveTemplateFields.length > 0" class="s-form-pair">
            <template v-for="field in effectiveTemplateFields" :key="field.id">
              <SInput
                v-if="field.type === 'number'"
                v-model.number="itemForm[field.name]"
                type="number"
                :label="field.label || field.name"
                :required="field.required"
                :placeholder="field.placeholder || `Enter ${field.label || field.name}`"
              />
              <SInput
                v-else-if="field.type === 'currency'"
                v-model.number="itemForm[field.name]"
                type="number"
                inputmode="decimal"
                step="0.01"
                min="0"
                :label="field.label || field.name"
                :required="field.required"
                :placeholder="field.placeholder || '0.00'"
              >
                <template #prefix>{{ currencySymbol }}</template>
              </SInput>
              <SSelect
                v-else-if="field.type === 'select' && field.options"
                v-model="itemForm[field.name]"
                :label="field.label || field.name"
                :required="field.required"
                :options="itemSelectFieldOptions(field)"
              />
              <SField
                v-else-if="field.type === 'date'"
                :label="field.label || field.name"
                :required="field.required"
              >
                <template #default="{ id: controlId, describedBy }">
                  <div class="s-control">
                    <input
                      :id="controlId"
                      v-model="itemForm[field.name]"
                      type="date"
                      class="s-control__input"
                      :required="field.required"
                      :aria-describedby="describedBy"
                    />
                  </div>
                </template>
              </SField>
              <SCheckbox
                v-else-if="field.type === 'boolean'"
                v-model="itemForm[field.name]"
                :label="field.label || field.name"
              />
              <SInput
                v-else
                v-model="itemForm[field.name]"
                :label="field.label || field.name"
                :required="field.required"
                :placeholder="field.placeholder || `Enter ${field.label || field.name}`"
              />
            </template>
            <InventoryUnitCostField
              v-if="showStandaloneUnitCostField"
              :model-value="itemForm.unitCost ?? null"
              :sell-price="getItemSellPrice(itemForm as InventoryItem)"
              @update:model-value="(value) => (itemForm.unitCost = value)"
            />
          </div>
          <p v-else :class="emptyStateClass">
            No template fields for this category yet. Edit the category to add fields.
          </p>
        </template>
      </form>

      <template #footer>
        <SStepSummary v-if="folder?.hasSerialNumbers && !editingItem">
          <template v-if="!bulkSharedDetailsReady">
            Start with the details these products have in common.
          </template>
          <template v-else-if="validBulkSerialNumbers.length === 0">
            Now add a serial number for each product.
          </template>
          <template v-else-if="!isItemDrawerValid">
            Fill in the remaining required details for each product.
          </template>
          <template v-else>
            <strong>{{ validBulkSerialNumbers.length }}</strong>
            {{ validBulkSerialNumbers.length === 1 ? 'product' : 'products' }}
            <template v-if="String(itemForm.brand ?? '').trim()">
              ({{ String(itemForm.brand).trim() }})
            </template>
            will be added to {{ folder?.name || 'this category' }}.
          </template>
        </SStepSummary>
        <SDialogActions @cancel="handleCancelItem">
          <template #primary>
            <SButton
              variant="primary"
              type="submit"
              form="inventory-item-form"
              :disabled="!isItemDrawerValid || isSavingItem"
              :loading="isSavingItem"
            >
              {{
                editingItem
                  ? isSavingItem
                    ? 'Updating…'
                    : 'Update product'
                  : folder?.hasSerialNumbers && !editingItem
                  ? isSavingItem
                    ? `Adding ${validBulkSerialNumbers.length}…`
                    : validBulkSerialNumbers.length > 0
                    ? `Add ${validBulkSerialNumbers.length} product${
                        validBulkSerialNumbers.length !== 1 ? 's' : ''
                      }`
                    : 'Add products'
                  : isSavingItem
                  ? 'Adding…'
                  : 'Add product'
              }}
            </SButton>
          </template>
        </SDialogActions>
      </template>
    </component>

    <!-- Discount Modal -->
    <DiscountModal
      v-model="showDiscountModal"
      :item="selectedItemForDiscount"
      :folder-id="folderId"
      @discount-applied="handleDiscountApplied"
    />

    <BulkPriceModal
      v-if="canManageInventoryItems"
      v-model="showBulkPriceModal"
      :folder-id="folderId"
      :selected-items="selectedItemsEligibleForSellerLoan"
      :can-edit-cost="canViewProfitAndCost"
      @applied="handleBulkPriceApplied"
    />

    <ImportPriceUpdatesDialog
      v-if="importPricePrompt"
      :open="true"
      :updates="importPricePrompt.match.updates"
      :locked-count="importPricePrompt.match.lockedCount"
      :matched-row-count="importPricePrompt.match.matchedRows.size"
      :has-serial-numbers="!!folder?.hasSerialNumbers"
      :can-see-cost="canViewProfitAndCost"
      @confirm="answerImportPricePrompt(true)"
      @skip="answerImportPricePrompt(false)"
    />

    <!-- Bulk Discount Modal -->
    <BulkDiscountModal
      v-model="showBulkDiscountModal"
      :selected-items="selectedItemsForBulk"
      :folder-id="folderId"
      @discount-applied="handleBulkDiscountApplied"
    />

    <CreateSellerLoanModal
      v-model="showCreateSellerLoanModal"
      :items="createSellerLoanModalItems"
      :folder-id="folderId"
      @success="handleSellerLoanSuccess"
    />

    <!-- Delete Item Modal -->
    <DeleteItemModal
      v-model="showDeleteItemModal"
      :item="selectedItemForDelete"
      :item-name="selectedItemForDelete ? getItemDisplayName(selectedItemForDelete) : ''"
      @deleted="handleConfirmDeleteItem"
    />

    <!-- Bulk Delete Modal -->
    <BulkDeleteConfirmModal
      v-model="showBulkDeleteModal"
      v-model:confirmed="bulkDeleteConfirmed"
      title="Delete selected products"
      entity-label="product"
      :count="selectedItemsForBulk.length"
      :item-names="selectedItemsForBulk.map((i) => getItemDisplayName(i))"
      warning="The selected products are removed from inventory. A copy of each is kept in Returns so they can be traced or restored."
      confirm-label="I understand these products will be removed from inventory."
      :loading="isBulkDeleting"
      :blocked="!isDeleteWhyComplete(bulkDeleteWhy)"
      @update:model-value="
        (v) => {
          if (!v) bulkDeleteConfirmed = false
        }
      "
      @confirm="handleConfirmBulkDelete"
    >
      <DeleteReasonFields v-model="bulkDeleteWhy" :count="selectedItemsForBulk.length" />
    </BulkDeleteConfirmModal>

    <!-- Stock count lowered by an edit: say why, so the missing units are traced -->
    <SDialog
      :open="!!countReduction"
      size="sm"
      title="Why is the count lower?"
      :description="
        countReduction
          ? `${countReduction.name}: ${countReduction.before} → ${countReduction.after} (${countReduction.drop} fewer)`
          : undefined
      "
      @update:open="(v: boolean) => !v && resolveCountReduction(null)"
    >
      <div class="s-form">
        <SField label="Reason" required>
          <SSelect v-model="countReductionWhy.reason" :options="countReductionOptions" />
        </SField>
        <SField label="Note" :hint="countReductionWhy.reason === 'other' ? 'Required' : 'Optional'">
          <STextarea v-model="countReductionWhy.note" :rows="2" maxlength="500" />
        </SField>
        <p class="s-callout">
          The {{ countReduction?.drop }} missing unit{{ countReduction?.drop === 1 ? '' : 's' }}
          will be recorded in Returns → Stock out log. Damaged or lost? Cancel and use
          <strong>Write off as a loss</strong> instead, so the cost shows in Reports.
        </p>
      </div>
      <template #footer>
        <SDialogActions
          primary-label="Save"
          :primary-disabled="
            countReductionWhy.reason === 'other' && countReductionWhy.note.trim().length < 3
          "
          @cancel="resolveCountReduction(null)"
          @primary="
            resolveCountReduction({
              reason: countReductionWhy.reason,
              note: countReductionWhy.note.trim() || undefined,
            })
          "
        />
      </template>
    </SDialog>

    <!-- Duplicate Item Modal (multiple serial numbers) -->
    <SDialog
      v-model:open="showDuplicateModal"
      title="Duplicate product"
      description="Add one or more new serial numbers. Each will create a copy of this product; serial numbers must be unique."
      size="sm"
      @update:open="(v: boolean) => { showDuplicateModal = v }"
    >
      <form id="duplicate-item-form" class="s-form" @submit.prevent="handleConfirmDuplicate">
        <div class="s-inv-row-head">
          <span class="s-field__label">New serial numbers</span>
          <SButton size="sm" @click="addDuplicateSerialNumber">
            <template #leading>
              <Plus :size="16" :stroke-width="2" aria-hidden="true" />
            </template>
            Add
          </SButton>
        </div>
        <p v-if="duplicateSerialNumbers.length === 0" :class="emptyStateClass">
          No serial numbers. Select “Add” to enter one or more.
        </p>
        <SerialUniqueRows
          v-else
          v-model:serials="duplicateSerialNumbers"
          v-model:values="duplicateUniqueValues"
          :unique-fields="bulkUniqueFields"
          @remove="removeDuplicateSerialNumber"
        />
      </form>

      <template #footer>
        <SDialogActions
          @cancel="
            () => {
              showDuplicateModal = false
              clearDuplicateModal()
            }
          "
        >
          <template #primary>
            <SButton
              variant="primary"
              type="submit"
              form="duplicate-item-form"
              :loading="isDuplicating"
              :disabled="!hasValidDuplicateSerials"
            >
              Duplicate {{ validDuplicateSerialsCount }} product{{
                validDuplicateSerialsCount !== 1 ? 's' : ''
              }}
            </SButton>
          </template>
        </SDialogActions>
      </template>
    </SDialog>

    <!-- Item Timeline Modal -->
    <ItemTimelineModal
      v-model="showTimelineModal"
      :item="selectedItemForTimeline"
      :folder-name="folder?.name"
    />

    <SMenu
      :open="Boolean(openItemMenuId && itemForOpenMenu && itemMenuFixedStyle)"
      :style="itemMenuFixedStyle"
      menu-id="inventory-item"
      label="Product actions"
      @close="closeItemMenu"
    >
      <SMenuItem
        label="View details"
        :icon="Eye"
        @select="runItemMenuAction(openMobileItemDetail)"
      />
      <SMenuItem
        label="History"
        :icon="HistoryIcon"
        @select="runItemMenuAction(handleViewTimeline)"
      />
      <template v-if="itemForOpenMenu && !isInventoryItemLocked(itemForOpenMenu)">
        <SMenuItem label="Edit" :icon="Pencil" @select="runItemMenuAction(handleEditItem)" />
        <SMenuItem
          :label="
            itemForOpenMenu.discountedPrice !== undefined ? 'Change discount' : 'Add discount'
          "
          :icon="Tag"
          @select="runItemMenuAction(handleApplyDiscount)"
        />
        <SMenuItem
          v-if="canLoanToSellerUi"
          label="Stock loan"
          :icon="HandCoins"
          @select="handleLoanToSellerFromMenu(itemForOpenMenu)"
        />
        <SMenuItem
          v-if="canDuplicateByPlan"
          label="Duplicate"
          :icon="Copy"
          @select="runItemMenuAction(handleDuplicateItem)"
        />
        <SMenuItem
          v-if="canReturnToSupplier"
          label="Return to supplier"
          :icon="PackageX"
          @select="runItemMenuAction(openReturnToSupplier)"
        />
        <SMenuItem
          v-if="canWriteOff"
          label="Write off as a loss"
          :icon="PackageMinus"
          @select="runItemMenuAction(openWriteOff)"
        />
        <SMenuItem
          label="Delete"
          :icon="Trash2"
          danger
          @select="runItemMenuAction(handleDeleteItem)"
        />
      </template>
    </SMenu>

    <ReturnToSupplierDialog
      v-model:open="showReturnToSupplier"
      :item="returnToSupplierItem"
      @logged="onReturnedToSupplier"
    />
    <WriteOffDialog v-model:open="showWriteOff" :item="writeOffItem" @written="onWrittenOff" />

    <SMenu
      :open="Boolean(openSubfolderMenuId && subfolderForOpenMenu && subfolderMenuFixedStyle)"
      :style="subfolderMenuFixedStyle"
      menu-id="inventory-subfolder"
      label="Subcategory actions"
      @close="closeSubfolderMenu"
    >
      <SMenuItem label="Edit" :icon="Pencil" @select="handleEditSubfolderFromMenu" />
      <SMenuItem label="Delete" :icon="Trash2" danger @select="handleDeleteSubfolderFromMenu" />
    </SMenu>

    <DeleteFolderModal
      v-model="showDeleteSubfolderModal"
      :folder="selectedSubfolderForDelete"
      @deleted="handleConfirmDeleteSubfolder"
    />

    <BulkDeleteConfirmModal
      v-model="showBulkDeleteSubfoldersModal"
      v-model:confirmed="bulkDeleteSubfoldersConfirmed"
      title="Delete selected subcategories"
      entity-label="subcategory"
      entity-label-plural="subcategories"
      :count="selectedSubfoldersForBulk.length"
      :item-names="selectedSubfoldersForBulk.map((f) => f.name)"
      warning="This permanently deletes the selected subcategories and every product inside them. This cannot be undone."
      :impact-summary="`Delete ${selectedSubfoldersForBulk.length} ${
        selectedSubfoldersForBulk.length === 1 ? 'subcategory' : 'subcategories'
      } and all products inside`"
      confirm-label="I understand these subcategories and their products will be permanently deleted."
      :loading="isBulkDeletingSubfolders"
      @update:model-value="
        (v) => {
          if (!v) bulkDeleteSubfoldersConfirmed = false
        }
      "
      @confirm="handleConfirmBulkDeleteSubfolders"
    />

    <component
      :is="isSubcategoryPage ? SPageFlow : SDialog"
      placement="right"
      :back="
        isSubcategoryPage
          ? { to: subcategoryPageBack, label: folder?.name || 'Category' }
          : undefined
      "
      v-model:open="showSubcategoryModal"
      size="md"
      :title="editingSubfolder ? 'Edit subcategory' : 'Add subcategories'"
    >
      <SForm id="subcategory-drawer-form" @submit="handleSaveSubcategory">
        <SFormSection v-if="editingSubfolder">
          <SField label="Subcategory name" required>
            <SInput v-model="subcategoryForm.name" required placeholder="e.g. Corolla" />
          </SField>
          <SField label="Description">
            <STextarea v-model="subcategoryForm.description" :rows="2" placeholder="Optional" />
          </SField>
        </SFormSection>

        <!-- New: as many as you like at once. Pasting a list makes one row per line. -->
        <SFormSection v-else>
          <p class="s-subcat-rows__hint">
            Add one or more. Tip: paste a list of names to fill several rows at once.
          </p>
          <ol class="s-subcat-rows">
            <li v-for="(row, index) in subcategoryRows" :key="row.key" class="s-subcat-row">
              <div class="s-subcat-row__top">
                <span class="s-subcat-row__num">Subcategory {{ index + 1 }}</span>
                <SIconButton
                  v-if="subcategoryRows.length > 1"
                  size="sm"
                  :label="`Remove subcategory ${index + 1}`"
                  @click="removeSubcategoryRow(index)"
                >
                  <Trash2 :size="16" :stroke-width="1.75" aria-hidden="true" />
                </SIconButton>
              </div>
              <SInput
                :ref="(el) => setSubcategoryNameRef(el, index)"
                v-model="row.name"
                :aria-label="`Subcategory ${index + 1} name`"
                placeholder="Name, e.g. Corolla"
                @paste="(event: ClipboardEvent) => pasteSubcategoryNames(event, index)"
              />
              <SInput
                v-model="row.description"
                :aria-label="`Subcategory ${index + 1} description`"
                placeholder="Description (optional)"
              />
            </li>
          </ol>
          <SButton variant="secondary" class="s-subcat-rows__add" @click="addSubcategoryRow()">
            <template #leading><Plus :size="16" :stroke-width="2" aria-hidden="true" /></template>
            Add another subcategory
          </SButton>
        </SFormSection>
      </SForm>
      <template #footer>
        <SDialogActions @cancel="showSubcategoryModal = false">
          <template #primary>
            <SButton
              variant="primary"
              type="submit"
              form="subcategory-drawer-form"
              :loading="isSavingSubcategory"
              :disabled="
                editingSubfolder ? !subcategoryForm.name.trim() : filledSubcategoryRows.length === 0
              "
            >
              {{
                editingSubfolder
                  ? 'Save changes'
                  : filledSubcategoryRows.length > 1
                  ? `Create ${filledSubcategoryRows.length} subcategories`
                  : 'Create subcategory'
              }}
            </SButton>
          </template>
        </SDialogActions>
      </template>
    </component>
  </div>
</template>

<script setup lang="ts">
import { withViewTransition } from '~/utils/view-transition'
import { useTablePageSize } from '~/composables/useTablePageSize'
import SDialog from '~/components/s/SDialog.vue'
import SPageFlow from '~/components/s/SPageFlow.vue'
import SDialogActions from '~/components/s/SDialogActions.vue'
import SForm from '~/components/s/SForm.vue'
import SFormSection from '~/components/s/SFormSection.vue'
import SStep from '~/components/s/SStep.vue'
import SStepSummary from '~/components/s/SStepSummary.vue'
import STextarea from '~/components/s/STextarea.vue'
import BulkDeleteConfirmModal from '~/components/dashboard/BulkDeleteConfirmModal.vue'
import {
  ref,
  computed,
  reactive,
  onMounted,
  onBeforeUnmount,
  onActivated,
  watch,
  nextTick,
} from 'vue'
import { CubeIcon, FolderIcon } from '~/utils/app-icons'
import {
  useInventoryStore,
  type InventoryFolder,
  type InventoryItem,
  type TemplateField,
  type Template,
  SERVER_SALE_AND_TRANSFER_FIELDS,
} from '~/stores/inventory'
import { useReceiptsStore } from '~/stores/receipts'
import { useAuthStore } from '~/stores/auth'
import { useUserStore } from '~/stores/user'
import { useStoresStore } from '~/stores/stores'
import { usePermissions } from '~/composables/usePermissions'
import { planGateMessage } from '~/utils/plan-gate-message'
import { compareSortValues, sortableTime } from '~/utils/table-sort'
import { useSubscriptionFeatures } from '~/composables/useSubscriptionFeatures'
import { resolveEffectiveSubscriptionPlan } from '~/types/subscription'
import { useAppToast } from '~/composables/useAppToast'
import { usePreferences } from '~/composables/usePreferences'
import { useDashboardDrawerChrome } from '~/composables/useDashboardDrawerChrome'
import {
  folderHasChildren,
  folderShowsSubcategoryHub,
  getChildFolders,
  getFolderParent,
  isSubfolder,
  rollupFolderStats,
} from '~/utils/inventory-folder-tree'
import {
  computeFixedAnchoredMenuStyle,
  computeFixedMenuHorizontalStyle,
  getVisibleMenuAnchorElement,
  isInsideAnchoredMenu,
} from '~/utils/menuAnchor'
import { isNativePerfContext, scheduleNativeIdleWork } from '~/utils/capacitor-native-perf'
import { useDashboardPageRefreshRegister } from '~/composables/useDashboardPageRefresh'
import { computeFolderTotalValue } from '~/utils/inventory-folder-availability'
import { formatSaleWhen } from '~/utils/sale-display'
import { hasSaleUnitPrice } from '~/utils/inventory-item-price'
import { getInventoryItemDisplayName } from '~/composables/useInventoryItemDisplay'
import {
  AVAILABILITY_SORT_ORDER,
  availabilityBadgeForAwaitingPayment,
  availabilityBadgeForAvailable,
  availabilityBadgeForReturned,
  availabilityBadgeForInspection,
  isItemOnInspection,
  availabilityBadgeForSold,
  availabilityBadgeForStockLoan,
  isItemStockLoanPending,
  formatAvailabilityLabel,
  isItemAwaitingPayment,
  type InventoryAvailabilityStatus,
} from '~/utils/inventory-availability'
import { getInventorySourceBadge } from '~/utils/inventory-acquisition-source'
import {
  formatMarginPercent,
  getItemGrossProfit,
  getItemMarginPercent,
  getItemSellPrice,
  resolveItemUnitCost,
} from '~/utils/inventory-item-cost'
import { templateHasCostPriceField } from '~/utils/inventory-folder-profit'
import { formatDiscountPercent } from '~/utils/format-discount'
import {
  resolveSerialProductLine,
  serialProductCompositeKey,
} from '~/utils/inventory-serial-validation'
import * as XLSX from 'xlsx'
import DiscountModal from '~/components/inventory/DiscountModal.vue'
import BulkDiscountModal from '~/components/inventory/BulkDiscountModal.vue'
import BulkPriceModal from '~/components/inventory/BulkPriceModal.vue'
import InventoryPriceChange from '~/components/inventory/InventoryPriceChange.vue'
import { useDashboardPaths } from '~/composables/useDashboardPaths'
import { receiptNumberFor } from '~/utils/receipt-number'
import ImportPriceUpdatesDialog from '~/components/inventory/ImportPriceUpdatesDialog.vue'
import { friendlyErrorMessage } from '~/utils/friendly-error'
import {
  matchImportPriceUpdates,
  type ImportPriceMatch,
} from '~/utils/inventory-import-price-match'
import DeleteItemModal from '~/components/inventory/DeleteItemModal.vue'
import DeleteFolderModal from '~/components/inventory/DeleteFolderModal.vue'
import ItemTimelineModal from '~/components/inventory/ItemTimelineModal.vue'
import ReturnToSupplierDialog from '~/components/supplier-returns/ReturnToSupplierDialog.vue'
import WriteOffDialog from '~/components/write-offs/WriteOffDialog.vue'
import DeleteReasonFields from '~/components/inventory/DeleteReasonFields.vue'
import {
  COUNT_REDUCTION_REASON_LABELS,
  isDeleteWhyComplete,
  type CountReductionReason,
  type CountReductionWhy,
  type DeleteWhy,
} from '~/types/stock-removals'
import { bulkStockOf, countDrop } from '~/utils/stock-removal-records'
import CreateSellerLoanModal from '~/components/seller-loans/CreateSellerLoanModal.vue'
import InventoryCategoryCard from '~/components/inventory/InventoryCategoryCard.vue'
import InventoryCategoryAddCard from '~/components/inventory/InventoryCategoryAddCard.vue'
import {
  ChevronRight,
  Copy,
  Download,
  EllipsisVertical,
  Eye,
  FolderPlus,
  HandCoins,
  History as HistoryIcon,
  LayoutGrid,
  List,
  PackageMinus,
  PackagePlus,
  PackageX,
  Pencil,
  Plus,
  SearchX,
  Tag,
  Tags,
  Trash2,
  Upload,
} from '~/icons'
import SBadge from '~/components/s/SBadge.vue'
import SButton from '~/components/s/SButton.vue'
import SCard from '~/components/s/SCard.vue'
import SCheckbox from '~/components/s/SCheckbox.vue'
import SEmptyState from '~/components/s/SEmptyState.vue'
import SField from '~/components/s/SField.vue'
import SIconButton from '~/components/s/SIconButton.vue'
import SInput from '~/components/s/SInput.vue'
import SerialUniqueRows from '~/components/inventory/SerialUniqueRows.vue'
import { findUniqueValueClashInBatch, uniqueTemplateFields } from '~/utils/inventory-unique-fields'
import SMenu from '~/components/s/SMenu.vue'
import SMenuItem from '~/components/s/SMenuItem.vue'
import SPageHeader from '~/components/s/SPageHeader.vue'
import HideFiguresToggle from '~/components/shell/HideFiguresToggle.vue'
import SPagination from '~/components/s/SPagination.vue'
import SSearch from '~/components/s/SSearch.vue'
import SSelect from '~/components/s/SSelect.vue'
import SSkeleton from '~/components/s/SSkeleton.vue'
import SSortHeader from '~/components/s/SSortHeader.vue'
import STabs from '~/components/s/STabs.vue'
import { useDepartmentsStore } from '~/stores/departments'

definePageMeta({
  layout: 'dashboard',
})

const route = useRoute()
const router = useRouter()
const folderId = computed(() => route.params.id as string)

const inventoryStore = useInventoryStore()
const receiptsStore = useReceiptsStore()
const authStore = useAuthStore()
watch(
  () => folderId.value,
  () => {
    selectedSubfoldersForBulk.value = []
    selectedItemsForBulk.value = []
  }
)
const userStore = useUserStore()
const storesStore = useStoresStore()
const departmentsStore = useDepartmentsStore()
const {
  canManageInventoryItems,
  canManage,
  can,
  canViewFinancials,
  canViewProfitAndCost,
  canCreateInventoryFolders,
  isStaff,
} = usePermissions()
const canShowProfitAndCost = computed(
  () => canViewProfitAndCost.value && folder.value?.trackProfit === true
)

const showStandaloneUnitCostField = computed(
  () => canShowProfitAndCost.value && !templateHasCostPriceField(folder.value?.template?.fields)
)
const subscriptionFeaturesUi = useSubscriptionFeatures()
const toast = useAppToast()

// Duplicate items only on Storvv Medium and Enterprise
const canDuplicateByPlan = computed(() => {
  const sub = resolveEffectiveSubscriptionPlan(userStore.userData)
  return sub === 'storvv_medium' || sub === 'storvv_enterprise'
})
const { formatCurrency, preferences } = usePreferences()
const { drawerFillClass, drawerFillScrollClass, emptyStateClass } = useDashboardDrawerChrome()
const currencySymbol = computed(() => preferences.value?.currencySymbol || '$')

function itemSelectFieldOptions(field: TemplateField) {
  return [
    { value: '', label: `Select ${field.label || field.name}` },
    ...(field.options ?? []).map((option) => ({ value: option, label: option })),
  ]
}
const initialExistingFolder = folderId.value
  ? inventoryStore.getFolderById(folderId.value) ?? null
  : null
const folder = ref<InventoryFolder | null>(initialExistingFolder)
const isLoadingFolder = ref(!initialExistingFolder)
const isLoadingItems = ref(false)

const inventoryBreadcrumbs = computed(() => {
  const crumbs = [{ label: 'Inventory', href: '/dashboard/inventory', icon: CubeIcon }]
  const parent = folder.value ? getFolderParent(inventoryStore.folders, folder.value) : null
  if (parent) {
    crumbs.push({
      label: parent.name,
      href: `/dashboard/inventory/${parent.id}`,
      icon: FolderIcon,
    })
  }
  crumbs.push({
    label: folder.value?.name || 'Category',
    href: `/dashboard/inventory/${folderId.value}`,
    icon: FolderIcon,
  })
  return crumbs
})

const inventoryParentCrumbs = computed(() => inventoryBreadcrumbs.value.slice(0, -1))

const inventoryBack = computed(() => {
  const parent = inventoryParentCrumbs.value.at(-1)
  return parent
    ? { to: parent.href, label: parent.label }
    : { to: '/dashboard/inventory', label: 'Inventory' }
})

const EMPTY_CELL = '-'

const childFolders = computed(() =>
  folder.value ? getChildFolders(inventoryStore.folders, folder.value.id) : []
)

const hubSortBy = ref<'name' | 'items' | 'value'>('name')
const hubSearch = ref('')
const hubFilter = ref<'all' | 'low-stock'>('all')

const hubSortOptions = computed(() => [
  { value: 'name', label: 'Sort: Name' },
  { value: 'items', label: 'Sort: Most items' },
  ...(canViewFinancials.value ? [{ value: 'value', label: 'Sort: Highest value' }] : []),
])

const hubLowStockCount = computed(
  () => childFolders.value.filter((c) => (subfolderDisplayStats(c).lowStockCount ?? 0) > 0).length
)

const hubFilterTabs = computed(() => [
  { value: 'all', label: 'All subcategories' },
  { value: 'low-stock', label: 'Low stock', count: hubLowStockCount.value },
])

const filteredChildFolders = computed(() => {
  const query = hubSearch.value.trim().toLowerCase()
  return childFolders.value.filter((c) => {
    if (hubFilter.value === 'low-stock' && (subfolderDisplayStats(c).lowStockCount ?? 0) === 0)
      return false
    return !query || c.name.toLowerCase().includes(query)
  })
})

const sortedChildFolders = computed(() => {
  const list = [...filteredChildFolders.value]
  if (hubSortBy.value === 'items') {
    return list.sort(
      (a, b) =>
        (subfolderDisplayStats(b).itemCount ?? 0) - (subfolderDisplayStats(a).itemCount ?? 0)
    )
  }
  if (hubSortBy.value === 'value' && canViewFinancials.value) {
    return list.sort(
      (a, b) =>
        (subfolderDisplayStats(b).totalValue ?? 0) - (subfolderDisplayStats(a).totalValue ?? 0)
    )
  }
  return list.sort((a, b) => a.name.localeCompare(b.name))
})

const hubHeaderMetrics = computed(() => {
  const totals = childFolders.value.reduce(
    (sum, c) => {
      const stats = subfolderDisplayStats(c)
      sum.items += stats.itemCount ?? 0
      sum.value += stats.totalValue ?? 0
      sum.low += stats.lowStockCount ?? 0
      return sum
    },
    { items: 0, value: 0, low: 0 }
  )
  return [
    { key: 'subcategories', label: 'Subcategories', value: String(childFolders.value.length) },
    { key: 'products', label: 'Products', value: String(totals.items) },
    ...(canViewFinancials.value
      ? [{ key: 'value', label: 'Total value', value: formatCurrency(totals.value) }]
      : []),
    {
      key: 'low',
      label: 'Low stock',
      value: String(totals.low),
      tone: totals.low > 0 ? 'warning' : undefined,
    },
  ]
})

function clearHubFilters() {
  hubSearch.value = ''
  hubFilter.value = 'all'
}

watch([hubSearch, hubFilter], () => {
  hubCurrentPage.value = 1
})

const HUB_SUBFOLDERS_PER_PAGE = 24

const getInitialHubPage = (): number => {
  if (import.meta.client) {
    try {
      const id = route.params.id as string
      if (id) {
        const saved = localStorage.getItem(`inventory-hub-page-${id}`)
        return saved ? parseInt(saved, 10) : 1
      }
    } catch {
      return 1
    }
  }
  return 1
}

const hubCurrentPage = ref(getInitialHubPage())
const hubItemsPerPage = ref(HUB_SUBFOLDERS_PER_PAGE)

const paginatedChildFolders = computed(() => {
  const start = (hubCurrentPage.value - 1) * hubItemsPerPage.value
  return sortedChildFolders.value.slice(start, start + hubItemsPerPage.value)
})

function scrollInventoryPageToTop() {
  if (!import.meta.client) return
  const main = document.querySelector('[data-dashboard-main]')
  if (main instanceof HTMLElement) {
    main.scrollTo({ top: 0, behavior: 'smooth' })
  }
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

function handleHubPageChange(page: number) {
  hubCurrentPage.value = page
  openSubfolderMenuId.value = null
  if (import.meta.client) {
    try {
      const id = route.params.id as string
      if (id) {
        localStorage.setItem(`inventory-hub-page-${id}`, page.toString())
      }
    } catch {
      // ignore
    }
    scrollInventoryPageToTop()
  }
}

watch(hubCurrentPage, (page) => {
  openSubfolderMenuId.value = null
  if (import.meta.client) {
    try {
      const id = route.params.id as string
      if (id) {
        localStorage.setItem(`inventory-hub-page-${id}`, page.toString())
      }
    } catch {
      // ignore
    }
  }
})

watch(folderId, () => {
  hubCurrentPage.value = getInitialHubPage()
})

watch(filteredChildFolders, () => {
  const totalPages = Math.max(
    1,
    Math.ceil(filteredChildFolders.value.length / hubItemsPerPage.value)
  )
  if (hubCurrentPage.value > totalPages) {
    hubCurrentPage.value = totalPages
  }
})

function subfolderDisplayStats(child: InventoryFolder) {
  return rollupFolderStats(child, inventoryStore.folders)
}

function subfolderGrossProfitOnHand(childId: string): number | null {
  const child = inventoryStore.getFolderById(childId)
  if (!child?.trackProfit) return null
  const stats = inventoryStore.folderProfitStats[childId]
  if (stats) return stats.grossProfitOnHand
  if ((child.itemCount ?? 0) === 0) return 0
  return null
}

function getDepartmentName(deptId: string) {
  const dept = departmentsStore.getDepartmentById(deptId)
  return dept?.name || deptId
}

function navigateToSubfolder(subfolderId: string) {
  navigateTo(`/dashboard/inventory/${subfolderId}`)
}

function folderShowsCategoryHub(f: InventoryFolder | null | undefined): boolean {
  if (!f) return false
  return folderShowsSubcategoryHub(f, inventoryStore.folders)
}

/** Parent folder used when creating a subcategory (hub page or sibling from a subcategory page). */
const subcategoryCreateParent = computed((): InventoryFolder | null => {
  if (!folder.value) return null
  if (folderShowsCategoryHub(folder.value)) return folder.value
  if (isSubfolder(folder.value)) {
    return getFolderParent(inventoryStore.folders, folder.value)
  }
  return null
})

const canAddSubcategories = computed(() => {
  const parent = subcategoryCreateParent.value
  if (!parent || !canCreateInventoryFolders.value) return false
  return (parent.itemCount ?? 0) === 0
})

const showCategoryHub = computed(() => folderShowsCategoryHub(folder.value))

const loadingShowsCategoryHub = computed(() => {
  if (!isLoadingFolder.value) return showCategoryHub.value
  const cached =
    folder.value ?? (folderId.value ? inventoryStore.getFolderById(folderId.value) : null)
  return folderShowsCategoryHub(cached)
})

const showSubcategoryModal = ref(false)
/** Desktop adds and edits subcategories on their own page (?view=subcategory). */
const { isPage: isSubcategoryPage, back: subcategoryPageBack } = useRoutedFormPage(
  showSubcategoryModal,
  'subcategory',
  { fromUrl: false }
)
const editingSubfolder = ref<InventoryFolder | null>(null)
const isSavingSubcategory = ref(false)
const subcategoryForm = reactive({ name: '', description: '' })

/** Adding: one or more rows, each a new subcategory. */
interface SubcategoryRow {
  key: number
  name: string
  description: string
}
let subcategoryRowKey = 0
const newSubcategoryRow = (name = ''): SubcategoryRow => ({
  key: ++subcategoryRowKey,
  name,
  description: '',
})
const subcategoryRows = ref<SubcategoryRow[]>([newSubcategoryRow()])
const filledSubcategoryRows = computed(() => subcategoryRows.value.filter((r) => r.name.trim()))
const subcategoryNameRefs: unknown[] = []

function setSubcategoryNameRef(el: unknown, index: number) {
  subcategoryNameRefs[index] = el
}

function focusSubcategoryName(index: number) {
  void nextTick(() => {
    const el = subcategoryNameRefs[index] as { $el?: HTMLElement } | HTMLElement | null
    const root = el && '$el' in el ? el.$el : (el as HTMLElement | null)
    const input = root?.matches?.('input') ? root : root?.querySelector?.('input')
    ;(input as HTMLInputElement | null)?.focus()
  })
}

function addSubcategoryRow() {
  subcategoryRows.value.push(newSubcategoryRow())
  focusSubcategoryName(subcategoryRows.value.length - 1)
}

function removeSubcategoryRow(index: number) {
  subcategoryRows.value.splice(index, 1)
  if (subcategoryRows.value.length === 0) subcategoryRows.value.push(newSubcategoryRow())
}

/** A pasted list (one name per line) fills this row and adds a row for each extra name. */
function pasteSubcategoryNames(event: ClipboardEvent, index: number) {
  const text = event.clipboardData?.getData('text') ?? ''
  const names = text
    .split(/\r?\n|\t/)
    .map((n) => n.trim())
    .filter(Boolean)
  if (names.length < 2) return
  event.preventDefault()
  const row = subcategoryRows.value[index]
  if (!row) return
  row.name = names[0]!
  const extra = names.slice(1).map((n) => newSubcategoryRow(n))
  subcategoryRows.value.splice(index + 1, 0, ...extra)
}
const showDeleteSubfolderModal = ref(false)
const selectedSubfolderForDelete = ref<InventoryFolder | null>(null)
const selectedSubfoldersForBulk = ref<InventoryFolder[]>([])
const showBulkDeleteSubfoldersModal = ref(false)
const bulkDeleteSubfoldersConfirmed = ref(false)
const isBulkDeletingSubfolders = ref(false)
const openSubfolderMenuId = ref<string | null>(null)
const subfolderMenuFixedStyle = ref<Record<string, string> | null>(null)

const allSubfoldersOnPageSelected = computed(
  () =>
    paginatedChildFolders.value.length > 0 &&
    selectedSubfoldersForBulk.value.length === paginatedChildFolders.value.length
)

const toggleSubfolderSelection = (subfolder: InventoryFolder, checked: boolean) => {
  const idx = selectedSubfoldersForBulk.value.findIndex((f) => f.id === subfolder.id)
  if (checked && idx === -1) selectedSubfoldersForBulk.value.push(subfolder)
  else if (!checked && idx !== -1) selectedSubfoldersForBulk.value.splice(idx, 1)
}

const toggleSelectAllSubfolders = () => {
  if (allSubfoldersOnPageSelected.value) {
    selectedSubfoldersForBulk.value = []
  } else {
    selectedSubfoldersForBulk.value = [...paginatedChildFolders.value]
  }
}

const openBulkDeleteSubfoldersModal = () => {
  bulkDeleteSubfoldersConfirmed.value = false
  showBulkDeleteSubfoldersModal.value = true
}

const handleConfirmBulkDeleteSubfolders = async () => {
  if (!bulkDeleteSubfoldersConfirmed.value || selectedSubfoldersForBulk.value.length === 0) return
  isBulkDeletingSubfolders.value = true
  const ids = selectedSubfoldersForBulk.value.map((f) => f.id)
  const count = ids.length
  try {
    for (const id of ids) {
      await inventoryStore.deleteFolder(id)
    }
    selectedSubfoldersForBulk.value = []
    showBulkDeleteSubfoldersModal.value = false
    bulkDeleteSubfoldersConfirmed.value = false
    await inventoryStore.fetchFolders()
    await inventoryStore.fetchFolderAvailabilityStats()
    toast.success(`${count} subcategor${count !== 1 ? 'ies' : 'y'} deleted`)
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete some subcategories'
    toast.error(message)
  } finally {
    isBulkDeletingSubfolders.value = false
  }
}

let subfolderMenuOutsideHandler: ((e: MouseEvent) => void) | null = null

function removeSubfolderMenuOutsideListener() {
  if (subfolderMenuOutsideHandler && import.meta.client) {
    document.removeEventListener('click', subfolderMenuOutsideHandler, true)
    subfolderMenuOutsideHandler = null
  }
}

const subfolderForOpenMenu = computed(() => {
  const id = openSubfolderMenuId.value
  if (!id) return null
  return inventoryStore.getFolderById(id) ?? childFolders.value.find((f) => f.id === id) ?? null
})

const toggleSubfolderMenu = (subfolderId: string) => {
  openSubfolderMenuId.value = openSubfolderMenuId.value === subfolderId ? null : subfolderId
}

function closeSubfolderMenu() {
  const id = openSubfolderMenuId.value
  openSubfolderMenuId.value = null
  if (id) getVisibleMenuAnchorElement('data-folder-actions-anchor', id)?.focus()
}

function updateSubfolderMenuPosition() {
  const id = openSubfolderMenuId.value
  if (!id || !import.meta.client) {
    subfolderMenuFixedStyle.value = null
    return
  }
  const el = getVisibleMenuAnchorElement('data-folder-actions-anchor', id)
  if (!el) {
    subfolderMenuFixedStyle.value = null
    return
  }
  subfolderMenuFixedStyle.value = computeFixedAnchoredMenuStyle(el.getBoundingClientRect(), {
    estimatedMenuHeight: 88,
    margin: 4,
    viewportPadding: 8,
  })
}

function addSubfolderMenuPositionListeners() {
  if (!import.meta.client) return
  window.addEventListener('scroll', updateSubfolderMenuPosition, true)
  window.addEventListener('resize', updateSubfolderMenuPosition)
}

function removeSubfolderMenuPositionListeners() {
  if (!import.meta.client) return
  window.removeEventListener('scroll', updateSubfolderMenuPosition, true)
  window.removeEventListener('resize', updateSubfolderMenuPosition)
}

watch(openSubfolderMenuId, (id) => {
  removeSubfolderMenuOutsideListener()
  removeSubfolderMenuPositionListeners()
  subfolderMenuFixedStyle.value = null
  if (!id || !import.meta.client) return

  nextTick(() => {
    updateSubfolderMenuPosition()
    addSubfolderMenuPositionListeners()
  })

  subfolderMenuOutsideHandler = (e: MouseEvent) => {
    const t = e.target as Node | null
    if (isInsideAnchoredMenu(t)) return
    if ((t as Element | null)?.closest?.('[data-folder-actions-anchor]')) return
    openSubfolderMenuId.value = null
  }
  setTimeout(() => {
    if (openSubfolderMenuId.value && subfolderMenuOutsideHandler) {
      document.addEventListener('click', subfolderMenuOutsideHandler, true)
    }
  }, 0)
})

function handleEditSubfolderFromMenu() {
  const subfolder = subfolderForOpenMenu.value
  if (!subfolder) return
  openSubfolderMenuId.value = null
  openEditSubcategoryModal(subfolder)
}

function handleDeleteSubfolderFromMenu() {
  const subfolder = subfolderForOpenMenu.value
  if (!subfolder) return
  openSubfolderMenuId.value = null
  handleDeleteSubfolder(subfolder)
}

function handleDeleteSubfolder(subfolder: InventoryFolder) {
  selectedSubfolderForDelete.value = subfolder
  showDeleteSubfolderModal.value = true
}

async function handleConfirmDeleteSubfolder(subfolder: InventoryFolder) {
  try {
    await inventoryStore.deleteFolder(subfolder.id)
    toast.success('Subcategory deleted')
    await inventoryStore.fetchFolderAvailabilityStats()
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Failed to delete subcategory'
    toast.error(message)
  } finally {
    showDeleteSubfolderModal.value = false
    selectedSubfolderForDelete.value = null
  }
}

function openCreateSubcategoryModal() {
  editingSubfolder.value = null
  subcategoryForm.name = ''
  subcategoryForm.description = ''
  subcategoryRows.value = [newSubcategoryRow()]
  showSubcategoryModal.value = true
  focusSubcategoryName(0)
}

function openEditSubcategoryModal(subfolder: InventoryFolder) {
  editingSubfolder.value = subfolder
  subcategoryForm.name = subfolder.name
  subcategoryForm.description = subfolder.description || ''
  showSubcategoryModal.value = true
}

watch(showSubcategoryModal, (open) => {
  if (!open) editingSubfolder.value = null
})

async function handleSaveSubcategory() {
  if (isSavingSubcategory.value) return
  if (editingSubfolder.value) {
    await saveEditedSubcategory(editingSubfolder.value)
  } else {
    await createSubcategories()
  }
}

async function saveEditedSubcategory(subfolder: InventoryFolder) {
  if (!subcategoryForm.name.trim()) {
    toast.error('Please enter a subcategory name')
    return
  }
  isSavingSubcategory.value = true
  try {
    await inventoryStore.updateFolder(subfolder.id, {
      name: subcategoryForm.name.trim(),
      description: subcategoryForm.description.trim(),
    })
    toast.success('Subcategory updated')
    showSubcategoryModal.value = false
    await inventoryStore.fetchFolderAvailabilityStats()
  } catch (error: unknown) {
    toast.error(error instanceof Error ? error.message : 'Failed to update subcategory')
  } finally {
    isSavingSubcategory.value = false
  }
}

async function createSubcategories() {
  const parent = subcategoryCreateParent.value
  if (!parent) return
  const rows = filledSubcategoryRows.value
  if (rows.length === 0) {
    toast.error('Please enter a subcategory name')
    return
  }

  // The same name twice, in this list or already in the category, would be confusing
  const taken = new Set(
    getChildFolders(inventoryStore.folders, parent.id).map((f) => f.name.trim().toLowerCase())
  )
  const seen = new Set<string>()
  for (const row of rows) {
    const key = row.name.trim().toLowerCase()
    if (taken.has(key)) {
      toast.error(`"${row.name.trim()}" already exists in ${parent.name}`)
      return
    }
    if (seen.has(key)) {
      toast.error(`"${row.name.trim()}" is in the list twice`)
      return
    }
    seen.add(key)
  }

  const template: Template | undefined = parent.template?.fields?.length
    ? {
        id: 'custom',
        name: 'Custom Template',
        description: 'Custom table structure',
        fields: parent.template.fields.map((field) => ({ ...field })),
      }
    : undefined

  isSavingSubcategory.value = true
  const created: SubcategoryRow[] = []
  try {
    // One at a time, so a failure part-way leaves a clear record of what was made
    for (const row of rows) {
      await inventoryStore.createFolder({
        name: row.name.trim(),
        description: row.description.trim(),
        type: parent.type || 'general',
        color: parent.color || '#3B82F6',
        hasSerialNumbers: parent.hasSerialNumbers || false,
        trackProfit: parent.trackProfit === true,
        allowedDepartments: parent.allowedDepartments ? [...parent.allowedDepartments] : [],
        allowedStaff: parent.allowedStaff ? [...parent.allowedStaff] : [],
        template: template
          ? { ...template, fields: template.fields.map((f) => ({ ...f })) }
          : undefined,
        parentId: parent.id,
      })
      created.push(row)
    }
    toast.success(
      created.length === 1 ? 'Subcategory created' : `${created.length} subcategories created`
    )
    showSubcategoryModal.value = false
  } catch (error: unknown) {
    // Keep only the rows that weren't made, so trying again doesn't duplicate any
    subcategoryRows.value = subcategoryRows.value.filter((r) => !created.includes(r))
    const reason = error instanceof Error ? error.message : 'Failed to create subcategory'
    toast.error(
      created.length > 0
        ? `${created.length} created, then one failed: ${reason}. The rest are still here to retry.`
        : reason
    )
  } finally {
    isSavingSubcategory.value = false
    if (created.length > 0) await inventoryStore.fetchFolderAvailabilityStats()
  }
}

function applyFolderSnapshot(next: InventoryFolder) {
  folder.value = {
    ...(folder.value ?? {}),
    ...next,
    template: next.template
      ? {
          ...next.template,
          fields: next.template.fields?.map((field) => ({ ...field })),
        }
      : undefined,
  } as InventoryFolder
}

/** Pull latest category settings (e.g. track profit + cost column) from Pinia or Firestore. */
async function refreshFolderMetadata(forceFetch = false) {
  const id = folderId.value
  if (!id) return

  if (!forceFetch) {
    const cached = inventoryStore.getFolderById(id)
    if (cached) {
      applyFolderSnapshot(cached)
      return
    }
  }

  try {
    const fetched = await inventoryStore.fetchFolder(id)
    if (fetched) applyFolderSnapshot(fetched)
  } catch {
    const cached = inventoryStore.getFolderById(id)
    if (cached) applyFolderSnapshot(cached)
  }
}

const searchQuery = ref('')
const availabilityFilter = ref<'all' | InventoryAvailabilityStatus>('all')

function getInitialItemsView(): 'table' | 'shelf' {
  if (!import.meta.client) return 'table'
  try {
    const raw = localStorage.getItem('inventory-items-view')
    return raw === 'shelf' ? 'shelf' : 'table'
  } catch {
    return 'table'
  }
}
const itemsViewMode = ref<'table' | 'shelf'>(getInitialItemsView())
watch(itemsViewMode, (mode) => {
  try {
    localStorage.setItem('inventory-items-view', mode)
  } catch {
    /* ignore */
  }
})

/** Full folder list for search filter (client-side); not stored in Pinia. */
const folderSearchItems = ref<InventoryItem[] | null>(null)
const isSearchItemsLoading = ref(false)
let searchItemsLoadToken = 0
let searchLoadTimer: ReturnType<typeof setTimeout> | null = null
/** Full folder list for serial duplicate UI checks when modals are open. */
const fullItemsForSerialDup = ref<InventoryItem[] | null>(null)

const isSearchActive = computed(() => searchQuery.value.trim().length > 0)
/** Set once someone picks a sort: the whole category loads so the sort covers every page. */
const sortedByUser = ref(false)
/** Rows come from the full category list and are paged here, not by the server. */
const isClientPaging = computed(
  () => isSearchActive.value || (sortedByUser.value && folderSearchItems.value !== null)
)

// While a sort is on, keep the whole category loaded, and reload it when the visible page refreshes
// (after an add, edit, sale or write-off) so the sorted list doesn't go stale.
let sortedLoadTimer: ReturnType<typeof setTimeout> | null = null
watch([sortedByUser, folderId, () => inventoryStore.items[folderId.value]], ([sorted]) => {
  if (!sorted || isSearchActive.value) return
  if (sortedLoadTimer) clearTimeout(sortedLoadTimer)
  sortedLoadTimer = setTimeout(async () => {
    const fid = folderId.value
    if (!fid || !sortedByUser.value || isSearchActive.value) return
    // Already holding every item (small categories, the demo): no extra fetch needed
    if (inventoryStore.itemsLoadedFully[fid]) {
      folderSearchItems.value = inventoryStore.items[fid] ?? []
      return
    }
    const token = ++searchItemsLoadToken
    try {
      const list = await inventoryStore.fetchItemsAllChunked(fid, { force: true })
      if (token === searchItemsLoadToken && fid === folderId.value) folderSearchItems.value = list
    } catch (e) {
      console.warn('[inventory] Loading the whole category for sorting failed:', e)
    }
  }, 250)
})

// Highlight an item deep-linked from global search (?item=<id>) - the folder list is
// server-paginated, so we can't just jump to "the right page"; instead load the whole
// folder (same path the search box's "load everything" mode already uses) and flash it.
const itemFromRoute = computed(() => {
  const raw = route.query.item
  if (typeof raw === 'string' && raw.length > 0) return raw
  if (Array.isArray(raw) && typeof raw[0] === 'string') return raw[0]
  return null
})

const flashItemId = ref<string | null>(null)
let itemHighlightClearTimer: ReturnType<typeof setTimeout> | null = null

function stripItemHighlightQuery() {
  if (route.query.item == null || route.query.item === '') return
  const q = { ...route.query }
  delete q.item
  delete q.edit
  void router.replace({ query: q })
}

async function applyItemHighlightFromRoute(itemId: string) {
  const fid = folderId.value
  if (!fid) return

  const target = await inventoryStore.fetchInventoryItemById(itemId)
  if (!target) return

  isSearchItemsLoading.value = true
  const token = ++searchItemsLoadToken
  try {
    const list = await inventoryStore.fetchItemsAllChunked(fid)
    if (token !== searchItemsLoadToken) return
    folderSearchItems.value = list
  } catch (e) {
    console.warn('[inventory] Highlight load failed:', e)
    return
  } finally {
    if (token === searchItemsLoadToken) isSearchItemsLoading.value = false
  }

  // Narrows the visible list to just this item (Object.values(item).some(...) in
  // filteredItems already matches on `id` since it stringifies every field).
  searchQuery.value = itemId

  // ?edit=1 (e.g. Edit on the Swap-ins tab): open the edit form straight away.
  if (route.query.edit === '1') {
    const editable = folderSearchItems.value?.find((row) => row.id === itemId) ?? target
    if (canManageInventoryItems.value && !isInventoryItemLocked(editable)) {
      handleEditItem(editable)
    }
  }

  await nextTick()
  flashItemId.value = itemId
  if (import.meta.client) {
    const scrollToRow = () => {
      const el = getVisibleMenuAnchorElement('data-item-row', itemId)
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }
    nextTick(() => {
      scrollToRow()
      requestAnimationFrame(scrollToRow)
    })
  }

  if (itemHighlightClearTimer) clearTimeout(itemHighlightClearTimer)
  itemHighlightClearTimer = setTimeout(() => {
    flashItemId.value = null
    itemHighlightClearTimer = null
    searchQuery.value = ''
    stripItemHighlightQuery()
  }, 5000)
}

watch(
  [itemFromRoute, isLoadingFolder],
  ([id, loading]) => {
    if (id && !loading) void applyItemHighlightFromRoute(id)
  },
  { immediate: true }
)

const sortBy = ref('name')
const showAddItemModal = ref(false)
const preserveItemDrawerDraft = ref(false)
const itemDrawerClosingViaCancel = ref(false)

watch(showAddItemModal, (isOpen) => {
  if (isOpen) return
  if (itemDrawerClosingViaCancel.value) return
  preserveItemDrawerDraft.value = Object.keys(itemForm).length > 0 || serialNumbers.value.length > 0
})

/** Mobile list: slide-over with the same fields as the desktop table */
const showMobileItemDetailPanel = ref(false)
const mobileDetailItem = ref<InventoryItem | null>(null)
const mobilePriceChange = computed(() => getCheckoutPriceChange(mobileDetailItem.value))
const { dashPath } = useDashboardPaths()

/** Desktop shows Add products and Product details as full pages. */
const isWideScreen = useMinWidthQuery(1024, { readNow: true })

function openMobileItemDetail(item: InventoryItem, fromRoute = false) {
  // Desktop shows a product on its own page: the category URL with ?product=<id>
  // (?item= is global search's highlight link, which strips itself)
  if (!fromRoute && isWideScreen.value && item.id) {
    void router.push({ query: { ...route.query, product: item.id } })
    return
  }
  mobileDetailItem.value = item
  showMobileItemDetailPanel.value = true
}

const editingItem = ref<InventoryItem | null>(null)
// Load pagination state from localStorage - use folder ID in key for uniqueness
const getInitialPage = (): number => {
  if (import.meta.client) {
    try {
      const folderId = route.params.id as string
      if (folderId) {
        const saved = localStorage.getItem(`inventory-page-${folderId}`)
        return saved ? parseInt(saved, 10) : 1
      }
    } catch (e) {
      return 1
    }
  }
  return 1
}
const currentPage = ref(getInitialPage())
const { pageSize: itemsPerPage, pageSizeOptions } = useTablePageSize('inventory-items')
const fileInputRef = ref<HTMLInputElement | null>(null)
const isImporting = ref(false)
const isExporting = ref(false)

const currentSort = ref<{ key: string; order: 'asc' | 'desc' }>({ key: 'name', order: 'asc' })
const openItemMenuId = ref<string | null>(null)

watch(currentPage, () => {
  openItemMenuId.value = null
})

watch(searchQuery, () => {
  const trimmed = searchQuery.value.trim()
  const fid = folderId.value

  if (!trimmed) {
    if (searchLoadTimer) {
      clearTimeout(searchLoadTimer)
      searchLoadTimer = null
    }
    isSearchItemsLoading.value = false
    if (sortedByUser.value) return
    folderSearchItems.value = null
    if (!isLoadingFolder.value && fid) {
      inventoryStore
        .fetchItemsPage(fid, currentPage.value, itemsPerPage.value, { force: true })
        .catch((err) => {
          console.warn('[inventory] Refetch page after clearing search failed:', err)
        })
    }
    return
  }

  if (searchLoadTimer) clearTimeout(searchLoadTimer)
  searchLoadTimer = setTimeout(async () => {
    const t = searchQuery.value.trim()
    const folderKey = folderId.value
    if (!t || !folderKey) return
    isSearchItemsLoading.value = true
    const token = ++searchItemsLoadToken
    try {
      const list = await inventoryStore.fetchItemsAllChunked(folderKey)
      if (token === searchItemsLoadToken) folderSearchItems.value = list
    } catch (e) {
      console.warn('[inventory] Search load failed:', e)
      if (token === searchItemsLoadToken) folderSearchItems.value = []
    } finally {
      if (token === searchItemsLoadToken) isSearchItemsLoading.value = false
    }
  }, 350)
})

const toggleItemMenu = (itemId: string) => {
  openItemMenuId.value = openItemMenuId.value === itemId ? null : itemId
}

function runItemMenuAction(action: (item: InventoryItem) => unknown) {
  const item = itemForOpenMenu.value
  if (item) action(item)
  openItemMenuId.value = null
}

function closeItemMenu() {
  const id = openItemMenuId.value
  openItemMenuId.value = null
  if (id) getVisibleMenuAnchorElement('data-item-actions-anchor', id)?.focus()
}

/** Capture-phase outside click; same pattern as inventory folder list (index). */
let itemMenuOutsideHandler: ((e: MouseEvent) => void) | null = null

function removeItemMenuOutsideListener() {
  if (itemMenuOutsideHandler && import.meta.client) {
    document.removeEventListener('click', itemMenuOutsideHandler, true)
    itemMenuOutsideHandler = null
  }
}

const itemMenuFixedStyle = ref<Record<string, string> | null>(null)

function updateItemMenuPosition() {
  const id = openItemMenuId.value
  if (!id || !import.meta.client) {
    itemMenuFixedStyle.value = null
    return
  }
  /** Mobile + desktop both use the same id; querySelector alone picks the hidden row → 0×0 rect → top-left. */
  const el = getVisibleMenuAnchorElement('data-item-actions-anchor', id)
  if (!el) {
    itemMenuFixedStyle.value = null
    return
  }
  const r = el.getBoundingClientRect()
  const vh = window.innerHeight
  const viewportPadding = 8
  const sideGap = 6
  /** Enough for History + discount + edit + optional Duplicate + delete */
  const estimatedMenuHeight = canDuplicateByPlan.value ? 300 : 260

  // Prefer opening beside the clicked action button (to the left on desktop
  // right-edge tables), falling back to its right when that side is too tight.
  const inline = computeFixedMenuHorizontalStyle({
    rightEdge: r.left - sideGap,
    fallbackLeftEdge: r.right + sideGap,
    viewportPadding,
  })

  // Vertically anchor around the clicked row/button.
  let top = r.top - 4
  const maxTop = vh - viewportPadding - estimatedMenuHeight
  top = Math.max(viewportPadding, Math.min(top, maxTop))

  itemMenuFixedStyle.value = {
    top: `${Math.round(top)}px`,
    ...inline,
    maxHeight: `${Math.round(Math.max(0, vh - top - viewportPadding))}px`,
    overflowY: 'auto',
  }
}

function addItemMenuPositionListeners() {
  if (!import.meta.client) return
  window.addEventListener('scroll', updateItemMenuPosition, true)
  window.addEventListener('resize', updateItemMenuPosition)
}

function removeItemMenuPositionListeners() {
  if (!import.meta.client) return
  window.removeEventListener('scroll', updateItemMenuPosition, true)
  window.removeEventListener('resize', updateItemMenuPosition)
}

watch(openItemMenuId, (id) => {
  removeItemMenuOutsideListener()
  removeItemMenuPositionListeners()
  itemMenuFixedStyle.value = null
  if (!id || !import.meta.client) return

  nextTick(() => {
    updateItemMenuPosition()
    addItemMenuPositionListeners()
  })

  itemMenuOutsideHandler = (e: MouseEvent) => {
    const t = e.target as HTMLElement | null
    if (isInsideAnchoredMenu(t)) return
    if (t?.closest?.('[data-item-actions-anchor]')) return
    openItemMenuId.value = null
    removeItemMenuOutsideListener()
  }

  nextTick(() => {
    setTimeout(() => {
      if (openItemMenuId.value && itemMenuOutsideHandler) {
        document.addEventListener('click', itemMenuOutsideHandler, true)
      }
    }, 0)
  })
})

// Sync sortBy dropdown with currentSort
watch(
  () => currentSort.value.key,
  (newKey) => {
    if (sortBy.value !== newKey) {
      sortBy.value = newKey
    }
  },
  { immediate: true }
)

const handleKeyDown = (e: KeyboardEvent) => {
  if (e.key === 'Escape') {
    openItemMenuId.value = null
  }
}

const itemForm = reactive<Record<string, any>>({})
const serialNumbers = ref<string[]>([])
/** Per-serial values for unique columns, index-aligned with `serialNumbers`. */
const serialUniqueValues = ref<Record<string, string>[]>([])
const isSavingItem = ref(false)

const validBulkSerialNumbers = computed(() =>
  serialNumbers.value.map((sn) => sn?.trim()).filter(Boolean)
)

function isEmptyItemFormValue(value: unknown): boolean {
  if (value === undefined || value === null) return true
  if (typeof value === 'boolean') return false
  if (typeof value === 'number') return !Number.isFinite(value)
  return String(value).trim() === ''
}

function normalizeSerialItemPayload(payload: Record<string, any>) {
  const productLine = resolveSerialProductLine(payload.model, payload.name)
  if (productLine && !String(payload.model ?? '').trim()) {
    payload.model = productLine
  }
}

const isItemDrawerValid = computed(() => {
  const fieldsToValidate =
    effectiveTemplateFields.value.length > 0
      ? effectiveTemplateFields.value
      : folder.value?.template?.fields ?? []

  // In serial-number bulk add, product model is required.
  if (folder.value?.hasSerialNumbers && !editingItem.value) {
    if (!itemForm.brand || String(itemForm.brand).trim() === '') return false
  }

  // Validate required template fields (same exclusions as submit handler).
  if (fieldsToValidate.length) {
    const requiredFields = fieldsToValidate.filter(
      (f) =>
        f.required &&
        f.name !== 'serialNo' &&
        f.name !== 'brand' &&
        f.name !== 'model' &&
        f.id !== SYNTH_STOCK_FIELD_ID
    )

    for (const field of requiredFields) {
      if (isEmptyItemFormValue(itemForm[field.name])) return false
    }
  }

  // Serial-number bulk add requires at least one non-empty serial.
  if (folder.value?.hasSerialNumbers && !editingItem.value) {
    if (validBulkSerialNumbers.value.length === 0) return false
  }

  return true
})

// Discount modal state
const showDiscountModal = ref(false)
const showBulkDiscountModal = ref(false)
const selectedItemForDiscount = ref<InventoryItem | null>(null)
const selectedItemsForBulk = ref<InventoryItem[]>([])
const showDeleteItemModal = ref(false)
const selectedItemForDelete = ref<InventoryItem | null>(null)
const showBulkDeleteModal = ref(false)
const bulkDeleteConfirmed = ref(false)
const isBulkDeleting = ref(false)
const showTimelineModal = ref(false)
const selectedItemForTimeline = ref<InventoryItem | null>(null)
const showCreateSellerLoanModal = ref(false)
/** When non-null (e.g. row menu), modal uses these items instead of bulk checkbox selection */
const sellerLoanModalItemsOverride = ref<InventoryItem[] | null>(null)
const showDuplicateModal = ref(false)
const duplicateSourceItem = ref<InventoryItem | null>(null)
const duplicateSerialNumbers = ref<string[]>([''])
const duplicateUniqueValues = ref<Record<string, string>[]>([{}])
const isDuplicating = ref(false)

watch([showAddItemModal, showDuplicateModal], async ([addOpen, dupOpen]) => {
  const fid = folderId.value
  if (!folder.value?.hasSerialNumbers || !fid) {
    fullItemsForSerialDup.value = null
    return
  }
  if (addOpen || dupOpen) {
    try {
      fullItemsForSerialDup.value = await inventoryStore.fetchItemsAllChunked(fid)
    } catch {
      fullItemsForSerialDup.value = null
    }
  } else {
    fullItemsForSerialDup.value = null
  }
})

// Inline edit state (large screens only)
const editingCell = ref<{ itemId: string; columnKey: string } | null>(null)
const inlineEditValue = ref('')
const isSavingInline = ref(false)
const isLargeScreen = ref(false)

onMounted(() => {
  if (import.meta.client) {
    const mq = window.matchMedia('(min-width: 1024px)')
    isLargeScreen.value = mq.matches
    mq.addEventListener('change', (e) => {
      isLargeScreen.value = e.matches
    })
  }
})

// When user clicks outside the inline-edit cell, stop editing and save
const inlineEditCellRef = ref<HTMLDivElement | HTMLDivElement[] | null>(null)
function getEditCellEl(): HTMLElement | null {
  const r = inlineEditCellRef.value
  if (!r) return null
  return Array.isArray(r) ? r[0] ?? null : r
}
const handleClickOutsideInlineEdit = (e: MouseEvent) => {
  if (!editingCell.value) return
  const target = e.target as Node
  const cell = getEditCellEl()
  if (cell?.contains(target)) return
  saveInlineEdit()
}

watch(
  editingCell,
  (val) => {
    if (import.meta.client) {
      if (val) {
        document.addEventListener('mousedown', handleClickOutsideInlineEdit)
      } else {
        document.removeEventListener('mousedown', handleClickOutsideInlineEdit)
      }
    }
  },
  { immediate: true }
)

const isColumnEditable = (column: { key: string; type?: string }) => {
  return !['availability', 'source', 'margin', 'dateIn', 'dateOut'].includes(column.key)
}

const isEditingCell = (item: InventoryItem, columnKey: string) => {
  return editingCell.value?.itemId === item.id && editingCell.value?.columnKey === columnKey
}

const inlineEditInputRef = ref<HTMLInputElement | HTMLInputElement[] | null>(null)
function getEditInputEl(): HTMLInputElement | null {
  const r = inlineEditInputRef.value
  if (!r) return null
  return Array.isArray(r) ? r[0] ?? null : r
}

const startInlineEdit = async (item: InventoryItem, column: { key: string; type?: string }) => {
  if (!canManageInventoryItems.value || isInventoryItemLocked(item) || !isColumnEditable(column))
    return
  if (!isLargeScreen.value) return
  let val = item[column.key]
  // For price columns with discount, show the effective (discounted) price
  if (
    (column.type === 'currency' || column.key.toLowerCase().includes('price')) &&
    item.discountedPrice !== undefined
  ) {
    val = item.discountedPrice
  }
  if (val !== undefined && val !== null) {
    if (column.key === 'dateIn' || column.key === 'dateOut' || column.type === 'date') {
      const d =
        val && typeof val === 'object' && 'toISOString' in val
          ? (val as Date).toISOString().split('T')[0] ?? ''
          : typeof val === 'string' && val.includes('T')
          ? val.split('T')[0] ?? ''
          : String(val)
      inlineEditValue.value = d
    } else {
      inlineEditValue.value = String(val)
    }
  } else {
    inlineEditValue.value = ''
  }
  editingCell.value = { itemId: item.id, columnKey: column.key }
  await nextTick()
  getEditInputEl()?.focus()
}

const cancelInlineEdit = () => {
  editingCell.value = null
  inlineEditValue.value = ''
}

const saveInlineEdit = async () => {
  if (!editingCell.value || isSavingInline.value) return
  const { itemId, columnKey } = editingCell.value
  const item = items.value.find((i) => i.id === itemId)
  if (!item || isInventoryItemLocked(item)) {
    cancelInlineEdit()
    return
  }
  const column = columns.value.find((c) => c.key === columnKey)
  if (!column || !isColumnEditable(column)) {
    cancelInlineEdit()
    return
  }
  const rawValue = inlineEditValue.value.trim()
  let parsedValue: string | number | boolean = rawValue
  const colType = column.type || (column as any).type
  if (
    colType === 'number' ||
    columnKey.toLowerCase().includes('quantity') ||
    columnKey.toLowerCase() === 'stock' ||
    columnKey.toLowerCase() === 'qty' ||
    columnKey.toLowerCase() === 'sku'
  ) {
    const num = parseFloat(rawValue)
    parsedValue = isNaN(num) ? rawValue : num
  } else if (
    colType === 'currency' ||
    columnKey.toLowerCase().includes('price') ||
    columnKey === 'unitCost'
  ) {
    const num = parseFloat(rawValue.replace(/[^0-9.-]/g, ''))
    parsedValue = isNaN(num) ? 0 : num
  } else if (colType === 'boolean') {
    parsedValue = ['true', '1', 'yes'].includes(rawValue.toLowerCase())
  } else if (columnKey === 'dateIn' || columnKey === 'dateOut' || colType === 'date') {
    parsedValue = rawValue ? rawValue : ''
  }
  const previousValue = item[columnKey]
  const prevDateStr =
    previousValue && typeof previousValue === 'object' && 'toISOString' in previousValue
      ? (previousValue as Date).toISOString().split('T')[0]
      : typeof previousValue === 'string' && previousValue.includes('T')
      ? previousValue.split('T')[0]
      : previousValue
  const previousDiscounted = item.discountedPrice
  const isPriceField = colType === 'currency' || columnKey.toLowerCase().includes('price')
  const isDateField = columnKey === 'dateIn' || columnKey === 'dateOut' || colType === 'date'
  const hasChanged =
    isPriceField && item.discountedPrice !== undefined
      ? parsedValue !== previousDiscounted && String(parsedValue) !== String(previousDiscounted)
      : isDateField
      ? String(parsedValue).trim() !== String(prevDateStr ?? '').trim()
      : parsedValue !== previousValue && String(parsedValue) !== String(previousValue)
  if (!hasChanged) {
    cancelInlineEdit()
    return
  }
  isSavingInline.value = true
  const indexBeforeSave = displayItems.value.findIndex((i) => i.id === itemId)
  if (indexBeforeSave >= 0) {
    lastInlineEditedId.value = itemId
    lastInlineEditedIndex.value = indexBeforeSave
  }
  try {
    const updates: Record<string, any> = { [columnKey]: parsedValue }
    // When editing price and item had discount, sync discountedPrice to new value
    if (isPriceField && item.discountedPrice !== undefined) {
      updates.discountedPrice = parsedValue
    }
    await inventoryStore.updateItem(folderId.value, itemId, updates)
    toast.success('Updated')
  } catch (err: any) {
    toast.error(err.message || 'Failed to update')
  } finally {
    isSavingInline.value = false
    cancelInlineEdit()
  }
}

// Folder will be loaded from Firestore via inventoryStore

const STOCK_LIKE_NAMES = ['stock', 'quantity', 'qty'] as const

function templateFieldsHaveStockLike(fields: TemplateField[] | undefined): boolean {
  if (!fields?.length) return false
  return fields.some((f) =>
    STOCK_LIKE_NAMES.includes(f.name.toLowerCase() as (typeof STOCK_LIKE_NAMES)[number])
  )
}

const SYNTH_STOCK_FIELD_ID = 'storvv-synthetic-stock'

/** Template fields shown in forms/table. Serial folders: no quantity/stock fields. Bulk: quantity drives availability. */
const effectiveTemplateFields = computed((): TemplateField[] => {
  const raw = folder.value?.template?.fields
  if (!raw?.length) return []
  let fields = raw.map((f) => ({ ...f }))
  if (!canShowProfitAndCost.value) {
    fields = fields.filter((f) => f.name !== 'unitCost')
  }

  if (folder.value?.hasSerialNumbers) {
    return fields.filter(
      (f) => !STOCK_LIKE_NAMES.includes(f.name.toLowerCase() as (typeof STOCK_LIKE_NAMES)[number])
    )
  }

  if (templateFieldsHaveStockLike(fields)) {
    return fields
  }
  const synthetic: TemplateField = {
    id: SYNTH_STOCK_FIELD_ID,
    name: 'stock',
    label: 'Quantity',
    type: 'number',
    required: false,
  }
  const dateIdx = fields.findIndex((f) => f.type === 'date')
  if (dateIdx >= 0) {
    fields.splice(dateIdx, 0, synthetic)
  } else {
    fields.push(synthetic)
  }
  return fields
})

function quantityFieldKeyForFolder(): string | undefined {
  const tmpl = folder.value?.template?.fields
  const hit = tmpl?.find((f) =>
    STOCK_LIKE_NAMES.includes(f.name.toLowerCase() as (typeof STOCK_LIKE_NAMES)[number])
  )?.name
  if (hit) return hit
  if (!folder.value?.hasSerialNumbers) return 'stock'
  return undefined
}

/** Ensure bulk (non-serial) rows always persist a positive quantity key expected by receipts. */
function normalizeNonSerialItemPayload(data: Record<string, any>) {
  if (folder.value?.hasSerialNumbers) return
  const qk = quantityFieldKeyForFolder()
  if (!qk) return
  const raw = data[qk]
  const n = typeof raw === 'number' ? raw : parseFloat(String(raw ?? '').trim())
  if (!Number.isFinite(n) || n < 1) {
    data[qk] = 1
  } else {
    data[qk] = Math.floor(n)
  }
}

// Generate columns based on folder template (exclude Model column; show Brand as Product model)
const columns = computed(() => {
  const templateColumns: Array<{ key: string; label: string; sortable: boolean; type?: string }> =
    []

  const fieldSource =
    effectiveTemplateFields.value.length > 0
      ? effectiveTemplateFields.value
      : folder.value?.template?.fields && folder.value.template.fields.length > 0
      ? folder.value.template.fields
      : []

  if (fieldSource.length > 0) {
    const mapped = fieldSource
      .filter((field) => field.name !== 'model')
      .filter((field) => !(field.name === 'unitCost' && !canShowProfitAndCost.value))
      .map((field) => ({
        key: field.name,
        label:
          field.name === 'brand'
            ? 'Product model'
            : field.name.toLowerCase() === 'price'
            ? 'Unit price'
            : field.label || field.name,
        sortable: true,
        type:
          field.type === 'currency' || field.name.toLowerCase() === 'price'
            ? 'currency'
            : field.type,
      }))
    templateColumns.push(...mapped)
  } else {
    // Fallback to default columns if no template
    templateColumns.push(
      { key: 'name', label: 'Product', sortable: true },
      { key: 'sku', label: 'SKU', sortable: true },
      { key: 'price', label: 'Unit price', sortable: true, type: 'currency' }
    )
    if (!folder.value?.hasSerialNumbers) {
      templateColumns.push({ key: 'stock', label: 'Quantity', sortable: true, type: 'number' })
    }
  }

  // After the category's own fields: money (cost, margin), availability, then when, then where from
  if (canShowProfitAndCost.value) {
    if (!templateHasCostPriceField(fieldSource)) {
      templateColumns.push({
        key: 'unitCost',
        label: 'Unit cost',
        sortable: true,
        type: 'currency',
      })
    }
    templateColumns.push({ key: 'margin', label: 'Margin', sortable: false, type: 'margin' })
  }
  templateColumns.push(
    { key: 'availability', label: 'Availability', sortable: true, type: 'availability' },
    { key: 'dateIn', label: 'Date In', sortable: true, type: 'date' },
    { key: 'dateOut', label: 'Date Out', sortable: true, type: 'date' },
    { key: 'source', label: 'Source', sortable: false, type: 'source' }
  )

  return templateColumns
})

function getItemPrimaryLabel(item: InventoryItem): string {
  const first = columns.value[0]
  if (first?.key) {
    const v = item[first.key]
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      return String(v)
    }
  }
  return getInventoryItemDisplayName(item)
}

const items = computed(() => {
  return inventoryStore.items[folderId.value] || []
})

const baseItems = computed(() => {
  if (isSearchActive.value) {
    return folderSearchItems.value ?? []
  }
  if (sortedByUser.value && folderSearchItems.value) return folderSearchItems.value
  return items.value
})

const totalUnitsInFolder = computed(() => {
  const list = items.value
  if (!folder.value || list.length === 0) return 0
  if (folder.value.hasSerialNumbers) {
    return list.length
  }
  const qf = quantityFieldKeyForFolder()
  if (!qf) return list.length
  return list.reduce((sum, item) => {
    const raw = item[qf]
    const n = typeof raw === 'number' ? raw : parseFloat(String(raw))
    const add = Number.isFinite(n) && n > 0 ? n : 0
    return sum + add
  }, 0)
})

/** Composite key: serial + product (brand + product line). Same serial can exist for different product models. */
const getSerialProductKey = (serial: string, brand?: string, model?: string, name?: string) =>
  serialProductCompositeKey(serial, brand, model, name)

/** Set of (serial + product model) keys that already exist in this folder. Used to block duplicate/add when same serial + product exists. */
const existingSerialProductKeysInFolder = computed(() => {
  const set = new Set<string>()
  const folderItems = fullItemsForSerialDup.value ?? items.value
  folderItems.forEach((item: InventoryItem) => {
    const serial = item.serialNo ?? item.serialNumber
    if (serial != null && String(serial).trim() !== '') {
      set.add(getSerialProductKey(String(serial), item.brand, item.model, item.name))
    }
  })
  return set
})

// Available stock value (full category when loaded; otherwise folder aggregate from store).
/** The quantity column the totals row sums (bulk categories only; serial rows are one unit each). */
const itemTotalsQuantityKey = computed(() => {
  if (folder.value?.hasSerialNumbers) return null
  return (
    columns.value.find(
      (c) =>
        c.type === 'number' &&
        STOCK_LIKE_NAMES.includes(c.key.toLowerCase() as (typeof STOCK_LIKE_NAMES)[number])
    )?.key ?? null
  )
})

/**
 * Totals row: every product matching the filters. The list is server-paginated, so sums need the
 * whole category loaded (search loads it); otherwise the folder aggregates stand in when nothing
 * is filtered, and the row is hidden when a filter applies to a partly loaded list.
 */
const itemTotals = computed((): { count: number; units: number | null; value: number } | null => {
  const f = folder.value
  if (!f) return null
  let list: InventoryItem[] | null = null
  if (isSearchActive.value) {
    list = sortedFilteredItems.value
  } else if (availabilityFilter.value === 'all') {
    const full = fullItemsForSerialDup.value ?? items.value
    const expected = f.itemCount ?? 0
    if (full.length > 0 && (full.length >= expected || expected === 0)) list = full
  }
  if (!list) {
    if (isSearchActive.value || availabilityFilter.value !== 'all') return null
    return { count: paginationTotal.value, units: null, value: totalInventoryValue.value }
  }
  const qtyKey = itemTotalsQuantityKey.value
  const units = qtyKey
    ? list.reduce((sum, item) => {
        const raw = item[qtyKey]
        const n = typeof raw === 'number' ? raw : parseFloat(String(raw ?? ''))
        return sum + (Number.isFinite(n) && n > 0 ? n : 0)
      }, 0)
    : null
  return { count: list.length, units, value: computeFolderTotalValue(list, f) }
})

const totalInventoryValue = computed(() => {
  const f = folder.value
  if (!f) return 0
  const list = fullItemsForSerialDup.value ?? items.value
  const expected = f.itemCount ?? 0
  if (list.length > 0 && (list.length >= expected || expected === 0)) {
    return computeFolderTotalValue(list, f)
  }
  return f.totalValue ?? 0
})

// Check if an item has been sold
const isItemSold = (item: InventoryItem) => {
  // Check if item has dateOut (was sold via receipt)
  if (item.dateOut) {
    const dateOutValue = item.dateOut
    const hasDateOut = dateOutValue !== null && dateOutValue !== undefined && dateOutValue !== ''
    return hasDateOut
  }
  return false
}

const isItemOutOnSellerLoan = (item: InventoryItem) => {
  const id = item.sellerLoanOutId
  return id != null && String(id).trim() !== ''
}

/** Sold, on loan, or reserved for balance-due: block edits, discounts, deletion, bulk select. */
const isInventoryItemLocked = (item: InventoryItem) =>
  isItemSold(item) ||
  isItemOutOnSellerLoan(item) ||
  isItemAwaitingPayment(item) ||
  isItemOnInspection(item)

const selectedItemsEligibleForSellerLoan = computed(() =>
  selectedItemsForBulk.value.filter((item) => !isInventoryItemLocked(item))
)

/** Row menu sends one-item override; toolbar uses checkbox selection instead */
const createSellerLoanModalItems = computed(
  (): InventoryItem[] =>
    sellerLoanModalItemsOverride.value ?? selectedItemsEligibleForSellerLoan.value
)

const sellerLoansEnterpriseUnlocked = computed(() => subscriptionFeaturesUi.canUse('seller_loans'))

/** Staff with stock-loan access + plan unlocked + serial-number folder */
const canLoanToSellerUi = computed(
  () =>
    !!(
      can('sellerLoans', 'create') &&
      sellerLoansEnterpriseUnlocked.value &&
      folder.value?.hasSerialNumbers
    )
)

/** Checkboxes so staff can select rows for Stock loan where that feature is unlocked */
const showBulkRowSelection = computed(
  () => canManageInventoryItems.value || canLoanToSellerUi.value
)

const sellerLoanButtonTitle = computed(() => {
  if (!folder.value?.hasSerialNumbers || !can('sellerLoans', 'create')) return ''
  return selectedItemsEligibleForSellerLoan.value.length === 0
    ? 'Select one or more available products using the checkboxes'
    : 'Record a stock loan for the selected products'
})

const getItemDiscountLabel = (item: InventoryItem): string | null => {
  const pct = formatDiscountPercent(item.discountPercentage)
  if (pct) return `-${pct}%`
  if (item.discountAmount != null && item.discountAmount > 0) {
    return `-${formatCurrency(item.discountAmount)}`
  }
  return null
}

// Determine item availability status
const getItemAvailability = (item: InventoryItem) => {
  // Returned and waiting for inspection: not sellable until a manager decides.
  if (isItemOnInspection(item)) return availabilityBadgeForInspection()

  // Check if item is in a refunded receipt (highest priority - returned takes precedence)
  const refundedReceipts = receiptsStore.receipts.filter(
    (r) => r.status === 'refunded' && r.itemIds?.includes(item.id)
  )

  if (refundedReceipts.length > 0) {
    return availabilityBadgeForReturned()
  }

  if (isItemOutOnSellerLoan(item)) {
    return availabilityBadgeForStockLoan(isItemStockLoanPending(item))
  }

  if (isItemAwaitingPayment(item)) {
    const receiptId = item.pendingSaleReceiptId
    const receipt = receiptId ? receiptsStore.receipts.find((r) => r.id === receiptId) : undefined
    return availabilityBadgeForAwaitingPayment(receipt?.receiptNumber)
  }

  if (isItemSold(item)) {
    return availabilityBadgeForSold()
  }

  return availabilityBadgeForAvailable()
}

const getItemSourceBadge = (item: InventoryItem) => {
  let receiptNumber: string | undefined
  if (item.swapIn && item.swapInReceiptId) {
    receiptNumber = receiptsStore.receipts.find((r) => r.id === item.swapInReceiptId)?.receiptNumber
  }
  return getInventorySourceBadge(item, {
    receiptNumber,
    formatPrice: formatCurrency,
  })
}

const getItemCostForDisplay = (item: InventoryItem) => resolveItemUnitCost(item)

function isInventoryUnitCostColumn(column: { key: string; type?: string }): boolean {
  return column.key === 'unitCost'
}

function isInventorySellPriceColumn(column: { key: string; type?: string }): boolean {
  if (isInventoryUnitCostColumn(column) || column.key === 'margin') return false
  const key = column.key.toLowerCase()
  return (
    column.type === 'currency' || key === 'price' || (key.includes('price') && key !== 'unitcost')
  )
}

/** Unsold product with no Unit Price yet (e.g. a swap-in taken without one); it can't be sold. */
function isItemMissingPrice(item: InventoryItem, column: { key: string }): boolean {
  return column.key === 'price' && !item.dateOut && !hasSaleUnitPrice(item)
}

function inventoryMarginClass(item: InventoryItem): string {
  const profit = getItemGrossProfit(item)
  if (profit !== null && profit < 0) return 's-inv-detail__loss'
  return 's-inv-detail__muted'
}

const getItemProfitLabel = (item: InventoryItem) => {
  const profit = getItemGrossProfit(item)
  if (profit === null) return '-'
  return `${profit >= 0 ? '+' : ''}${formatCurrency(profit)}`
}

const getItemMarginLabel = (item: InventoryItem) => {
  const profit = getItemGrossProfit(item)
  if (profit === null) return '-'
  const margin = getItemMarginPercent(item)
  const profitPrefix = profit >= 0 ? '+' : ''
  return `${profitPrefix}${formatCurrency(profit)} · ${formatMarginPercent(margin)}`
}

function normalizeUnitCostPayload(payload: Record<string, any>) {
  if (!canShowProfitAndCost.value) {
    delete payload.unitCost
    return
  }
  if (payload.unitCost === '' || payload.unitCost === null || payload.unitCost === undefined) {
    delete payload.unitCost
    return
  }
  const n = Number(payload.unitCost)
  if (!Number.isFinite(n) || n < 0) delete payload.unitCost
  else payload.unitCost = Math.round(n * 100) / 100
}

const filteredItems = computed(() => {
  let result = [...baseItems.value]

  if (availabilityFilter.value !== 'all') {
    result = result.filter((item) => getItemAvailability(item).status === availabilityFilter.value)
  }

  // Filter by search query - search across all template fields
  if (searchQuery.value) {
    const query = searchQuery.value.toLowerCase()
    result = result.filter((item) => {
      // Search in all item values
      return Object.values(item).some((value) => {
        const strValue = value?.toString().toLowerCase() || ''
        return strValue.includes(query)
      })
    })
  }

  return result
})

interface CheckoutPriceChange {
  initial: number
  sold: number
  by: string
  receiptId?: string
  soldOn?: string
  receiptTo?: string
}

/** A sold unit whose price was changed at checkout: initial and sold price, who, which sale. */
function getCheckoutPriceChange(
  item: InventoryItem | null | undefined
): CheckoutPriceChange | null {
  if (!item?.dateOut) return null
  if (typeof item.soldPrice !== 'number' || typeof item.listPriceAtSale !== 'number') return null
  const receiptId = item.soldReceiptId || undefined
  return {
    initial: item.listPriceAtSale,
    sold: item.soldPrice,
    by: item.priceChangedByName?.trim() || 'a team member',
    receiptId,
    soldOn: formatItemDate(item.dateOut),
    receiptTo: receiptId
      ? dashPath(`/receipts?receipt=${encodeURIComponent(receiptId)}`)
      : undefined,
  }
}

/** "22%", or "<1%" for a tiny change. */
function priceChangePercent(change: Pick<CheckoutPriceChange, 'initial' | 'sold'>): string {
  if (change.initial <= 0) return ''
  const p = Math.abs(((change.sold - change.initial) / change.initial) * 100)
  return `${p > 0 && p < 1 ? '<1' : Math.round(p)}%`
}

function getItemDisplayPrice(item: InventoryItem): string {
  // A unit sold at a price changed at checkout shows what it sold for, with the direction.
  const change = getCheckoutPriceChange(item)
  if (change) {
    const arrow = change.sold > change.initial ? '↑' : '↓'
    return `${formatCurrency(change.sold)} ${arrow}${priceChangePercent(change)}`
  }
  const amount =
    item.discountedPrice !== undefined
      ? item.discountedPrice
      : item.price ?? item.originalPrice ?? 0
  return formatCurrency(amount)
}

// Display list: sorted list, with edited row kept at same position after inline save
const displayItems = ref<InventoryItem[]>([])
const lastInlineEditedId = ref<string | null>(null)
const lastInlineEditedIndex = ref<number>(-1)

const doSort = (list: InventoryItem[]) => {
  list.sort((a, b) => {
    if (currentSort.value.key === 'availability') {
      const aAvail = getItemAvailability(a).status
      const bAvail = getItemAvailability(b).status
      const order = AVAILABILITY_SORT_ORDER
      const aIndex = order.indexOf(aAvail)
      const bIndex = order.indexOf(bAvail)
      return currentSort.value.order === 'asc' ? aIndex - bIndex : bIndex - aIndex
    }
    const key = currentSort.value.key
    return compareSortValues(itemSortValue(a, key), itemSortValue(b, key), currentSort.value.order)
  })
}

/** The value a column sorts by: what the cell shows, as a number or time where it is one. */
function itemSortValue(item: InventoryItem, key: string): unknown {
  if (key === 'dateIn' || key === 'dateOut') return sortableTime(item[key])
  if (key === 'unitCost') return getItemCostForDisplay(item)
  if (key === columns.value[0]?.key) return getItemPrimaryLabel(item)
  if (key === 'stock' && item.stock == null) {
    const qk = quantityFieldKeyForFolder()
    return qk ? item[qk] : undefined
  }
  return item[key]
}

watch(
  [filteredItems, currentSort],
  () => {
    const list = [...filteredItems.value]
    doSort(list)
    if (lastInlineEditedId.value != null && lastInlineEditedIndex.value >= 0) {
      const id = lastInlineEditedId.value
      const idx = lastInlineEditedIndex.value
      const i = list.findIndex((item) => item.id === id)
      if (i >= 0) {
        const [item] = list.splice(i, 1)
        if (item) list.splice(Math.min(idx, list.length), 0, item)
      }
      lastInlineEditedId.value = null
      lastInlineEditedIndex.value = -1
    }
    displayItems.value = list
  },
  // deep: clicking a header changes currentSort.key / .order in place
  { immediate: true, deep: true }
)

const sortedFilteredItems = computed(() => displayItems.value)

const itemForOpenMenu = computed(() => {
  const id = openItemMenuId.value
  if (!id) return null
  return sortedFilteredItems.value.find((i) => i.id === id) ?? null
})

/** Total rows for pagination (server count when not searching; filtered count when searching). */
const paginationTotal = computed(() => {
  if (isClientPaging.value) {
    return sortedFilteredItems.value.length
  }
  const fid = folderId.value
  const fromStore = fid ? inventoryStore.itemsPagination[fid]?.total : undefined
  return fromStore ?? folder.value?.itemCount ?? 0
})

const paginatedItems = computed(() => {
  const list = sortedFilteredItems.value
  if (isClientPaging.value) {
    const start = (currentPage.value - 1) * itemsPerPage.value
    return list.slice(start, start + itemsPerPage.value)
  }
  return list
})

// Reset to first page when filters change; resync server page when not in search mode
watch([searchQuery, currentSort, availabilityFilter], () => {
  currentPage.value = 1
  const fid = folderId.value
  if (fid && !searchQuery.value.trim() && !sortedByUser.value && !isLoadingFolder.value) {
    inventoryStore.fetchItemsPage(fid, 1, itemsPerPage.value, { force: true }).catch((err) => {
      console.warn('[inventory] Refetch page 1 after sort/filter change failed:', err)
    })
  }
})

const toggleSort = (key: string) => {
  sortedByUser.value = true
  if (currentSort.value.key === key) {
    currentSort.value.order = currentSort.value.order === 'asc' ? 'desc' : 'asc'
  } else {
    currentSort.value.key = key
    currentSort.value.order = 'asc'
  }
  // Sync sortBy dropdown with currentSort
  sortBy.value = key
}

const itemSortSelectOptions = [
  { value: 'name', label: 'Sort: Name' },
  { value: 'price', label: 'Sort: Unit price' },
  { value: 'sku', label: 'Sort: SKU' },
  { value: 'dateIn', label: 'Sort: Date in' },
  { value: 'availability', label: 'Sort: Status' },
]

function onItemSortSelect(value: string | number) {
  sortBy.value = String(value)
  handleSortByChange()
}

function itemSortDirection(key: string): 'asc' | 'desc' | null {
  return currentSort.value.key === key ? currentSort.value.order : null
}

function itemAriaSort(key: string): 'ascending' | 'descending' | 'none' {
  const direction = itemSortDirection(key)
  if (direction === 'asc') return 'ascending'
  if (direction === 'desc') return 'descending'
  return 'none'
}

function isNumericItemColumn(column: { key: string; type?: string }) {
  return (
    column.type === 'currency' ||
    column.type === 'number' ||
    column.key === 'margin' ||
    isInventoryUnitCostColumn(column) ||
    isInventorySellPriceColumn(column)
  )
}

const handleSortByChange = () => {
  sortedByUser.value = true
  // Update currentSort when dropdown changes
  if (currentSort.value.key === sortBy.value) {
    // Toggle order if same key
    currentSort.value.order = currentSort.value.order === 'asc' ? 'desc' : 'asc'
  } else {
    // Set new key with ascending order
    currentSort.value.key = sortBy.value
    currentSort.value.order = 'asc'
  }
}

// formatCurrency is now imported from usePreferences for currency conversion

const formatNumber = (value: number | string | undefined) => {
  if (value === undefined || value === null) return '-'
  const num = typeof value === 'string' ? parseFloat(value) : value
  if (isNaN(num)) return value?.toString() || '-'
  return new Intl.NumberFormat('en-US').format(num)
}

const formatItemDate = (date: string | Date | any) => {
  if (!date) return '-'

  try {
    // Handle Firestore Timestamp objects (with toDate method)
    if (date && typeof date === 'object' && typeof date.toDate === 'function') {
      const dateObj = date.toDate()
      if (isNaN(dateObj.getTime())) return '-'
      return dateObj.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    }

    // Handle Firestore Timestamp objects (with seconds property)
    if (date && typeof date === 'object' && 'seconds' in date) {
      const timestamp = date.seconds * 1000 + (date.nanoseconds || 0) / 1000000
      const dateObj = new Date(timestamp)
      if (isNaN(dateObj.getTime())) return '-'
      return dateObj.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    }

    // Handle string representation of Timestamp objects like "Timestamp(seconds=1764553673, nanoseconds=602000000)"
    if (typeof date === 'string' && date.includes('Timestamp') && date.includes('seconds=')) {
      try {
        const secondsMatch = date.match(/seconds=(\d+)/)
        const nanosecondsMatch = date.match(/nanoseconds=(\d+)/)
        if (secondsMatch && secondsMatch[1]) {
          const seconds = parseInt(secondsMatch[1], 10)
          const nanoseconds =
            nanosecondsMatch && nanosecondsMatch[1] ? parseInt(nanosecondsMatch[1], 10) : 0
          const timestamp = seconds * 1000 + nanoseconds / 1000000
          const dateObj = new Date(timestamp)
          if (!isNaN(dateObj.getTime())) {
            const day = dateObj.getDate()
            const month = dateObj.toLocaleDateString('en-US', { month: 'short' })
            const year = dateObj.getFullYear()
            return `${day} ${month} ${year}`
          }
        }
      } catch (e) {
        // Fall through to next check
      }
    }

    // Handle Date objects
    if (date instanceof Date) {
      if (isNaN(date.getTime())) return '-'
      const day = date.getDate()
      const month = date.toLocaleDateString('en-US', { month: 'short' })
      const year = date.getFullYear()
      return `${day} ${month} ${year}`
    }

    // Handle string dates or ISO date strings
    if (typeof date === 'string') {
      // Skip if it looks like a Timestamp string that we couldn't parse
      if (date.includes('Timestamp')) {
        return '-'
      }
      const dateObj = new Date(date)
      if (!isNaN(dateObj.getTime())) {
        const day = dateObj.getDate()
        const month = dateObj.toLocaleDateString('en-US', { month: 'short' })
        const year = dateObj.getFullYear()
        return `${day} ${month} ${year}`
      }
    }

    return '-'
  } catch (error) {
    console.warn('Error formatting date:', date, error)
    return '-'
  }
}

/** Firestore timestamp, Date or date string as a Date; null when it can't be read. */
function toItemDate(value: unknown): Date | null {
  if (!value) return null
  let date: Date | null = null
  if (value instanceof Date) date = value
  else if (typeof value === 'object') {
    const ts = value as { toDate?: () => Date; seconds?: number; nanoseconds?: number }
    if (typeof ts.toDate === 'function') date = ts.toDate()
    else if (typeof ts.seconds === 'number') {
      date = new Date(ts.seconds * 1000 + (ts.nanoseconds || 0) / 1_000_000)
    }
  } else if (typeof value === 'string') {
    const seconds = value.includes('Timestamp') ? value.match(/seconds=(\d+)/)?.[1] : undefined
    if (seconds) date = new Date(parseInt(seconds, 10) * 1000)
    else if (!value.includes('Timestamp')) date = new Date(value)
  }
  return date && !Number.isNaN(date.getTime()) ? date : null
}

/** Date In / Date Out read like sales ("Today, 2:15 pm", "Nov 21"); other date fields keep the full date. */
function itemEventWhen(key: string, value: unknown): { label: string; title: string } | null {
  if (key !== 'dateIn' && key !== 'dateOut') return null
  const date = toItemDate(value)
  return date ? formatSaleWhen(date) : null
}

const getItemDisplayValue = (value: any) => {
  if (value === undefined || value === null || value === '') return '-'

  // Handle Firestore Timestamp objects (with toDate method)
  if (value && typeof value === 'object' && typeof value.toDate === 'function') {
    return formatItemDate(value)
  }

  // Handle Firestore Timestamp objects (with seconds property)
  if (value && typeof value === 'object' && 'seconds' in value) {
    return formatItemDate(value)
  }

  // Check if it's a Timestamp string representation that should be formatted
  if (typeof value === 'string' && (value.includes('Timestamp') || value.includes('seconds='))) {
    const formatted = formatItemDate(value)
    return formatted !== '-' ? formatted : value
  }

  return value
}

const resetFilters = () => {
  const hadSearch = searchQuery.value.trim().length > 0
  searchQuery.value = ''
  sortBy.value = 'name'
  currentSort.value = { key: 'name', order: 'asc' }
  sortedByUser.value = false
  currentPage.value = 1
  if (import.meta.client) {
    try {
      const lsId = route.params.id as string
      if (lsId) {
        localStorage.setItem(`inventory-page-${lsId}`, '1')
      }
    } catch (e) {
      // Ignore localStorage errors
    }
  }
  const fid = folderId.value
  if (!hadSearch && fid && !isLoadingFolder.value) {
    inventoryStore.fetchItemsPage(fid, 1, itemsPerPage.value, { force: true }).catch((err) => {
      console.warn('[inventory] Reset filters refetch failed:', err)
    })
  }
}

/**
 * A new rows-per-page size. Off page 1, the pagination also moves to page 1, and that page
 * change fetches with the new size; on page 1, fetch here.
 */
const onItemsPageSizeChange = (size: number) => {
  itemsPerPage.value = size
  if (currentPage.value === 1) void handlePageChange(1)
}

const handlePageChange = async (page: number) => {
  currentPage.value = page
  // Save to localStorage with folder ID
  if (import.meta.client) {
    try {
      const lsFolderId = route.params.id as string
      if (lsFolderId) {
        localStorage.setItem(`inventory-page-${lsFolderId}`, page.toString())
      }
    } catch (e) {
      // Ignore localStorage errors
    }
  }
  const fid = folderId.value
  if (fid && !isClientPaging.value) {
    isLoadingItems.value = true
    try {
      await inventoryStore.fetchItemsPage(fid, page, itemsPerPage.value, { force: true })
    } catch (err) {
      console.warn('[inventory] Page change fetch failed:', err)
    } finally {
      isLoadingItems.value = false
    }
  }
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

// Watch for page changes to persist
watch(currentPage, (newPage) => {
  if (import.meta.client) {
    try {
      const folderId = route.params.id as string
      if (folderId) {
        localStorage.setItem(`inventory-page-${folderId}`, newPage.toString())
      }
    } catch (e) {
      // Ignore localStorage errors
    }
  }
})

// Watch for folder ID changes and restore pagination
watch(
  () => route.params.id,
  (newFolderId) => {
    folderSearchItems.value = null
    if (searchLoadTimer) {
      clearTimeout(searchLoadTimer)
      searchLoadTimer = null
    }
    if (import.meta.client && newFolderId) {
      try {
        const saved = localStorage.getItem(`inventory-page-${newFolderId}`)
        if (saved) {
          currentPage.value = parseInt(saved, 10)
        } else {
          currentPage.value = 1
        }
      } catch (e) {
        currentPage.value = 1
      }
    }
  },
  { immediate: false }
)

function initializeItemForm() {
  editingItem.value = null
  Object.keys(itemForm).forEach((key) => delete itemForm[key])

  if (folder.value?.hasSerialNumbers) {
    itemForm.brand = ''
    itemForm.model = ''
    serialNumbers.value = ['']
    serialUniqueValues.value = [{}]
  } else {
    serialNumbers.value = []
    serialUniqueValues.value = []
  }

  const fields = effectiveTemplateFields.value.length
    ? effectiveTemplateFields.value
    : folder.value?.template?.fields ?? []
  fields.forEach((field) => {
    if (folder.value?.hasSerialNumbers && (field.name === 'brand' || field.name === 'model')) {
      return
    }

    if (field.type === 'number' || field.type === 'currency') {
      itemForm[field.name] = field.id === SYNTH_STOCK_FIELD_ID ? 1 : 0
    } else if (field.type === 'boolean') {
      itemForm[field.name] = false
    } else if (field.type === 'date') {
      itemForm[field.name] = new Date().toISOString().split('T')[0]
    } else {
      itemForm[field.name] = ''
    }
  })
  const folderTitle = folder.value?.name?.trim()
  if (folder.value?.hasSerialNumbers && folderTitle && fields.some((f) => f.name === 'name')) {
    itemForm.name = folderTitle
  }
  itemForm.unitCost = null
}

/** Desktop edits a product on a full page too: the category URL with ?editing=<product id>. */
const isEditPage = computed(() => typeof route.query.editing === 'string' && isWideScreen.value)

/** Desktop adds products on a full page: the category URL with ?view=add. */
const isItemPage = computed(
  () => (route.query.view === 'add' || isEditPage.value) && isWideScreen.value
)

/** Back from an edit goes to where it was opened: the product's page, or the category. */
const itemPageBack = computed(() => {
  const product = route.query.product
  if (isEditPage.value && typeof product === 'string' && editingItem.value) {
    return {
      to: `${route.path}?product=${encodeURIComponent(product)}`,
      label: getItemPrimaryLabel(editingItem.value) || 'Product',
    }
  }
  return { to: route.path, label: folder.value?.name || 'Category' }
})

function leaveItemPage() {
  if (route.query.view !== 'add' && route.query.editing === undefined) return
  const { view: _view, editing: _editing, ...rest } = route.query
  void router.replace({ query: rest })
}

// A direct load or browser forward to ?editing=<id>: open that product's edit page
watch(
  () => [route.query.editing, folder.value?.id] as const,
  ([editingId, folderId]) => {
    if (typeof editingId !== 'string' || !folderId) return
    if (!isWideScreen.value) {
      leaveItemPage()
      return
    }
    if (showAddItemModal.value && editingItem.value?.id === editingId) return
    void nextTick(async () => {
      const item =
        items.value.find((i) => i.id === editingId) ??
        (await inventoryStore.fetchInventoryItemById(editingId))
      if (route.query.editing !== editingId) return
      if (!item || isInventoryItemLocked(item) || !canManageInventoryItems.value) {
        leaveItemPage()
        return
      }
      handleEditItem(item, true)
    })
  },
  { immediate: true }
)

watch(
  () => [route.query.view, folder.value?.id] as const,
  ([view, folderId]) => {
    if (view === 'add' && folderId && !showAddItemModal.value) {
      // After setup, so everything the opener uses exists on a direct load
      void nextTick(() => openAddItemModal(true))
    }
  },
  { immediate: true }
)

watch(showAddItemModal, (isOpen) => {
  if (!isOpen) leaveItemPage()
})

const isDetailPage = computed(
  () => typeof route.query.product === 'string' && isWideScreen.value && !!mobileDetailItem.value
)

watch(
  () => [route.query.product, items.value] as const,
  ([itemId]) => {
    if (typeof itemId !== 'string') {
      if (showMobileItemDetailPanel.value && isWideScreen.value) {
        showMobileItemDetailPanel.value = false
        mobileDetailItem.value = null
      }
      return
    }
    const found = items.value.find((i) => i.id === itemId)
    if (mobileDetailItem.value?.id === itemId) {
      // Keep the page in step after an edit reloads the list
      if (found && found !== mobileDetailItem.value) mobileDetailItem.value = found
      return
    }
    if (found) {
      openMobileItemDetail(found, true)
      return
    }
    // Not on the loaded page of the list (it's paginated): fetch it directly
    void inventoryStore.fetchInventoryItemById(itemId).then((item) => {
      if (item && route.query.product === itemId && mobileDetailItem.value?.id !== itemId) {
        openMobileItemDetail(item, true)
      }
    })
  },
  { flush: 'post' }
)

watch(showMobileItemDetailPanel, (isOpen) => {
  if (isOpen || route.query.product === undefined) return
  const { product: _product, ...rest } = route.query
  void router.replace({ query: rest })
})

// Leaving the page (back button, browser back) closes the form instead of turning it into a drawer
watch(
  () => route.query.view,
  (view, previous) => {
    if (previous === 'add' && view !== 'add' && showAddItemModal.value && !editingItem.value) {
      showAddItemModal.value = false
    }
  }
)

watch(
  () => route.query.editing,
  (editingId, previous) => {
    if (typeof previous === 'string' && editingId === undefined && showAddItemModal.value) {
      showAddItemModal.value = false
    }
  }
)

async function openAddItemModal(fromRoute = false) {
  if (fromRoute !== true && isWideScreen.value) {
    void router.push({ query: { ...route.query, view: 'add' } })
    return
  }
  await refreshFolderMetadata(true)
  if (!preserveItemDrawerDraft.value) {
    initializeItemForm()
  }
  showAddItemModal.value = true
}

function handleEditItem(item: InventoryItem, fromRoute = false) {
  if (isInventoryItemLocked(item)) {
    toast.error('Cannot edit a product while it is sold or on a stock loan')
    return
  }
  // Desktop: the edit form is its own page, kept in the URL
  if (fromRoute !== true && isWideScreen.value) {
    void router.push({ query: { ...route.query, editing: item.id } })
    return
  }
  preserveItemDrawerDraft.value = false
  // Coming from the Product details page keeps it, so closing the edit goes back to it
  const keepsDetail =
    isDetailPage.value || (isWideScreen.value && typeof route.query.product === 'string')
  if (!keepsDetail) {
    showMobileItemDetailPanel.value = false
    mobileDetailItem.value = null
  }
  cancelInlineEdit()
  editingItem.value = item
  serialNumbers.value = []
  serialUniqueValues.value = []
  // Copy all item data to form; dates (dateIn, dateOut) are not editable
  const systemFields = [
    'id',
    'folderId',
    'createdAt',
    'updatedAt',
    'createdBy',
    'dateOut',
    'dateIn',
    'swapIn',
    'swapInReceiptId',
    'sellerLoanOutId',
    'sellerLoanPartyName',
    'sellerLoanPartyPhone',
    'sellerLoanOutAt',
    'tradeLoanSourceItemId',
    'discountPercentage',
    'discountAmount',
    'originalPrice',
    'discountedPrice',
    ...SERVER_SALE_AND_TRANSFER_FIELDS,
  ] as string[]
  Object.keys(itemForm).forEach((key) => delete itemForm[key])
  Object.keys(item).forEach((key) => {
    if (!systemFields.includes(key)) {
      itemForm[key] = item[key]
    }
  })
  const qk = quantityFieldKeyForFolder()
  if (
    qk &&
    !folder.value?.hasSerialNumbers &&
    (itemForm[qk] === undefined ||
      itemForm[qk] === null ||
      itemForm[qk] === '' ||
      Number(itemForm[qk]) < 1)
  ) {
    itemForm[qk] = 1
  }
  showAddItemModal.value = true
}

const getItemDisplayName = (item: InventoryItem) => {
  return getItemPrimaryLabel(item)
}

const handleDeleteItem = (item: InventoryItem) => {
  if (isInventoryItemLocked(item)) {
    toast.error('Cannot delete while the product is sold or on a stock loan')
    return
  }
  selectedItemForDelete.value = item
  showDeleteItemModal.value = true
}

const handleDuplicateItem = (item: InventoryItem) => {
  if (isInventoryItemLocked(item)) {
    toast.error('Cannot duplicate while the product is sold or on a stock loan')
    return
  }
  if (!canDuplicateByPlan.value) {
    toast.error('Duplicating products is available on Storvv Medium and Enterprise plans.')
    return
  }
  cancelInlineEdit()
  openItemMenuId.value = null
  if (folder.value?.hasSerialNumbers) {
    duplicateSourceItem.value = item
    duplicateSerialNumbers.value = ['']
    duplicateUniqueValues.value = [{}]
    showDuplicateModal.value = true
  } else {
    // No serial numbers: open add form with prefilled data so user can save as new item
    editingItem.value = null
    serialNumbers.value = []
    serialUniqueValues.value = []
    Object.keys(itemForm).forEach((key) => delete itemForm[key])
    const systemFields = [
      'id',
      'folderId',
      'createdAt',
      'updatedAt',
      'createdBy',
      'dateIn',
      'dateOut',
      'swapIn',
      'swapInReceiptId',
      'sellerLoanOutId',
      'sellerLoanPartyName',
      'sellerLoanPartyPhone',
      'sellerLoanOutAt',
      'tradeLoanSourceItemId',
    ]
    Object.keys(item).forEach((key) => {
      if (!systemFields.includes(key)) {
        itemForm[key] = item[key]
      }
    })
    showAddItemModal.value = true
  }
}

const clearDuplicateModal = () => {
  duplicateSourceItem.value = null
  duplicateSerialNumbers.value = []
  duplicateUniqueValues.value = []
}

const validDuplicateSerials = computed(() => {
  const trimmed = duplicateSerialNumbers.value.map((s) => s?.trim()).filter(Boolean)
  return [...new Set(trimmed)]
})

const validDuplicateSerialsCount = computed(() => validDuplicateSerials.value.length)

const hasValidDuplicateSerials = computed(() => validDuplicateSerialsCount.value > 0)

const addDuplicateSerialNumber = () => {
  duplicateSerialNumbers.value.push('')
  duplicateUniqueValues.value.push({})
}

const removeDuplicateSerialNumber = (index: number) => {
  duplicateSerialNumbers.value.splice(index, 1)
  duplicateUniqueValues.value.splice(index, 1)
}

const handleConfirmDuplicate = async () => {
  if (!canDuplicateByPlan.value) {
    toast.error('Duplicating products is available on Storvv Medium and Enterprise plans.')
    return
  }
  const source = duplicateSourceItem.value
  const serials = validDuplicateSerials.value
  if (!source || serials.length === 0 || !folderId.value) return
  const trimmedInputs = duplicateSerialNumbers.value.map((s) => s?.trim()).filter(Boolean)
  if (trimmedInputs.length !== serials.length) {
    toast.error(
      'Duplicate serial numbers are not allowed. Please ensure each serial number is unique.'
    )
    return
  }
  const existing = existingSerialProductKeysInFolder.value
  const productLabel =
    [source.brand, resolveSerialProductLine(source.model, source.name)].filter(Boolean).join(' ') ||
    'this product'
  const alreadyExist = serials.filter((sn) =>
    existing.has(getSerialProductKey(sn, source.brand, source.model, source.name))
  )
  const duplicateRows = serialRowsWithValues(
    duplicateSerialNumbers.value,
    duplicateUniqueValues.value
  )
  const uniqueProblem = serialUniqueValuesProblem(duplicateRows)
  if (uniqueProblem) {
    toast.error(uniqueProblem)
    return
  }
  if (alreadyExist.length > 0) {
    toast.error(
      alreadyExist.length === 1
        ? `Serial number "${alreadyExist[0]}" for ${productLabel} already exists in this folder. Use a different serial number.`
        : `These serial numbers for ${productLabel} already exist: ${alreadyExist.join(
            ', '
          )}. Use different serial numbers.`
    )
    return
  }
  isDuplicating.value = true
  try {
    const systemFields = [
      'id',
      'folderId',
      'createdAt',
      'updatedAt',
      'createdBy',
      'dateIn',
      'dateOut',
      'swapIn',
      'swapInReceiptId',
      'sellerLoanOutId',
      'sellerLoanPartyName',
      'sellerLoanPartyPhone',
      'sellerLoanOutAt',
      'tradeLoanSourceItemId',
    ]
    const baseData: Record<string, any> = {}
    Object.keys(source).forEach((key) => {
      if (!systemFields.includes(key)) {
        baseData[key] = source[key]
      }
    })
    delete baseData.serialNo
    for (const field of bulkUniqueFields.value) delete baseData[field.name]
    const valuesBySerial = new Map(
      duplicateRows.map((row) => [row.serialNo, uniqueValuesForItem(row.values)])
    )
    const itemsToCreate = serials.map((serialNo) => ({
      ...baseData,
      ...valuesBySerial.get(serialNo),
      serialNo,
    }))
    await inventoryStore.createItemsBatch(folderId.value, itemsToCreate)
    if (folder.value) {
      folder.value.itemCount = (folder.value.itemCount || 0) + serials.length
    }
    refreshCurrentItemsPage().catch(() => {})
    showDuplicateModal.value = false
    clearDuplicateModal()
    toast.success(`${serials.length} product${serials.length !== 1 ? 's' : ''} duplicated`)
  } catch (error: any) {
    toast.error(error.message || 'Failed to duplicate. A serial number may already exist.')
  } finally {
    isDuplicating.value = false
  }
}

const handleViewTimeline = async (item: InventoryItem) => {
  selectedItemForTimeline.value = item
  showTimelineModal.value = true
  // Fetch receipts if empty so timeline can show sold/returned info
  if (receiptsStore.receipts.length === 0) {
    await receiptsStore.fetchReceipts({ scope: 'all' })
  }
}

const handleConfirmDeleteItem = (item: InventoryItem, why: DeleteWhy) => {
  showDeleteItemModal.value = false
  selectedItemForDelete.value = null

  const removed = inventoryStore.removeItemOptimistically(folderId.value, item.id)
  if (!removed) return

  toast.deletedWithUndo(
    'Item deleted',
    () => {
      inventoryStore.restoreItem(folderId.value, item)
    },
    async () => {
      try {
        await inventoryStore.deleteItem(folderId.value, item.id, why, item)
        if (folder.value) {
          await inventoryStore.fetchFolder(folderId.value)
          folder.value = inventoryStore.getFolderById(folderId.value) || folder.value
        }
        await inventoryStore.fetchFolders()
      } catch (error: any) {
        toast.error(error.message || 'Failed to delete item')
      }
    },
    5000
  )
}

const bulkDeleteWhy = ref<DeleteWhy>({ reason: 'entered_by_mistake', note: '' })

const openBulkDeleteModal = () => {
  bulkDeleteConfirmed.value = false
  bulkDeleteWhy.value = { reason: 'entered_by_mistake', note: '' }
  showBulkDeleteModal.value = true
}

const handleConfirmBulkDelete = async () => {
  if (!bulkDeleteConfirmed.value || selectedItemsForBulk.value.length === 0) return
  isBulkDeleting.value = true
  const selected = [...selectedItemsForBulk.value]
  const ids = selected.map((i) => i.id)
  const count = ids.length
  try {
    await inventoryStore.deleteItems(
      folderId.value,
      ids,
      { reason: bulkDeleteWhy.value.reason, note: bulkDeleteWhy.value.note?.trim() || undefined },
      selected
    )
    selectedItemsForBulk.value = []
    showBulkDeleteModal.value = false
    bulkDeleteConfirmed.value = false
    if (folder.value) {
      await inventoryStore.fetchFolder(folderId.value)
      folder.value = inventoryStore.getFolderById(folderId.value) || folder.value
    }
    await inventoryStore.fetchFolders()
    toast.success(`${count} product${count !== 1 ? 's' : ''} deleted`)
  } catch (error: any) {
    toast.error(error.message || 'Failed to delete some products')
  } finally {
    isBulkDeleting.value = false
  }
}

const addSerialNumber = () => {
  serialNumbers.value.push('')
  serialUniqueValues.value.push({})
}

const removeSerialNumber = (index: number) => {
  serialNumbers.value.splice(index, 1)
  serialUniqueValues.value.splice(index, 1)
}

/** Serial folders: columns every product needs its own value for (engine number, IMEI). */
const bulkUniqueFields = computed((): TemplateField[] =>
  folder.value?.hasSerialNumbers ? uniqueTemplateFields(effectiveTemplateFields.value) : []
)
const bulkUniqueFieldNames = computed(() => new Set(bulkUniqueFields.value.map((f) => f.name)))
const bulkUniqueFieldLabels = computed(() =>
  bulkUniqueFields.value.map((f) => f.label || f.name).join(', ')
)

/**
 * Serial bulk add, step 1 tick: product model plus the required shared fields shown in that step
 * (same exclusions as `isItemDrawerValid`, minus the per-serial unique columns).
 */
const bulkSharedDetailsReady = computed(() => {
  if (!itemForm.brand || String(itemForm.brand).trim() === '') return false
  const fields =
    effectiveTemplateFields.value.length > 0
      ? effectiveTemplateFields.value
      : folder.value?.template?.fields ?? []
  return fields
    .filter(
      (f) =>
        f.required &&
        f.name !== 'serialNo' &&
        f.name !== 'serialNumber' &&
        f.name !== 'brand' &&
        f.name !== 'model' &&
        f.id !== SYNTH_STOCK_FIELD_ID &&
        !bulkUniqueFieldNames.value.has(f.name)
    )
    .every((f) => !isEmptyItemFormValue(itemForm[f.name]))
})

type SerialRowDraft = { serialNo: string; values: Record<string, string> }

/** Rows with a serial number, each with its trimmed unique values. */
function serialRowsWithValues(
  serials: string[],
  values: Record<string, string>[]
): SerialRowDraft[] {
  return serials
    .map((sn, i) => ({
      serialNo: String(sn ?? '').trim(),
      values: Object.fromEntries(
        bulkUniqueFields.value.map((f) => [f.name, String(values[i]?.[f.name] ?? '').trim()])
      ),
    }))
    .filter((row) => row.serialNo)
}

/** Unique values as stored on the product: numbers for number columns, blanks left out. */
function uniqueValuesForItem(values: Record<string, string>): Record<string, string | number> {
  const out: Record<string, string | number> = {}
  for (const field of bulkUniqueFields.value) {
    const raw = values[field.name]
    if (!raw) continue
    const n = Number(raw)
    out[field.name] = field.type === 'number' && Number.isFinite(n) ? n : raw
  }
  return out
}

/** Message for the first problem with per-serial unique values, or null when they are fine. */
function serialUniqueValuesProblem(rows: SerialRowDraft[]): string | null {
  for (const field of bulkUniqueFields.value) {
    if (!field.required) continue
    const missing = rows.find((row) => !row.values[field.name])
    if (missing) return `Enter the ${field.label || field.name} for serial ${missing.serialNo}.`
  }
  const clash = findUniqueValueClashInBatch(
    rows.map((row) => row.values),
    bulkUniqueFields.value
  )
  return clash
    ? `${clash.fieldLabel} "${clash.value}" is entered more than once. Each product needs its own.`
    : null
}

const handleSaveItem = async () => {
  if (isSavingItem.value) return

  // Validate brand and model when serial numbers are enabled
  if (folder.value?.hasSerialNumbers && !editingItem.value) {
    if (!itemForm.brand || itemForm.brand.toString().trim() === '') {
      toast.warning('Please enter a product model')
      return
    }
  }

  // Validate required fields (include synthetic Quantity when injected)
  const fieldsToValidate =
    effectiveTemplateFields.value.length > 0
      ? effectiveTemplateFields.value
      : folder.value?.template?.fields ?? []
  if (fieldsToValidate.length) {
    const requiredFields = fieldsToValidate.filter(
      (f) =>
        f.required &&
        f.name !== 'serialNo' &&
        f.name !== 'brand' &&
        f.name !== 'model' &&
        f.id !== SYNTH_STOCK_FIELD_ID
    )
    for (const field of requiredFields) {
      if (isEmptyItemFormValue(itemForm[field.name])) {
        toast.warning(`Please fill in the required field: ${field.label || field.name}`)
        return
      }
    }
  }

  isSavingItem.value = true
  try {
    if (editingItem.value) {
      // Capture id, folder, and form snapshot before closing modal (handleCancelItem clears editingItem and itemForm)
      const itemId = editingItem.value.id
      const currentFolderId = folderId.value
      const updates = { ...itemForm }
      normalizeNonSerialItemPayload(updates)
      normalizeUnitCostPayload(updates)
      // A lower stock count needs a reason, recorded with the edit (Returns → Stock out log).
      const original = editingItem.value
      const drop = countDrop(original, { ...original, ...updates }, folder.value)
      let reduction: CountReductionWhy | undefined
      if (drop > 0) {
        const answer = await askCountReduction({
          name: getItemDisplayName(original),
          before: bulkStockOf(original, folder.value) ?? 0,
          after: bulkStockOf({ ...original, ...updates }, folder.value) ?? 0,
          drop,
        })
        if (!answer) {
          isSavingItem.value = false
          return
        }
        reduction = answer
      }
      // Close modal immediately for better UX
      handleCancelItem()
      toast.success('Updating product...')

      // CRITICAL: Wait for item update to complete (ensures data is saved to Firestore)
      await inventoryStore.updateItem(currentFolderId, itemId, updates, reduction)

      // Refresh items list in background (non-blocking) - only for UI sync
      // Item is already updated in local state, so this is just to ensure consistency
      refreshCurrentItemsPage().catch((err) => {
        console.warn('Background items refresh failed (non-critical):', err)
        // Item is already updated in local state, so this is just a sync issue
      })

      toast.success('Product updated successfully!')
    } else {
      // Check if we're in bulk add mode (hasSerialNumbers and serialNumbers array has items)
      if (folder.value?.hasSerialNumbers && serialNumbers.value.length > 0) {
        const validSerialNumbers = validBulkSerialNumbers.value
        if (validSerialNumbers.length === 0) {
          toast.warning('Please add at least one serial number')
          return
        }

        // Check for duplicate serial numbers within the list
        const uniqueSerials = new Set(validSerialNumbers)
        if (uniqueSerials.size !== validSerialNumbers.length) {
          toast.error(
            'Duplicate serial numbers are not allowed. Please ensure each serial number is unique.'
          )
          return
        }

        // Check that none of the (serial + product model) combinations already exist in this folder
        const existing = existingSerialProductKeysInFolder.value
        const productLine = resolveSerialProductLine(itemForm.model, itemForm.name)
        const productLabel =
          [itemForm.brand, productLine].filter(Boolean).join(' ') || 'this product'
        const alreadyExist = validSerialNumbers.filter((sn) =>
          existing.has(getSerialProductKey(sn, itemForm.brand, itemForm.model, itemForm.name))
        )
        if (alreadyExist.length > 0) {
          toast.error(
            alreadyExist.length === 1
              ? `Serial number "${alreadyExist[0]}" for ${productLabel} already exists in this folder. It cannot be added again.`
              : `These serial numbers for ${productLabel} already exist in this folder: ${alreadyExist.join(
                  ', '
                )}. They cannot be added again.`
          )
          return
        }

        const serialRows = serialRowsWithValues(serialNumbers.value, serialUniqueValues.value)
        const uniqueProblem = serialUniqueValuesProblem(serialRows)
        if (uniqueProblem) {
          toast.error(uniqueProblem)
          return
        }

        // Create multiple items with different serial numbers
        const baseItemData = { ...itemForm }
        // Remove serialNo from base data if it exists (we'll add it per item)
        delete baseItemData.serialNo
        for (const field of bulkUniqueFields.value) delete baseItemData[field.name]
        normalizeSerialItemPayload(baseItemData)
        normalizeUnitCostPayload(baseItemData)

        // Create items in batch for much better performance
        const itemsToCreate = serialRows.map((row) => ({
          ...baseItemData,
          ...uniqueValuesForItem(row.values),
          serialNo: row.serialNo,
        }))

        await inventoryStore.createItemsBatch(folderId.value, itemsToCreate)

        // Update folder stats locally (optimistic update)
        if (folder.value) {
          folder.value.itemCount = (folder.value.itemCount || 0) + validSerialNumbers.length
        }

        handleCancelItem()

        // Refresh items list in background (non-blocking) - only for UI sync
        refreshCurrentItemsPage().catch((err) => {
          console.warn('Background items refresh failed (non-critical):', err)
        })

        toast.success(
          `Successfully created ${validSerialNumbers.length} product${
            validSerialNumbers.length !== 1 ? 's' : ''
          }`
        )
      } else {
        // Create single item (normal mode); snapshot form BEFORE cancel clears it
        const newItemPayload = { ...itemForm }
        normalizeNonSerialItemPayload(newItemPayload)
        normalizeUnitCostPayload(newItemPayload)
        handleCancelItem()

        await inventoryStore.createItem(folderId.value, newItemPayload)

        // Update folder stats locally (optimistic update)
        if (folder.value) {
          folder.value.itemCount = (folder.value.itemCount || 0) + 1
        }

        // Refresh items list in background (non-blocking) - only for UI sync
        // Item is already in local state, so this is just to ensure consistency
        refreshCurrentItemsPage().catch((err) => {
          console.warn('Background items refresh failed (non-critical):', err)
          // Item is already created and in local state, so this is just a sync issue
        })

        toast.success('Product created successfully!')
      }
    }
  } catch (error: any) {
    toast.error(error.message || 'Failed to save product')
  } finally {
    isSavingItem.value = false
  }
}

const handleCancelItem = () => {
  itemDrawerClosingViaCancel.value = true
  preserveItemDrawerDraft.value = false
  showAddItemModal.value = false
  editingItem.value = null
  serialNumbers.value = []
  serialUniqueValues.value = []
  Object.keys(itemForm).forEach((key) => delete itemForm[key])
  nextTick(() => {
    itemDrawerClosingViaCancel.value = false
  })
}

// Discount handlers
const handleApplyDiscount = (item: InventoryItem) => {
  if (isInventoryItemLocked(item)) {
    toast.error('Cannot apply discount while the product is sold or on a stock loan')
    return
  }
  selectedItemForDiscount.value = item
  showDiscountModal.value = true
}

const handleRemoveDiscount = async (item: InventoryItem) => {
  if (isInventoryItemLocked(item)) {
    toast.error('Cannot modify discount while the product is sold or on a stock loan')
    return
  }
  if (confirm(`Remove discount from this product?`)) {
    try {
      await inventoryStore.removeDiscount(folderId.value, item.id)
      // Reload items to refresh the display
      await refreshCurrentItemsPage()
      toast.success('Discount removed successfully!')
    } catch (error: any) {
      toast.error(error.message || 'Failed to remove discount')
    }
  }
}

const handleDiscountApplied = async () => {
  // Reload items to refresh the display
  await refreshCurrentItemsPage()
  showDiscountModal.value = false
  selectedItemForDiscount.value = null
}

/** Open while the import waits for the owner to accept or decline price updates. */
const importPricePrompt = ref<{
  match: ImportPriceMatch
  resolve: (accepted: boolean) => void
} | null>(null)
const askImportPriceUpdates = (match: ImportPriceMatch) =>
  new Promise<boolean>((resolve) => {
    importPricePrompt.value = { match, resolve }
  })
const answerImportPricePrompt = (accepted: boolean) => {
  const prompt = importPricePrompt.value
  importPricePrompt.value = null
  prompt?.resolve(accepted)
}

const showBulkPriceModal = ref(false)
const openBulkPriceModal = () => {
  showBulkPriceModal.value = true
}
const handleBulkPriceApplied = async () => {
  selectedItemsForBulk.value = []
  await refreshCurrentItemsPage()
}

const handleBulkDiscountApplied = async () => {
  // Reload items to refresh the display
  await refreshCurrentItemsPage()
  showBulkDiscountModal.value = false
  selectedItemsForBulk.value = []
}

const toggleItemSelection = (item: InventoryItem, checked?: boolean) => {
  // Prevent selecting sold or stock-loaned items
  if (isInventoryItemLocked(item)) {
    // Remove if already selected
    const index = selectedItemsForBulk.value.findIndex((i) => i.id === item.id)
    if (index > -1) {
      selectedItemsForBulk.value.splice(index, 1)
    }
    return
  }

  // If called from checkbox component, use the checked value; otherwise toggle
  if (checked !== undefined) {
    if (checked) {
      if (!selectedItemsForBulk.value.find((i) => i.id === item.id)) {
        selectedItemsForBulk.value.push(item)
      }
    } else {
      const index = selectedItemsForBulk.value.findIndex((i) => i.id === item.id)
      if (index > -1) {
        selectedItemsForBulk.value.splice(index, 1)
      }
    }
  } else {
    const index = selectedItemsForBulk.value.findIndex((i) => i.id === item.id)
    if (index > -1) {
      selectedItemsForBulk.value.splice(index, 1)
    } else {
      selectedItemsForBulk.value.push(item)
    }
  }
}

const isItemSelected = (item: InventoryItem) =>
  selectedItemsForBulk.value.some((selected) => selected.id === item.id)

const allSelectableItemsSelected = computed(() => {
  const selectable = filteredItems.value.filter((item) => !isInventoryItemLocked(item))
  return selectable.length > 0 && selectable.every(isItemSelected)
})

const toggleSelectAll = (checked?: boolean) => {
  // Items that aren't sold / on a stock loan can't be bulk-edited together
  const availableItems = filteredItems.value.filter((item) => !isInventoryItemLocked(item))

  // If called from checkbox component, use the checked value; otherwise toggle
  if (checked !== undefined) {
    selectedItemsForBulk.value = checked ? [...availableItems] : []
  } else {
    if (selectedItemsForBulk.value.length === availableItems.length) {
      selectedItemsForBulk.value = []
    } else {
      selectedItemsForBulk.value = [...availableItems]
    }
  }
}

const openBulkDiscountModal = () => {
  if (selectedItemsForBulk.value.length === 0) {
    toast.warning('Please select at least one item to apply bulk discount')
    return
  }
  showBulkDiscountModal.value = true
}

const openCreateSellerLoanModal = () => {
  if (!subscriptionFeaturesUi.canUse('seller_loans')) {
    toast.error(
      planGateMessage(
        isStaff.value,
        'Stock loans are included on Storvv Enterprise. Upgrade in Settings.'
      )
    )
    return
  }
  if (!folder.value?.hasSerialNumbers) {
    toast.error('Stock loans are only available for folders that track serial numbers.')
    return
  }
  if (selectedItemsEligibleForSellerLoan.value.length === 0) {
    toast.warning('Select available items that are not sold or already on a stock loan.')
    return
  }
  sellerLoanModalItemsOverride.value = null
  showCreateSellerLoanModal.value = true
}

const handleLoanToSellerFromMenu = (item: InventoryItem) => {
  openItemMenuId.value = null
  if (!canManage.value) return
  if (!subscriptionFeaturesUi.canUse('seller_loans')) {
    toast.error(
      planGateMessage(
        isStaff.value,
        'Stock loans are included on Storvv Enterprise. Upgrade in Settings.'
      )
    )
    return
  }
  if (!folder.value?.hasSerialNumbers) {
    toast.error('Stock loans are only available for folders that track serial numbers.')
    return
  }
  if (isInventoryItemLocked(item)) {
    toast.warning('This product is sold or already on a stock loan.')
    return
  }
  sellerLoanModalItemsOverride.value = [item]
  showCreateSellerLoanModal.value = true
}

const handleSellerLoanSuccess = async () => {
  sellerLoanModalItemsOverride.value = null
  selectedItemsForBulk.value = []
  await refreshCurrentItemsPage()
}

watch(showCreateSellerLoanModal, (open) => {
  if (!open) {
    sellerLoanModalItemsOverride.value = null
  }
})

// Export inventory items to Excel
const handleExportToExcel = async () => {
  if (!folder.value || !folder.value.template) {
    toast.error('Folder template not found. Cannot export items.')
    return
  }

  isExporting.value = true
  try {
    const folderItems =
      folderId.value != null
        ? await inventoryStore.fetchItemsAllChunked(folderId.value, { force: true })
        : []
    if (folderItems.length === 0) {
      toast.warning('No items to export.')
      isExporting.value = false
      return
    }

    // Get template fields to determine columns
    const templateFields = folder.value.template.fields || []

    // Create worksheet data
    const worksheetData: any[] = []

    // Add header row with field labels
    const headers: string[] = templateFields.map((field) => field.label || field.name)
    worksheetData.push(headers)

    // Add data rows
    folderItems.forEach((item) => {
      const row: any[] = []
      templateFields.forEach((field) => {
        let value = item[field.name]

        // Format values based on type
        if (value === null || value === undefined) {
          value = ''
        } else if (field.type === 'date' && value) {
          // Format date
          const date = value instanceof Date ? value : new Date(value)
          value = date.toLocaleDateString('en-US', {
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
          })
        } else if (field.type === 'boolean') {
          value = value ? 'Yes' : 'No'
        } else if (field.type === 'currency' || field.type === 'number') {
          value = typeof value === 'number' ? value : parseFloat(value) || 0
        }

        row.push(value)
      })
      worksheetData.push(row)
    })

    // Create workbook and worksheet
    const wb = XLSX.utils.book_new()
    const ws = XLSX.utils.aoa_to_sheet(worksheetData)

    // Set column widths
    const colWidths = templateFields.map((field) => ({
      wch: Math.max(field.label?.length || field.name.length || 10, 15),
    }))
    ws['!cols'] = colWidths

    // Add worksheet to workbook
    XLSX.utils.book_append_sheet(wb, ws, 'Inventory Products')

    // Generate filename
    const folderName = folder.value.name.replace(/[^a-z0-9]/gi, '_').toLowerCase()
    const filename = `${folderName}_inventory_${new Date().toISOString().split('T')[0]}.xlsx`

    // Write and download file
    XLSX.writeFile(wb, filename)

    toast.success(`Successfully exported ${folderItems.length} product(s) to ${filename}`)
  } catch (error: any) {
    console.error('Export error:', error)
    toast.error(`Failed to export products: ${error.message || 'Unknown error'}`)
  } finally {
    isExporting.value = false
  }
}

// Import inventory items from Excel
const handleFileImport = async (event: Event) => {
  const target = event.target as HTMLInputElement
  const file = target.files?.[0]

  if (!file) {
    return
  }

  if (!folder.value || !folder.value.template) {
    toast.error('Folder template not found. Cannot import products.')
    if (fileInputRef.value) {
      fileInputRef.value.value = ''
    }
    return
  }

  isImporting.value = true

  try {
    // Read the file
    const data = await file.arrayBuffer()
    const workbook = XLSX.read(data, { type: 'array' })

    // Get first worksheet
    const firstSheetName = workbook.SheetNames[0]
    if (!firstSheetName) {
      toast.error('Excel file does not contain any worksheets.')
      if (fileInputRef.value) {
        fileInputRef.value.value = ''
      }
      isImporting.value = false
      return
    }
    const worksheet = workbook.Sheets[firstSheetName]
    if (!worksheet) {
      toast.error('Could not read worksheet from Excel file.')
      if (fileInputRef.value) {
        fileInputRef.value.value = ''
      }
      isImporting.value = false
      return
    }

    // Convert to JSON
    const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as any[][]

    if (jsonData.length < 2) {
      toast.error('Excel file must contain at least a header row and one data row.')
      if (fileInputRef.value) {
        fileInputRef.value.value = ''
      }
      isImporting.value = false
      return
    }

    // Get template fields
    const templateFields = folder.value.template.fields || []

    // Parse header row
    const headers = jsonData[0] as string[]

    // Map headers to field names (match by label or name)
    const headerToFieldMap = new Map<string, string>()
    headers.forEach((header, index) => {
      const field = templateFields.find(
        (f) =>
          f.label?.toLowerCase() === header?.toString().toLowerCase() ||
          f.name.toLowerCase() === header?.toString().toLowerCase()
      )
      if (field) {
        headerToFieldMap.set(header.toString(), field.name)
      }
    })

    // Validate required fields
    const requiredFields = templateFields.filter((f) => f.required)
    const missingRequiredFields = requiredFields.filter(
      (field) => !headerToFieldMap.has(field.label || field.name)
    )

    if (missingRequiredFields.length > 0) {
      toast.error(
        `Missing required columns: ${missingRequiredFields
          .map((f) => f.label || f.name)
          .join(', ')}`
      )
      if (fileInputRef.value) {
        fileInputRef.value.value = ''
      }
      isImporting.value = false
      return
    }

    // Process data rows
    const itemsToImport: Array<{ data: any; rowNumber: number }> = []
    const errors: string[] = []

    for (let i = 1; i < jsonData.length; i++) {
      const row = jsonData[i]
      if (!row || row.every((cell) => cell === null || cell === undefined || cell === '')) {
        continue // Skip empty rows
      }

      const itemData: any = {}
      let hasError = false

      templateFields.forEach((field) => {
        // Find column index for this field
        const headerIndex = headers.findIndex(
          (h) =>
            field.label?.toLowerCase() === h?.toString().toLowerCase() ||
            field.name.toLowerCase() === h?.toString().toLowerCase()
        )

        if (headerIndex === -1) {
          if (field.required) {
            errors.push(`Row ${i + 1}: Missing required field "${field.label || field.name}"`)
            hasError = true
          }
          return
        }

        let value = row[headerIndex]

        // Handle empty values
        if (value === null || value === undefined || value === '') {
          if (field.required) {
            errors.push(`Row ${i + 1}: Required field "${field.label || field.name}" is empty`)
            hasError = true
          } else {
            // Set default value based on type
            if (field.type === 'number' || field.type === 'currency') {
              itemData[field.name] = 0
            } else if (field.type === 'boolean') {
              itemData[field.name] = false
            }
          }
          return
        }

        // Parse value based on field type
        try {
          switch (field.type) {
            case 'number':
            case 'currency':
              value = typeof value === 'number' ? value : parseFloat(value)
              if (isNaN(value)) {
                errors.push(`Row ${i + 1}: Invalid number for "${field.label || field.name}"`)
                hasError = true
                return
              }
              break
            case 'date':
              if (typeof value === 'number') {
                // Excel date serial number
                const excelEpoch = new Date(1900, 0, 1)
                value = new Date(excelEpoch.getTime() + (value - 2) * 86400000)
              } else {
                value = new Date(value)
              }
              if (isNaN(value.getTime())) {
                errors.push(`Row ${i + 1}: Invalid date for "${field.label || field.name}"`)
                hasError = true
                return
              }
              value = value.toISOString().split('T')[0] // Store as YYYY-MM-DD
              break
            case 'boolean':
              value =
                value === true ||
                value === 'Yes' ||
                value === 'yes' ||
                value === 'TRUE' ||
                value === 'true' ||
                value === '1'
              break
            case 'select':
              if (field.options && !field.options.includes(value)) {
                errors.push(
                  `Row ${i + 1}: Invalid option "${value}" for "${
                    field.label || field.name
                  }". Must be one of: ${field.options.join(', ')}`
                )
                hasError = true
                return
              }
              break
            default:
              value = value.toString()
          }

          itemData[field.name] = value
        } catch (error: any) {
          errors.push(
            `Row ${i + 1}: Error parsing "${field.label || field.name}": ${error.message}`
          )
          hasError = true
        }
      })

      if (!hasError) {
        itemsToImport.push({ data: itemData, rowNumber: i + 1 })
      }
    }

    // Rows for products already in this category: offer to update their prices from the file,
    // rather than only skipping them (an exported sheet edited and imported back).
    let priceUpdatedCount = 0
    if (itemsToImport.length > 0) {
      let match: ImportPriceMatch | null = null
      try {
        const existing = (
          await inventoryStore.fetchItemsAllChunked(folderId.value, { force: true })
        ).filter((item) => item.folderId === folderId.value)
        const serialField = templateFields.find((f) =>
          ['serialno', 'serialnumber', 'serial_no', 'serial_number'].includes(f.name.toLowerCase())
        )?.name
        match = matchImportPriceUpdates(
          itemsToImport,
          existing as unknown as Array<Record<string, unknown> & { id: string }>,
          { hasSerialNumbers: !!folder.value?.hasSerialNumbers, serialField }
        )
      } catch (err) {
        console.warn('[Import] Could not check existing prices', err)
      }
      if (match && match.updates.length > 0 && (await askImportPriceUpdates(match))) {
        try {
          const result = await inventoryStore.applyBulkPriceChange(folderId.value, {
            updates: match.updates.map((u) => ({
              itemId: u.itemId,
              unitPrice: u.unitPrice,
              costPrice: u.costPrice,
            })),
          })
          priceUpdatedCount = result.updated
          // Bulk folders: matched rows are existing products, so don't add them again.
          if (!folder.value?.hasSerialNumbers) {
            const keep = itemsToImport.filter((entry) => !match!.matchedRows.has(entry.rowNumber))
            itemsToImport.length = 0
            itemsToImport.push(...keep)
          }
        } catch (err) {
          toast.error(
            friendlyErrorMessage(
              err,
              'Could not update prices from this file. New products will still be imported.'
            )
          )
        }
      }
    }

    // Check for duplicate serial numbers - always check if items have serial numbers
    let skippedDuplicates = 0
    const duplicateSerialNumbers: string[] = []

    if (itemsToImport.length > 0) {
      // Find serialNo field name from template - check multiple possible field names
      const serialNoField = templateFields.find(
        (f) =>
          f.name.toLowerCase() === 'serialno' ||
          f.name.toLowerCase() === 'serialnumber' ||
          f.name.toLowerCase() === 'serial_no' ||
          f.name.toLowerCase() === 'serial_number' ||
          f.label?.toLowerCase() === 'serial number' ||
          f.label?.toLowerCase() === 'serial no' ||
          f.label?.toLowerCase() === 'serial'
      )

      // Also check if any items in the import have serial number data (even if field not in template)
      const hasSerialNumberData = itemsToImport.some((itemEntry) => {
        const itemData = itemEntry.data
        return (
          itemData['serialNo'] ||
          itemData['serialNumber'] ||
          itemData['serialno'] ||
          itemData['serialnumber'] ||
          itemData['serial_no'] ||
          itemData['serial_number']
        )
      })

      // Check for duplicates if we have serial number field or data
      if (serialNoField || hasSerialNumberData) {
        // STEP 1: Fetch items ONLY from the current folder
        const currentFolderId = folderId.value
        // console.log('[Import] ========== DUPLICATE CHECK START ==========')
        // console.log('[Import] Current folder ID:', currentFolderId)

        // Force fetch items for this folder (this ensures we get fresh data)
        let existingItems = await inventoryStore.fetchItemsAllChunked(currentFolderId, {
          force: true,
        })

        // STEP 2: Filter to ONLY items from this folder (extra safety check)
        existingItems = existingItems.filter((item) => {
          const matches = item.folderId === currentFolderId
          if (!matches) {
            console.warn('[Import] WARNING: Item from wrong folder detected and filtered out:', {
              itemId: item.id,
              itemFolderId: item.folderId,
              expectedFolderId: currentFolderId,
            })
          }
          return matches
        })

        // console.log('[Import] Existing items in THIS folder only:', existingItems.length)

        // STEP 3: Extract serial numbers from items in THIS folder only
        const existingSerialNumbers = new Set<string>()
        existingItems.forEach((item) => {
          // Double-check folder ID
          if (item.folderId !== currentFolderId) {
            console.error(
              '[Import] ERROR: Item has wrong folderId!',
              item.id,
              item.folderId,
              'expected:',
              currentFolderId
            )
            return
          }

          // Extract serial number from existing item - try multiple possible field names
          let serialNo: any = null
          if (serialNoField) {
            serialNo = item[serialNoField.name]
          }
          if (!serialNo) {
            serialNo =
              item['serialNo'] ||
              item['serialNumber'] ||
              item['serialno'] ||
              item['serialnumber'] ||
              item['serial_no'] ||
              item['serial_number']
          }
          if (serialNo) {
            const serialNoNormalized = serialNo.toString().trim().toLowerCase()
            existingSerialNumbers.add(serialNoNormalized)
            // console.log(`[Import] Found existing serial in folder ${currentFolderId}: "${serialNo.toString().trim()}"`)
          }
        })

        // console.log('[Import] Total unique serial numbers already in folder:', existingSerialNumbers.size)
        // console.log('[Import] Existing serial numbers:', Array.from(existingSerialNumbers))

        const totalItemsFromExcel = itemsToImport.length
        // console.log('[Import] Items from Excel to check:', totalItemsFromExcel)

        // Filter out items with duplicate serial numbers
        const itemsToImportFiltered: Array<{ data: any; rowNumber: number }> = []
        const importBatchSerialNumbers = new Map<string, number>() // Track serial numbers and their first occurrence row

        itemsToImport.forEach((itemEntry) => {
          const itemData = itemEntry.data
          const rowNumber = itemEntry.rowNumber

          // Extract serial number - try multiple possible field names
          const serialNo =
            (serialNoField ? itemData[serialNoField.name] : null) ||
            itemData['serialNo'] ||
            itemData['serialNumber'] ||
            itemData['serialno'] ||
            itemData['serialnumber'] ||
            itemData['serial_no'] ||
            itemData['serial_number']

          // If no serial number found, skip duplicate check for this item (but still import it)
          if (!serialNo || serialNo.toString().trim() === '') {
            // Only add to errors if serial number was required (folder has serial numbers enabled)
            if (folder.value?.hasSerialNumbers) {
              errors.push(`Row ${rowNumber}: Serial number is required but missing`)
              // console.log(`[Import] Row ${rowNumber}: Missing serial number - will skip as validation error`)
              return // Skip this item due to validation error
            }
            // If serial numbers are not required, add item without checking duplicates
            itemsToImportFiltered.push(itemEntry)
            // console.log(`[Import] Row ${rowNumber}: No serial number - adding without duplicate check`)
            return
          }

          const serialNoTrimmed = serialNo.toString().trim()
          const serialNoLower = serialNoTrimmed.toLowerCase()

          // FIRST: Check if this serial number already exists in the CURRENT FOLDER's inventory
          const existsInInventory = existingSerialNumbers.has(serialNoLower)

          if (existsInInventory) {
            // This serial number already exists in THIS folder - SKIP it
            duplicateSerialNumbers.push(serialNoTrimmed)
            skippedDuplicates++
            // console.log(`[Import] Row ${rowNumber}: SKIPPING - Serial "${serialNoTrimmed}" already exists in folder ${folderId.value}`)
            return // Skip this duplicate
          }

          // SECOND: Check if this serial number appears earlier in the import batch
          if (importBatchSerialNumbers.has(serialNoLower)) {
            // Duplicate within the same import file - SKIP it (keep first occurrence)
            duplicateSerialNumbers.push(serialNoTrimmed)
            skippedDuplicates++
            // console.log(`[Import] Row ${rowNumber}: SKIPPING - Serial "${serialNoTrimmed}" is duplicated in import file (first seen at row ${importBatchSerialNumbers.get(serialNoLower)})`)
            return // Skip this duplicate
          }

          // Serial number is UNIQUE - ADD to import list
          itemsToImportFiltered.push(itemEntry)
          importBatchSerialNumbers.set(serialNoLower, rowNumber)
          // console.log(`[Import] Row ${rowNumber}: ✓ ADDING - Serial "${serialNoTrimmed}" is unique and will be imported`)
        })

        // console.log('[Import] ========== DUPLICATE CHECK SUMMARY ==========')
        // console.log('[Import] Folder:', currentFolderId)
        // console.log('[Import] Total items from Excel:', totalItemsFromExcel)
        // console.log('[Import] Items skipped (duplicates in folder):', skippedDuplicates)
        // console.log('[Import] Items that will be IMPORTED (unique):', itemsToImportFiltered.length)
        // console.log('[Import] Items with validation errors:', errors.length)
        // console.log('[Import] ===========================================')

        // Replace itemsToImport with filtered list (only unique items that will be imported)
        itemsToImport.length = 0
        itemsToImport.push(...itemsToImportFiltered)

        if (itemsToImportFiltered.length === 0 && totalItemsFromExcel > 0) {
          console.error('[Import] ⚠️ WARNING: All items were filtered out!')
          console.error('[Import] Original items from Excel:', totalItemsFromExcel)
          console.error('[Import] Items that passed filter:', itemsToImportFiltered.length)
          console.error('[Import] Skipped duplicates:', skippedDuplicates)
          console.error('[Import] Validation errors:', errors.length)
        }
      } else {
        // No serial number field or data found - import all items without duplicate check
        // console.log('[Import] No serial number field or data detected - importing all items without duplicate check')
      }
    }

    // If no items to import after filtering duplicates and errors, show message and exit
    // Only show this if ALL items were duplicates or had errors
    if (itemsToImport.length === 0) {
      const reasons: string[] = []
      if (priceUpdatedCount > 0) {
        toast.success(
          `Updated prices for ${priceUpdatedCount} product${
            priceUpdatedCount === 1 ? '' : 's'
          }. No new products to add.`,
          5000
        )
        await loadItems()
        if (fileInputRef.value) {
          fileInputRef.value.value = ''
        }
        isImporting.value = false
        return
      }

      if (skippedDuplicates > 0) {
        reasons.push(`${skippedDuplicates} duplicate(s)`)
      }
      if (errors.length > 0) {
        reasons.push(`${errors.length} error(s)`)
      }

      if (skippedDuplicates > 0 && errors.length === 0) {
        toast.warning(
          `No new items to import: all ${skippedDuplicates} are already in this category. Import only adds new products. To change prices, use Update prices.`,
          7000
        )
      } else if (reasons.length > 0) {
        toast.warning(
          `No new items to import. All items were skipped: ${reasons.join(', ')}.`,
          5000
        )
      } else {
        toast.warning('No new items to import. Please check your Excel file and try again.', 5000)
      }

      if (fileInputRef.value) {
        fileInputRef.value.value = ''
      }
      isImporting.value = false
      return
    }

    // Show validation errors if any (before confirmation) - duplicates are handled separately
    if (errors.length > 0) {
      const errorCount = errors.length
      const errorPreview = errors.slice(0, 3).join('; ')
      const moreErrors = errorCount > 3 ? ` (and ${errorCount - 3} more)` : ''
      toast.warning(
        `Found ${errorCount} validation error(s) that will be skipped${moreErrors}. The import will continue with valid items.`,
        6000
      )
    }

    // Show import summary in toast
    let summaryMessage = `Importing ${itemsToImport.length} new item(s)...`

    const summaryParts: string[] = []
    if (skippedDuplicates > 0) {
      summaryParts.push(`${skippedDuplicates} duplicate(s) skipped`)
    }
    if (errors.length > 0) {
      summaryParts.push(`${errors.length} error(s) skipped`)
    }

    if (summaryParts.length > 0) {
      summaryMessage += ` (${summaryParts.join(', ')})`
    }

    toast.info(summaryMessage, 4000)

    // console.log('[Import] Items to import:', itemsToImport.length)
    // console.log('[Import] Skipped duplicates:', skippedDuplicates)
    // console.log('[Import] Validation errors:', errors.length)

    // Import items
    let successCount = 0
    let failCount = 0

    for (const itemEntry of itemsToImport) {
      try {
        await inventoryStore.createItem(folderId.value, itemEntry.data)
        successCount++
      } catch (error: any) {
        console.error('Error importing item:', error)
        errors.push(
          `Row ${itemEntry.rowNumber}: Failed to create product - ${
            error.message || 'Unknown error'
          }`
        )
        failCount++
      }
    }

    // Reload folder and items
    if (folder.value) {
      await inventoryStore.fetchFolder(folderId.value)
      folder.value = inventoryStore.getFolderById(folderId.value) || folder.value
    }
    await loadItems()
    await inventoryStore.fetchFolders()

    // Show result
    const resultParts: string[] = []

    if (successCount > 0) {
      resultParts.push(`Successfully imported: ${successCount} item(s)`)
    }

    if (priceUpdatedCount > 0) {
      resultParts.push(`Updated prices: ${priceUpdatedCount} item(s)`)
    }

    if (failCount > 0) {
      resultParts.push(`Failed: ${failCount} item(s)`)
    }

    if (skippedDuplicates > 0) {
      resultParts.push(`Skipped duplicates: ${skippedDuplicates} item(s)`)
    }

    if (errors.length > 0) {
      resultParts.push(`Skipped errors: ${errors.length} row(s)`)
    }

    if (successCount > 0 || priceUpdatedCount > 0) {
      toast.success(resultParts.join('. '), 5000)
    } else if (failCount > 0 || skippedDuplicates > 0 || errors.length > 0) {
      toast.warning(resultParts.join('. '), 5000)
    } else {
      toast.info('Import completed.', 3000)
    }
  } catch (error: any) {
    console.error('Import error:', error)
    toast.error(`Failed to import items: ${error.message || 'Unknown error'}`)
  } finally {
    isImporting.value = false
    if (fileInputRef.value) {
      fileInputRef.value.value = ''
    }
  }
}

// Load folder from Firestore
onMounted(async () => {
  // Add keyboard listener for ESC key
  if (import.meta.client) {
    window.addEventListener('keydown', handleKeyDown)
    document.addEventListener('visibilitychange', handlePageVisible)
  }

  // Wait for auth to be ready
  if (authStore.loading) {
    const checkAuth = setInterval(() => {
      if (!authStore.loading) {
        clearInterval(checkAuth)
        if (authStore.currentUser) {
          loadFolderData()
        } else {
          // User not authenticated, redirect to signin
          navigateTo('/signin')
        }
      }
    }, 100)
    setTimeout(() => {
      clearInterval(checkAuth)
      if (!authStore.loading && authStore.currentUser) {
        loadFolderData()
      } else if (!authStore.loading && !authStore.currentUser) {
        navigateTo('/signin')
      }
    }, 5000)
  } else {
    if (authStore.currentUser) {
      await loadFolderData()
    } else {
      navigateTo('/signin')
    }
  }

  // Items will be loaded by loadFolderData
})

onActivated(() => {
  void refreshFolderMetadata()
})

function handlePageVisible() {
  if (import.meta.client && document.visibilityState === 'visible') {
    void refreshFolderMetadata()
  }
}

// Cleanup keyboard listener and restore body overflow
onBeforeUnmount(() => {
  if (import.meta.client) {
    window.removeEventListener('keydown', handleKeyDown)
    document.removeEventListener('visibilitychange', handlePageVisible)
    document.removeEventListener('mousedown', handleClickOutsideInlineEdit)
    removeItemMenuOutsideListener()
    removeItemMenuPositionListeners()
    removeSubfolderMenuOutsideListener()
    removeSubfolderMenuPositionListeners()
    document.body.style.overflow = ''
  }
})

// Watch for auth state changes
watch(
  () => authStore.currentUser,
  async (user) => {
    if (user && isLoadingFolder.value && !folder.value) {
      await loadFolderData()
    }
  },
  { immediate: false }
)

// Watch for route parameter changes
watch(
  () => route.params.id,
  async (newId, oldId) => {
    if (newId && newId !== oldId && typeof newId === 'string') {
      // Clear previous data
      folder.value = null
      isLoadingFolder.value = true
      // Load new folder
      if (authStore.currentUser) {
        await loadFolderData()
      }
    }
  },
  { immediate: false }
)

watch(
  () => {
    const id = folderId.value
    if (!id) return ''
    const storeFolder = inventoryStore.getFolderById(id)
    if (!storeFolder) return ''
    const fieldNames = storeFolder.template?.fields?.map((field) => field.name).join(',') ?? ''
    return `${storeFolder.trackProfit}:${String(storeFolder.updatedAt ?? '')}:${fieldNames}`
  },
  () => {
    const id = folderId.value
    if (!id) return
    const storeFolder = inventoryStore.getFolderById(id)
    if (storeFolder) applyFolderSnapshot(storeFolder)
  }
)

// Watch for store changes and redirect to folders list (only when user actually switches store, not on initial load/refresh)
watch(
  () => storesStore.currentStoreId,
  async (newStoreId, oldStoreId) => {
    const hadStore = oldStoreId != null && oldStoreId !== ''
    const storeChanged = hadStore && newStoreId != null && newStoreId !== oldStoreId
    if (storeChanged && folderId.value && authStore.currentUser) {
      // User switched store - folders are store-specific, so redirect to folders list
      navigateTo('/dashboard/inventory')
    }
  },
  { immediate: false }
)

const loadFolderData = async (options?: { force?: boolean }) => {
  if (!folderId.value || typeof folderId.value !== 'string') {
    console.error('Invalid folder ID:', folderId.value)
    navigateTo('/dashboard/inventory')
    return
  }

  if (!folder.value) {
    isLoadingFolder.value = true
  }
  try {
    const fetchedFolder = await inventoryStore.fetchFolder(folderId.value, options)
    if (fetchedFolder) {
      applyFolderSnapshot(fetchedFolder)
      useHead({
        title: `${folder.value?.name || 'Folder'} - Inventory - Storvv`,
      })
      // Load items for this folder
      await loadItems(options)
      await inventoryStore.recomputeFolderTotalValue(folderId.value).catch(() => {})
      const refreshed = inventoryStore.getFolderById(folderId.value)
      if (refreshed) applyFolderSnapshot(refreshed)
    } else {
      // Folder not found, show error and redirect back
      toast.error('Folder not found or you do not have access to this folder')
      navigateTo('/dashboard/inventory')
    }
  } catch (error: any) {
    console.error('Error loading folder:', error)
    toast.error(error.message || 'Failed to load folder')
    // Don't redirect immediately - let user see the error
    setTimeout(() => {
      navigateTo('/dashboard/inventory')
    }, 2000)
  } finally {
    isLoadingFolder.value = false
  }
}

// ── Return to supplier: defective stock leaves inventory for Supplier returns ──
const canReturnToSupplier = computed(
  () =>
    (can('products', 'edit') || can('products', 'delete')) &&
    subscriptionFeaturesUi.canUse('supplier_returns')
)
const showReturnToSupplier = ref(false)
const returnToSupplierItem = ref<InventoryItem | null>(null)

function openReturnToSupplier(item: InventoryItem) {
  returnToSupplierItem.value = item
  showReturnToSupplier.value = true
}

function onReturnedToSupplier() {
  toast.success('Sent to Returns and taken out of stock')
  void refreshCurrentItemsPage()
}

// ── Lowered stock counts: asked before saving, recorded with the edit ──
const countReduction = ref<{ name: string; before: number; after: number; drop: number } | null>(
  null
)
const countReductionWhy = reactive<{ reason: CountReductionReason; note: string }>({
  reason: 'count_corrected',
  note: '',
})
const countReductionOptions = Object.entries(COUNT_REDUCTION_REASON_LABELS).map(
  ([value, label]) => ({ value, label })
)
let countReductionResolver: ((why: CountReductionWhy | null) => void) | null = null

function askCountReduction(info: {
  name: string
  before: number
  after: number
  drop: number
}): Promise<CountReductionWhy | null> {
  countReductionWhy.reason = 'count_corrected'
  countReductionWhy.note = ''
  countReduction.value = info
  return new Promise((resolve) => {
    countReductionResolver = resolve
  })
}

function resolveCountReduction(why: CountReductionWhy | null) {
  countReduction.value = null
  countReductionResolver?.(why)
  countReductionResolver = null
}

// ── Write off: damaged or lost stock recorded as a loss (needs products delete) ──
const canWriteOff = computed(() => can('products', 'delete'))
const showWriteOff = ref(false)
const writeOffItem = ref<InventoryItem | null>(null)

function openWriteOff(item: InventoryItem) {
  writeOffItem.value = item
  showWriteOff.value = true
}

function onWrittenOff() {
  toast.success('Written off and taken out of stock')
  void refreshCurrentItemsPage()
}

const refreshCurrentItemsPage = () => {
  const fid = folderId.value
  if (!fid) return Promise.resolve()
  return inventoryStore.fetchItemsPage(fid, currentPage.value, itemsPerPage.value, { force: true })
}

const loadItems = async (options?: { force?: boolean }) => {
  if (!folderId.value || typeof folderId.value !== 'string') {
    return
  }

  const hasItems = (inventoryStore.items[folderId.value]?.length ?? 0) > 0
  if (!hasItems) {
    isLoadingItems.value = true
  }
  try {
    await inventoryStore.fetchItemsPage(folderId.value, currentPage.value, itemsPerPage.value, {
      force: options?.force === true,
    })

    const warmReceipts = () => {
      void receiptsStore.fetchReceipts({ scope: 'all' })
    }
    const refreshFolderCounts = async () => {
      await inventoryStore.fetchFolders(options)
      if (folder.value) {
        const updatedFolder = inventoryStore.getFolderById(folderId.value)
        if (updatedFolder) applyFolderSnapshot(updatedFolder)
      }
    }

    if (isNativePerfContext()) {
      scheduleNativeIdleWork(warmReceipts, 350)
      scheduleNativeIdleWork(() => {
        void refreshFolderCounts()
      }, 900)
    } else {
      await Promise.all([
        receiptsStore.fetchReceipts({ ...options, scope: 'all' }),
        refreshFolderCounts(),
      ])
    }
  } catch (error: any) {
    console.error('Error loading items:', error)
    toast.error(error.message || 'Failed to load items')
  } finally {
    isLoadingItems.value = false
  }
}

async function reloadInventoryDetailPage() {
  if (!authStore.currentUser || !folderId.value) return
  const fetched = await inventoryStore.fetchFolder(folderId.value, { force: true })
  if (fetched) applyFolderSnapshot(fetched)
  await loadItems({ force: true })
}

useDashboardPageRefreshRegister(reloadInventoryDetailPage)
</script>
