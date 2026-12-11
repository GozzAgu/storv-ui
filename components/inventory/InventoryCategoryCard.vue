<template>
  <article
    class="s-c s-category-card"
    :class="{
      's-category-card--selected': selected,
      's-category-card--empty': isEmpty,
      's-category-card--locked': locked,
    }"
  >
    <div class="s-category-card__panel">
      <div class="s-category-card__head">
        <span class="s-category-card__mark" aria-hidden="true">
          <Lock v-if="locked" :size="16" :stroke-width="2" />
          <component :is="kindIcon" v-else :size="16" :stroke-width="2" />
        </span>
        <span class="s-category-card__status" :class="`s-category-card__status--${status.tone}`">
          {{ status.label }}
        </span>
        <div v-if="hasOverlays" class="s-category-card__controls">
          <slot name="checkbox" />
          <slot name="menu" />
        </div>
      </div>

      <h3 class="s-category-card__title">
        <button type="button" class="s-category-card__link" @click="$emit('click')">
          {{ displayName }}<span v-if="locked" class="ds-sr-only">, no access</span>
        </button>
      </h3>

      <ul class="s-category-card__chips">
        <li class="s-category-card__meta">
          <FolderTree v-if="childCount > 0" :size="12" :stroke-width="2" aria-hidden="true" />
          {{ metaLabel }}
        </li>
        <li v-if="hasSerialNumbers" class="s-category-card__chip">Serial</li>
        <li
          v-if="hasOverlays"
          class="s-category-card__status s-category-card__status--inline"
          :class="`s-category-card__status--${status.tone}`"
        >
          {{ status.label }}
        </li>
      </ul>

      <div v-if="showAvailability" class="s-category-card__stock">
        <div class="s-category-card__stock-row">
          <span>Available</span>
          <span class="s-category-card__stock-count">
            {{ availabilityStats!.available }}<span aria-hidden="true">/</span
            ><span class="ds-sr-only"> of </span>{{ availabilityStats!.total }}
          </span>
        </div>
        <div
          class="s-category-card__bar"
          role="progressbar"
          :aria-valuenow="availablePercent"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-label="`${availablePercent}% available`"
        >
          <span :style="{ width: `${availablePercent}%` }" />
        </div>
      </div>
      <!-- Same row on every card, so the grid lines up -->
      <div v-else class="s-category-card__stock s-category-card__stock--quiet">
        <div class="s-category-card__stock-row">
          <span>{{ quietStockLabel }}</span>
        </div>
        <div class="s-category-card__bar" aria-hidden="true"><span style="width: 0" /></div>
      </div>
    </div>

    <div class="s-category-card__foot">
      <div class="s-category-card__figure">
        <span class="s-category-card__label">{{ footLabel }}</span>
        <span class="s-category-card__value">{{ footValue }}</span>
      </div>
      <span class="s-category-card__go" aria-hidden="true">
        <Lock v-if="locked" :size="14" :stroke-width="2" />
        <ArrowRight v-else :size="14" :stroke-width="2" />
      </span>
    </div>
  </article>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ArrowRight, FolderTree, Lock } from '~/icons'
import { folderKindIcon } from '~/utils/category-kind-icons'
import { formatCategoryDisplayName } from '~/utils/inventory-category-format'
import {
  folderAvailabilityPercent,
  type FolderAvailabilityStats,
} from '~/utils/inventory-folder-availability'

const props = withDefaults(
  defineProps<{
    name: string
    type?: string
    itemCount: number
    childCount?: number
    lowStockCount?: number
    totalValue?: number
    /** Pre-formatted stock value shown in the footer. */
    valueLabel?: string
    selected?: boolean
    hasSerialNumbers?: boolean
    allowedDepartmentIds?: string[]
    resolveDepartmentName?: (id: string) => string | undefined
    availabilityStats?: FolderAvailabilityStats | null
    statsLoading?: boolean
    hasOverlays?: boolean
    trackProfit?: boolean
    grossProfitOnHand?: number | null
    showProfit?: boolean
    showDepartments?: boolean
    /** Visible for totals, but this staff member can't open it. */
    locked?: boolean
  }>(),
  {
    type: undefined,
    childCount: 0,
    lowStockCount: 0,
    totalValue: 0,
    valueLabel: '',
    selected: false,
    hasSerialNumbers: false,
    allowedDepartmentIds: undefined,
    resolveDepartmentName: () => undefined,
    availabilityStats: null,
    statsLoading: false,
    hasOverlays: true,
    trackProfit: false,
    grossProfitOnHand: null,
    showProfit: false,
    showDepartments: true,
    locked: false,
  }
)

defineEmits<{
  click: []
}>()

const displayName = computed(() => formatCategoryDisplayName(props.name))
const kindIcon = computed(() => folderKindIcon({ type: props.type, name: props.name }))

const isEmpty = computed(() => (props.childCount ?? 0) === 0 && props.itemCount === 0)

const showAvailability = computed(
  () => !props.locked && (props.availabilityStats?.total ?? 0) > 0 && (props.childCount ?? 0) === 0
)

const quietStockLabel = computed(() => {
  if (props.locked) return 'No access'
  if ((props.childCount ?? 0) > 0) return 'Stock is kept in its subcategories'
  return 'Add products to see stock'
})

const availablePercent = computed(() =>
  props.availabilityStats ? folderAvailabilityPercent(props.availabilityStats) : 0
)

const status = computed<{ label: string; tone: 'neutral' | 'success' | 'warning' | 'error' }>(
  () => {
    if (props.locked) return { label: 'No access', tone: 'neutral' }
    if (isEmpty.value) return { label: 'Empty', tone: 'neutral' }
    const stats = props.availabilityStats
    if (stats && stats.total > 0 && stats.available === 0)
      return { label: 'Sold out', tone: 'error' }
    if (props.lowStockCount > 0) return { label: `${props.lowStockCount} low`, tone: 'warning' }
    return { label: 'In stock', tone: 'success' }
  }
)

const metaLabel = computed(() => {
  if ((props.childCount ?? 0) > 0) {
    const n = props.childCount ?? 0
    return `${n} subcategor${n === 1 ? 'y' : 'ies'}`
  }
  if (isEmpty.value) return 'No items yet'
  const n = props.itemCount
  return `${n} ${n === 1 ? 'item' : 'items'}`
})

const footLabel = computed(() => (props.valueLabel ? 'Stock value' : 'Items'))
const footValue = computed(() => {
  if (props.locked) return 'No access'
  return props.valueLabel || String(props.itemCount)
})
</script>
