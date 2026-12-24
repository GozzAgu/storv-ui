<template>
  <div class="ds-root s-c s-page s-cashup-page">
    <SPageHeader title="Cash-up">
      <template #eyebrow>
        <p class="s-page-header__eyebrow">End of shift</p>
      </template>
      <template #description>
        Count the drawer at the end of a shift and compare it with the cash your sales took.
        Any over or short is flagged so it's caught now, not days later.
      </template>
    </SPageHeader>

    <div v-if="loading" class="s-cashup__grid" aria-hidden="true">
      <SCard><SSkeleton width="60%" height="18px" /></SCard>
      <SCard><SSkeleton width="40%" height="18px" /></SCard>
    </div>

    <div v-else class="s-cashup__grid">
      <!-- Count the drawer -->
      <SCard title="Count the drawer" description="Count the cash in the drawer and enter the total you got.">
        <SInput
          v-model="countedAmount"
          type="number"
          inputmode="decimal"
          autocomplete="off"
          name="cash-counted"
          label="Cash counted"
          placeholder="0"
          class="s-cashup__amount"
        >
          <template #prefix>₦</template>
        </SInput>

        <div class="s-cashup__counted">
          <span>Counted</span>
          <strong>{{ formatCurrency(counted) }}</strong>
        </div>
      </SCard>

      <!-- Expected + variance -->
      <div class="s-cashup__right">
        <SCard>
          <p class="s-cashup__label">Expected in drawer</p>
          <p class="s-cashup__expected">{{ formatCurrency(expected.expected) }}</p>
          <p class="s-cashup__hint">
            Cash taken on {{ expected.cashSalesCount }}
            {{ expected.cashSalesCount === 1 ? 'sale' : 'sales' }} today
          </p>

          <ul v-if="expected.byMethod.length > 1" class="s-cashup__methods">
            <li v-for="m in expected.byMethod" :key="m.method" class="s-cashup__method">
              <span>{{ m.method }}</span>
              <span>{{ formatCurrency(m.amount) }}</span>
            </li>
          </ul>
        </SCard>

        <SCard :class="['s-cashup__variance', `s-cashup__variance--${variance.state}`]">
          <p class="s-cashup__label">{{ varianceTitle }}</p>
          <p class="s-cashup__diff">
            {{ variance.state === 'balanced' ? formatCurrency(0) : formatCurrency(Math.abs(variance.difference)) }}
          </p>
          <p class="s-cashup__hint">
            {{ formatCurrency(variance.counted) }} counted vs {{ formatCurrency(variance.expected) }} expected
          </p>
        </SCard>

        <div class="s-cashup__foot">
          <p class="s-cashup__by">Counted by {{ staffName }} · {{ todayLabel }}</p>
          <SButton :disabled="counted === 0 && expected.expected === 0" @click="copyReport">
            <template #leading>
              <component :is="copied ? Check : Copy" :size="16" :stroke-width="2" aria-hidden="true" />
            </template>
            {{ copied ? 'Copied' : 'Copy shift report' }}
          </SButton>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Check, Copy } from '~/icons'
import { useReceiptsStore } from '~/stores/receipts'
import { useUserStore } from '~/stores/user'
import { useStoresStore } from '~/stores/stores'
import { usePreferences } from '~/composables/usePreferences'
import { cashUpSummaryText, cashUpVariance, computeCashExpected } from '~/utils/cash-up'

definePageMeta({ layout: 'dashboard' })

const receiptsStore = useReceiptsStore()
const userStore = useUserStore()
const storesStore = useStoresStore()
const { formatCurrency } = usePreferences()

const countedAmount = ref<number | string | null>(null)
const loading = ref(true)
const copied = ref(false)

const now = new Date()

onMounted(async () => {
  try {
    if (receiptsStore.receipts.length === 0) await receiptsStore.fetchReceipts()
  } finally {
    loading.value = false
  }
})

const counted = computed(() => Number(countedAmount.value) || 0)
const expected = computed(() => computeCashExpected(receiptsStore.receipts, { day: now }))
const variance = computed(() => cashUpVariance(counted.value, expected.value.expected))

const varianceTitle = computed(() =>
  variance.value.state === 'balanced'
    ? 'Balanced'
    : variance.value.state === 'over'
    ? 'Over'
    : 'Short'
)

const staffName = computed(() => {
  const u = userStore.userData as Record<string, unknown> | null | undefined
  const full = (u?.fullName as string) || [u?.firstName, u?.lastName].filter(Boolean).join(' ').trim()
  return (full || (u?.name as string) || 'Staff').toString()
})

const storeName = computed(() => storesStore.currentStore?.name || storesStore.currentStore?.storeName || '')

const todayLabel = computed(() =>
  now.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })
)

async function copyReport() {
  const text = cashUpSummaryText({
    storeName: storeName.value,
    staffName: staffName.value,
    day: now,
    expected: expected.value,
    variance: variance.value,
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
