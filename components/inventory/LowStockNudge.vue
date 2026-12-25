<template>
  <div v-if="visibleItems.length > 0" class="s-c s-lowstock" role="status">
    <span class="s-lowstock__icon" aria-hidden="true">
      <PackageMinus :size="18" :stroke-width="2" />
    </span>

    <p class="s-lowstock__title">
      {{ items.length }} {{ items.length === 1 ? 'item is' : 'items are' }} running low
    </p>

    <button
      type="button"
      class="s-lowstock__dismiss"
      aria-label="Dismiss low stock notice"
      @click="$emit('dismiss')"
    >
      <X :size="16" :stroke-width="2" aria-hidden="true" />
    </button>

    <ul class="s-lowstock__items">
      <li v-for="row in visibleItems" :key="row.id" class="s-lowstock__chip">
        {{ row.productName }} <span class="s-lowstock__count">{{ row.quantity }} left</span>
      </li>
      <li v-if="overflow > 0" class="s-lowstock__chip s-lowstock__chip--more">+{{ overflow }} more</li>
    </ul>

    <NuxtLink :to="inventoryTo" class="s-lowstock__cta">
      Restock
      <ArrowRight :size="15" :stroke-width="2" aria-hidden="true" />
    </NuxtLink>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ArrowRight, PackageMinus, X } from '~/icons'
import type { LowStockRow } from '~/utils/low-stock-items'

const props = withDefaults(
  defineProps<{
    items: LowStockRow[]
    inventoryTo?: string
    max?: number
  }>(),
  { inventoryTo: '/dashboard/inventory', max: 4 }
)

defineEmits<{ (e: 'dismiss'): void }>()

const visibleItems = computed(() => props.items.slice(0, props.max))
const overflow = computed(() => Math.max(0, props.items.length - props.max))
</script>
