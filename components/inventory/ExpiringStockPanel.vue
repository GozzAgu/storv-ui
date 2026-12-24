<template>
  <section
    v-if="loading || expiring.length > 0"
    class="s-c s-reorder s-expiry"
    aria-label="Expiring stock"
  >
    <header class="s-reorder__head">
      <span class="s-reorder__icon s-expiry__icon" aria-hidden="true">
        <CalendarClock :size="18" :stroke-width="2" />
      </span>
      <div class="s-reorder__headtext">
        <h2 class="s-reorder__title">Expiring stock</h2>
        <p class="s-reorder__sub">Sell or pull these first — soonest to expire is listed first.</p>
      </div>
      <button v-if="expiring.length > 0" type="button" class="s-reorder__copy" @click="copyList">
        <component :is="copied ? Check : Copy" :size="15" :stroke-width="2" aria-hidden="true" />
        {{ copied ? 'Copied' : 'Copy list' }}
      </button>
    </header>

    <div v-if="loading && expiring.length === 0" class="s-reorder__loading">
      <div v-for="i in 2" :key="i" class="s-reorder__row s-reorder__row--skeleton">
        <SSkeleton width="40%" height="14px" />
        <SSkeleton width="90px" height="14px" />
      </div>
    </div>

    <ul v-else class="s-reorder__list">
      <li v-for="row in expiring" :key="row.itemId" class="s-reorder__row">
        <div class="s-reorder__main">
          <span class="s-reorder__name">{{ row.productName }}</span>
          <span class="s-reorder__meta">{{ row.category }} · {{ row.quantity }} in stock</span>
        </div>
        <div class="s-reorder__right">
          <span class="s-reorder__days" :class="stateClass(row.state)">
            <component :is="row.state === 'expired' ? TriangleAlert : Clock" :size="13" :stroke-width="2.25" aria-hidden="true" />
            {{ expiryLabel(row.daysLeft) }}
          </span>
          <span class="s-expiry__date">{{ formatDate(row.expiryDate) }}</span>
        </div>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { TriangleAlert, CalendarClock, Check, Clock, Copy } from '~/icons'
import { useExpiringStock } from '~/composables/useExpiringStock'
import { expiringListText, expiryLabel, type ExpiryState } from '~/utils/expiry'

const { expiring, loading, load } = useExpiringStock()

const copied = ref(false)

onMounted(() => {
  void load()
})

function stateClass(state: ExpiryState): string {
  if (state === 'expired') return 's-reorder__days--urgent'
  return 's-reorder__days--soon'
}

function formatDate(d: Date): string {
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

async function copyList() {
  const text = expiringListText(expiring.value)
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
