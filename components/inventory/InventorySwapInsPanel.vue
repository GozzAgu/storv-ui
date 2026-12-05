<template>
  <div class="s-c s-swap-ins">
    <div v-if="loading" class="s-table-wrap" role="status" aria-label="Loading swap-ins">
      <div v-for="i in 4" :key="i" class="s-swap-ins__skeleton">
        <SSkeleton width="40%" height="14px" />
        <SSkeleton width="20%" height="14px" />
      </div>
    </div>

    <SCard v-else-if="loadError">
      <SEmptyState title="Couldn't load swap-ins" :description="loadError">
        <template #actions><SButton @click="load">Try again</SButton></template>
      </SEmptyState>
    </SCard>

    <SCard v-else-if="filteredItems.length === 0">
      <SEmptyState :title="emptyTitle" :description="emptyDescription" />
    </SCard>

    <template v-else>
      <!-- Phone: one row per swap-in -->
      <SCard flush class="s-only-sm">
        <ul class="s-list">
          <li v-for="item in paginatedItems" :key="item.id">
            <div class="s-list__item">
              <button type="button" class="s-list__main s-list__hit" @click="openItem(item)">
                <span class="s-list__primary">{{ getInventoryItemDisplayName(item) }}</span>
                <span class="s-list__secondary">
                  {{ folderName(item.folderId) }}
                  <template v-if="itemDate(item)">
                    · {{ formatSaleWhen(itemDate(item)).label }}</template
                  >
                  <template v-if="itemSerial(item)"> · {{ itemSerial(item) }}</template>
                </span>
              </button>
              <div class="s-list__end">
                <template v-if="canViewFinancials">
                  <SBadge v-if="!hasSaleUnitPrice(item)" tone="warning">No price</SBadge>
                  <span v-else class="s-list__value">{{
                    formatCurrency(Number(item.price) || 0)
                  }}</span>
                </template>
                <SBadge :tone="item.dateOut ? 'neutral' : 'success'">
                  {{ item.dateOut ? 'Sold' : 'In stock' }}
                </SBadge>
              </div>
              <template v-if="canManageInventoryItems">
                <SButton
                  v-if="swapInNeedsPrice(item)"
                  size="sm"
                  :aria-label="`Set a price for ${getInventoryItemDisplayName(item)}`"
                  @click="openSetPrice(item)"
                >
                  Set price
                </SButton>
                <SButton
                  v-else-if="!item.dateOut"
                  variant="secondary"
                  size="sm"
                  :to="itemLink(item, true)"
                  :aria-label="`Edit ${getInventoryItemDisplayName(item)}`"
                >
                  Edit
                </SButton>
              </template>
            </div>
          </li>
        </ul>
      </SCard>

      <!-- Tablet and desktop: table -->
      <div class="s-table-wrap s-hide-sm">
        <table class="s-table">
          <thead>
            <tr>
              <th scope="col">Product</th>
              <th scope="col" class="s-hide-sm">Category</th>
              <th scope="col" class="s-hide-md">Date in</th>
              <th v-if="canViewProfitAndCost" scope="col" class="s-table__num">Cost price</th>
              <th v-if="canViewFinancials" scope="col" class="s-table__num">Unit price</th>
              <th scope="col">Status</th>
              <th v-if="canManageInventoryItems" scope="col" class="s-table__actions">
                <span class="ds-sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="item in paginatedItems"
              :key="item.id"
              class="s-table__row--interactive"
              tabindex="0"
              @click="openItem(item)"
              @keydown.enter.self="openItem(item)"
            >
              <td>
                <div class="s-swap-ins__name">
                  <span class="s-table__primary">{{ getInventoryItemDisplayName(item) }}</span>
                  <span v-if="itemSerial(item)" class="s-table__secondary">
                    Serial: {{ itemSerial(item) }}
                  </span>
                </div>
              </td>
              <td class="s-hide-sm">{{ folderName(item.folderId) }}</td>
              <td class="s-hide-md s-table__muted">
                <span v-if="itemDate(item)" :title="formatSaleWhen(itemDate(item)).title">{{
                  formatSaleWhen(itemDate(item)).label
                }}</span>
                <template v-else>-</template>
              </td>
              <td v-if="canViewProfitAndCost" class="s-table__num">
                <template v-if="resolveItemUnitCost(item) !== undefined">
                  {{ formatCurrency(resolveItemUnitCost(item)!) }}
                </template>
                <span v-else class="s-table__muted">-</span>
              </td>
              <td v-if="canViewFinancials" class="s-table__num">
                <SBadge v-if="!hasSaleUnitPrice(item)" tone="warning">No price</SBadge>
                <template v-else>{{ formatCurrency(Number(item.price) || 0) }}</template>
              </td>
              <td>
                <SBadge :tone="item.dateOut ? 'neutral' : 'success'">
                  {{ item.dateOut ? 'Sold' : 'In stock' }}
                </SBadge>
              </td>
              <td v-if="canManageInventoryItems" class="s-table__actions" @click.stop>
                <SButton
                  v-if="swapInNeedsPrice(item)"
                  size="sm"
                  :aria-label="`Set a price for ${getInventoryItemDisplayName(item)}`"
                  @click="openSetPrice(item)"
                >
                  Set price
                </SButton>
                <SButton
                  v-else-if="!item.dateOut"
                  variant="secondary"
                  size="sm"
                  :to="itemLink(item, true)"
                  :aria-label="`Edit ${getInventoryItemDisplayName(item)}`"
                >
                  Edit
                </SButton>
              </td>
            </tr>
          </tbody>
          <!-- What every swap-in matching the filters adds up to (not just this page) -->
          <tfoot v-if="canViewProfitAndCost || canViewFinancials" class="s-table__totals">
            <tr>
              <td>
                <span class="s-table__totals-label">
                  {{ filteredItems.length }}
                  {{ filteredItems.length === 1 ? 'swap-in' : 'swap-ins' }}
                </span>
              </td>
              <td class="s-hide-sm" />
              <td class="s-hide-md" />
              <td v-if="canViewProfitAndCost" class="s-table__num">
                <span class="s-table__totals-value">{{ formatCurrency(filteredTotals.cost) }}</span>
              </td>
              <td v-if="canViewFinancials" class="s-table__num">
                <span class="s-table__totals-value">{{
                  formatCurrency(filteredTotals.price)
                }}</span>
              </td>
              <td />
              <td v-if="canManageInventoryItems" class="s-table__actions" />
            </tr>
          </tfoot>
        </table>
      </div>
    </template>

    <SPagination
      v-if="!loading"
      :current-page="currentPage"
      v-model:page-size="rowsPerPage"
      :page-size-options="pageSizeOptions"
      :total="filteredItems.length"
      label="Swap-ins pagination"
      @page-change="(page: number) => (currentPage = page)"
    />

    <SDialog
      v-model:open="setPriceOpen"
      title="Set a price"
      :description="
        pricingItem
          ? `${getInventoryItemDisplayName(pricingItem)} can be sold once it has a Unit Price.`
          : undefined
      "
      size="sm"
      :dismissible="!savingPrice"
    >
      <SForm @submit.prevent="savePrice">
        <SField label="Unit price" required :hint="costHint">
          <SInput
            v-model.number="priceInput"
            type="number"
            step="0.01"
            :min="0"
            required
            placeholder="0.00"
          >
            <template #prefix>{{ currencySymbol }}</template>
          </SInput>
        </SField>
      </SForm>
      <template #footer>
        <SDialogActions
          primary-label="Save price"
          :primary-loading="savingPrice"
          :primary-disabled="!priceIsValid"
          :cancel-disabled="savingPrice"
          @cancel="setPriceOpen = false"
          @primary="savePrice"
        />
      </template>
    </SDialog>
  </div>
</template>

<script setup lang="ts">
import { useTablePageSize } from '~/composables/useTablePageSize'
import { computed, onMounted, ref, watch } from 'vue'
import SBadge from '~/components/s/SBadge.vue'
import SButton from '~/components/s/SButton.vue'
import SCard from '~/components/s/SCard.vue'
import SDialog from '~/components/s/SDialog.vue'
import SDialogActions from '~/components/s/SDialogActions.vue'
import SField from '~/components/s/SField.vue'
import SForm from '~/components/s/SForm.vue'
import SInput from '~/components/s/SInput.vue'
import SEmptyState from '~/components/s/SEmptyState.vue'
import SPagination from '~/components/s/SPagination.vue'
import SSkeleton from '~/components/s/SSkeleton.vue'
import { useInventoryStore, type InventoryItem } from '~/stores/inventory'
import {
  getInventoryItemDisplayName,
  getInventoryItemField,
} from '~/composables/useInventoryItemDisplay'
import { useDashboardPaths } from '~/composables/useDashboardPaths'
import { usePreferences } from '~/composables/usePreferences'
import { resolveItemUnitCost } from '~/utils/inventory-item-cost'
import { hasSaleUnitPrice, swapInNeedsPrice } from '~/utils/inventory-item-price'
import type { SwapInStatusFilter } from '~/utils/swap-in-credit'
import { useSwapInItems } from '~/composables/useSwapInItems'
import { formatSaleWhen } from '~/utils/sale-display'
import { useAppToast } from '~/composables/useAppToast'

const { pageSize: rowsPerPage, pageSizeOptions } = useTablePageSize('swap-ins')

const inventoryStore = useInventoryStore()
const { canManageInventoryItems, canViewFinancials, canViewProfitAndCost } = usePermissions()
const { formatCurrency, preferences } = usePreferences()
const currencySymbol = computed(() => preferences.value?.currencySymbol || '$')
const toast = useAppToast()
const { dashPath } = useDashboardPaths()

/** Search and status come from the toolbar in the page's card header. */
const props = defineProps<{ search: string; status: SwapInStatusFilter }>()
const searchQuery = computed(() => props.search)
const statusFilter = computed(() => props.status)
const currentPage = ref(1)

// Shared with the page, which loads it so the tab count shows before the tab is opened.
const {
  items,
  loading: loadingItems,
  loaded,
  loadError,
  load: loadItems,
  patchItem,
} = useSwapInItems()
const loading = computed(() => loadingItems.value && !loaded.value)

function load() {
  return loadItems({ force: true })
}

onMounted(() => {
  if (!loaded.value) void loadItems()
})

// ── Set price ─────────────────────────────────────────────
const setPriceOpen = ref(false)
const pricingItem = ref<InventoryItem | null>(null)
const priceInput = ref<number | ''>('')
const savingPrice = ref(false)

const priceIsValid = computed(() => {
  const n = Number(priceInput.value)
  return priceInput.value !== '' && Number.isFinite(n) && n > 0
})

const costHint = computed(() => {
  if (!pricingItem.value || !canViewProfitAndCost.value) return undefined
  const cost = resolveItemUnitCost(pricingItem.value)
  return cost !== undefined ? `You paid ${formatCurrency(cost)} for it.` : undefined
})

function openSetPrice(item: InventoryItem) {
  pricingItem.value = item
  priceInput.value = ''
  setPriceOpen.value = true
}

async function savePrice() {
  const item = pricingItem.value
  if (!item || !priceIsValid.value || savingPrice.value) return
  const price = Number(priceInput.value)
  savingPrice.value = true
  try {
    await inventoryStore.updateItem(item.folderId, item.id, { price })
    patchItem(item.id, { price })
    setPriceOpen.value = false
    toast.success(
      `${getInventoryItemDisplayName(item)} is ready to sell at ${formatCurrency(price)}`
    )
  } catch (error) {
    toast.error(error instanceof Error ? error.message : 'Could not save the price')
  } finally {
    savingPrice.value = false
  }
}

const foldersById = computed(() => new Map(inventoryStore.folders.map((f) => [f.id, f])))

function folderName(folderId: string): string {
  return foldersById.value.get(folderId)?.name ?? '-'
}

function itemSerial(item: InventoryItem): string {
  return (
    getInventoryItemField(item, 'serialNo') ||
    getInventoryItemField(item, 'serialNumber') ||
    getInventoryItemField(item, 'serial')
  )
}

const filteredItems = computed(() => {
  const q = searchQuery.value.trim().toLowerCase()
  return items.value.filter((item) => {
    if (statusFilter.value === 'in-stock' && item.dateOut) return false
    if (statusFilter.value === 'sold' && !item.dateOut) return false
    if (statusFilter.value === 'no-price' && !swapInNeedsPrice(item)) return false
    if (!q) return true
    return [getInventoryItemDisplayName(item), itemSerial(item), folderName(item.folderId)]
      .join(' ')
      .toLowerCase()
      .includes(q)
  })
})

watch([searchQuery, statusFilter], () => {
  currentPage.value = 1
})

/** Cost and Unit Price of every swap-in matching the filters; items without one add nothing. */
const filteredTotals = computed(() =>
  filteredItems.value.reduce(
    (sum, item) => {
      sum.cost += resolveItemUnitCost(item) ?? 0
      if (hasSaleUnitPrice(item)) sum.price += Number(item.price) || 0
      return sum
    },
    { cost: 0, price: 0 }
  )
)

const paginatedItems = computed(() =>
  filteredItems.value.slice(
    (currentPage.value - 1) * rowsPerPage.value,
    currentPage.value * rowsPerPage.value
  )
)

const emptyTitle = computed(() => {
  if (items.value.length === 0) return 'No swap-ins yet'
  if (searchQuery.value.trim()) return 'No matching swap-ins'
  if (statusFilter.value === 'no-price') return 'Every swap-in has a price'
  return 'No swap-ins here'
})

const emptyDescription = computed(() => {
  if (items.value.length === 0)
    return 'Devices you take in as part payment on a sale will show here.'
  if (!searchQuery.value.trim() && statusFilter.value === 'no-price')
    return 'Swap-ins taken in without a Unit Price show here until someone sets one.'
  return 'Try another search or status.'
})

/** The item in its category; `edit` opens its edit form there. */
function itemLink(item: InventoryItem, edit = false) {
  return {
    path: dashPath(`/inventory/${item.folderId}`),
    query: edit ? { item: item.id, edit: '1' } : { item: item.id },
  }
}

function openItem(item: InventoryItem) {
  void navigateTo(itemLink(item))
}

/** When the swap-in came in (Firestore timestamps included), or null when unknown. */
function itemDate(item: InventoryItem): Date | null {
  const value: unknown = item.dateIn ?? item.createdAt
  if (!value) return null
  const date =
    value instanceof Date
      ? value
      : typeof (value as { toDate?: () => Date }).toDate === 'function'
      ? (value as { toDate: () => Date }).toDate()
      : new Date(value as string)
  return Number.isFinite(date.getTime()) ? date : null
}
</script>

<style scoped>
.s-swap-ins {
  display: flex;
  flex-direction: column;
  gap: var(--s-space-4, 16px);
}

.s-swap-ins__name {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.s-swap-ins__skeleton {
  display: flex;
  justify-content: space-between;
  padding: var(--s-space-3, 12px) var(--s-space-4, 16px);
}
</style>
