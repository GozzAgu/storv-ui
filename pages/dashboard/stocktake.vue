<template>
  <div class="ds-root s-c s-page s-stocktake-page">
    <SPageHeader title="Stocktake">
      <template #eyebrow>
        <p class="s-page-header__eyebrow">Inventory check</p>
      </template>
      <template #description>
        Count what's on the shelf and compare it with what the system expects. Every item
        that's short or over is flagged, so shrinkage is caught now — not at year end.
      </template>
    </SPageHeader>

    <div v-if="loading" class="s-stocktake__grid" aria-hidden="true">
      <SCard><SSkeleton width="60%" height="18px" /></SCard>
      <SCard><SSkeleton width="40%" height="18px" /></SCard>
    </div>

    <SEmptyState
      v-else-if="sheet.length === 0"
      title="Nothing to count yet"
      description="Add products with quantities to your inventory and they'll show up here to count."
    />

    <div v-else class="s-stocktake__grid">
      <!-- Count sheet -->
      <div class="s-stocktake__sheet">
        <SCard v-for="group in groups" :key="group.folderId" :title="group.category">
          <div class="s-stocktake__rows">
            <div
              v-for="row in group.rows"
              :key="row.itemId"
              class="s-stocktake__row"
              :class="rowStateClass(row)"
            >
              <div class="s-stocktake__item">
                <span class="s-stocktake__name">{{ row.productName }}</span>
                <span class="s-stocktake__system">System: {{ row.systemQty }}</span>
              </div>
              <SInput
                v-model="counts[row.itemId]"
                type="number"
                inputmode="numeric"
                min="0"
                autocomplete="off"
                placeholder="—"
                class="s-stocktake__count"
                :aria-label="`Counted ${row.productName}`"
              />
              <span class="s-stocktake__diff">{{ diffLabel(row) }}</span>
            </div>
          </div>
        </SCard>
      </div>

      <!-- Summary -->
      <div class="s-stocktake__right">
        <SCard>
          <p class="s-stocktake__label">Counted</p>
          <p class="s-stocktake__counted">
            {{ summary.countedItems }}<span>/{{ summary.itemsOnSheet }}</span>
          </p>
          <p class="s-stocktake__hint">items checked</p>

          <ul class="s-stocktake__tally">
            <li class="is-match"><span>Match</span><span>{{ summary.matched }}</span></li>
            <li class="is-short"><span>Short</span><span>{{ summary.short }}</span></li>
            <li class="is-over"><span>Over</span><span>{{ summary.over }}</span></li>
          </ul>
        </SCard>

        <SCard
          :class="[
            's-stocktake__shrink',
            summary.shortUnits > 0 ? 's-stocktake__shrink--danger' : 's-stocktake__shrink--ok',
          ]"
        >
          <p class="s-stocktake__label">Shrinkage</p>
          <p class="s-stocktake__shrink-value">
            {{ formatCurrency(summary.shortUnits > 0 ? summary.shrinkageValue : 0) }}
          </p>
          <p class="s-stocktake__hint">
            {{
              summary.shortUnits > 0
                ? `${summary.shortUnits} ${summary.shortUnits === 1 ? 'unit' : 'units'} short · at sale price`
                : 'No missing stock'
            }}
          </p>
        </SCard>

        <div class="s-stocktake__foot">
          <p class="s-stocktake__by">Counted by {{ staffName }} · {{ todayLabel }}</p>
          <SButton :disabled="summary.countedItems === 0" @click="copyReport">
            <template #leading>
              <component :is="copied ? Check : Copy" :size="16" :stroke-width="2" aria-hidden="true" />
            </template>
            {{ copied ? 'Copied' : 'Copy stocktake report' }}
          </SButton>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { Check, Copy } from '~/icons'
import { useUserStore } from '~/stores/user'
import { useStoresStore } from '~/stores/stores'
import { usePreferences } from '~/composables/usePreferences'
import { useStockCountSheet } from '~/composables/useStockCountSheet'
import {
  classifyVariance,
  groupCountSheet,
  stocktakeSummaryText,
  summarizeStocktake,
  type CountSheetRow,
} from '~/utils/stocktake'

definePageMeta({ layout: 'dashboard' })

const userStore = useUserStore()
const storesStore = useStoresStore()
const { formatCurrency } = usePreferences()
const { sheet, loading, load } = useStockCountSheet()

const counts = reactive<Record<string, number | null>>({})
const copied = ref(false)
const now = new Date()

onMounted(() => void load())

const groups = computed(() => groupCountSheet(sheet.value))
const summary = computed(() => summarizeStocktake(sheet.value, counts))

function hasCount(row: CountSheetRow): boolean {
  const raw = counts[row.itemId]
  return raw !== null && raw !== undefined && (raw as unknown) !== ''
}

function diffFor(row: CountSheetRow): number {
  return (Number(counts[row.itemId]) || 0) - row.systemQty
}

function rowStateClass(row: CountSheetRow): string {
  if (!hasCount(row)) return ''
  return `is-${classifyVariance(diffFor(row))}`
}

function diffLabel(row: CountSheetRow): string {
  if (!hasCount(row)) return ''
  const diff = diffFor(row)
  if (diff === 0) return '✓'
  return diff > 0 ? `+${diff}` : `${diff}`
}

const staffName = computed(() => {
  const u = userStore.userData as Record<string, unknown> | null | undefined
  const full = (u?.fullName as string) || [u?.firstName, u?.lastName].filter(Boolean).join(' ').trim()
  return (full || (u?.name as string) || 'Staff').toString()
})

const storeName = computed(
  () => storesStore.currentStore?.name || storesStore.currentStore?.storeName || ''
)

const todayLabel = computed(() =>
  now.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
)

async function copyReport() {
  const text = stocktakeSummaryText({
    storeName: storeName.value,
    staffName: staffName.value,
    day: now,
    rows: sheet.value,
    counts,
    summary: summary.value,
    fmt: formatCurrency,
  })
  try {
    await navigator.clipboard.writeText(text)
    copied.value = true
    setTimeout(() => (copied.value = false), 1800)
  } catch {
    /* clipboard unavailable — no-op */
  }
}
</script>
