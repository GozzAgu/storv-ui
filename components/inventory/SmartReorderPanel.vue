<template>
  <section v-if="loading || forecast.length > 0" class="s-c s-reorder" aria-label="Smart reorder forecast">
    <header class="s-reorder__head">
      <span class="s-reorder__icon" aria-hidden="true">
        <Sparkles :size="18" :stroke-width="2" />
      </span>
      <div class="s-reorder__headtext">
        <h2 class="s-reorder__title">Smart reorder</h2>
        <p class="s-reorder__sub">Based on how fast each item is selling, not just what's low.</p>
      </div>
      <button
        v-if="forecast.length > 0"
        type="button"
        class="s-reorder__copy"
        @click="copyList"
      >
        <component :is="copied ? Check : Copy" :size="15" :stroke-width="2" aria-hidden="true" />
        {{ copied ? 'Copied' : 'Copy restock list' }}
      </button>
    </header>

    <div v-if="loading && forecast.length === 0" class="s-reorder__loading">
      <div v-for="i in 3" :key="i" class="s-reorder__row s-reorder__row--skeleton">
        <SSkeleton width="40%" height="14px" />
        <SSkeleton width="64px" height="14px" />
      </div>
    </div>

    <ul v-else class="s-reorder__list">
      <li v-for="row in forecast" :key="row.itemId" class="s-reorder__row">
        <div class="s-reorder__main">
          <span class="s-reorder__name">{{ row.productName }}</span>
          <span class="s-reorder__meta">
            {{ row.quantity }} left · selling ~{{ formatRate(row.perDay) }}/day
          </span>
        </div>
        <div class="s-reorder__right">
          <span class="s-reorder__days" :class="urgencyClass(row.daysLeft)">
            <Clock :size="13" :stroke-width="2.25" aria-hidden="true" />
            {{ daysLabel(row.daysLeft) }}
          </span>
          <span class="s-reorder__suggest">order {{ row.suggestedQty }}</span>
        </div>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Check, Clock, Copy, Sparkles } from '~/icons'
import { useSmartReorder } from '~/composables/useSmartReorder'
import { reorderListText } from '~/utils/smart-reorder'

const { forecast, loading, load } = useSmartReorder()

const copied = ref(false)

onMounted(() => {
  void load()
})

function formatRate(perDay: number): string {
  if (perDay >= 10) return String(Math.round(perDay))
  return perDay.toFixed(1).replace(/\.0$/, '')
}

function daysLabel(daysLeft: number | null): string {
  if (daysLeft === null) return '—'
  if (daysLeft <= 0) return 'Out today'
  if (daysLeft === 1) return '~1 day left'
  return `~${daysLeft} days left`
}

function urgencyClass(daysLeft: number | null): string {
  if (daysLeft === null) return ''
  if (daysLeft <= 3) return 's-reorder__days--urgent'
  if (daysLeft <= 7) return 's-reorder__days--soon'
  return ''
}

async function copyList() {
  const text = reorderListText(forecast.value)
  if (!text) return
  try {
    await navigator.clipboard.writeText(text)
    copied.value = true
    setTimeout(() => (copied.value = false), 1800)
  } catch {
    /* clipboard unavailable — no-op */
  }
}
</script>
