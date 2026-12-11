<template>
  <section class="s-c s-day" aria-labelledby="overview-day-title">
    <div class="s-day__head">
      <span id="overview-day-title" class="s-day__label">
        <span class="s-day__pulse" aria-hidden="true" />
        Today
        <span class="s-day__date">{{ dateLabel }}</span>
      </span>
      <NuxtLink :to="todayHref" class="s-link s-day__more">Today's sales</NuxtLink>
    </div>

    <div class="s-day__top">
      <div class="s-day__figure">
        <span class="s-day__value" data-figure>
          <template v-if="showMoney">{{
            formatCurrency(today.sold, { wholeNoDecimals: true })
          }}</template>
          <template v-else>{{ today.count }} sale{{ today.count === 1 ? '' : 's' }}</template>
        </span>
        <span v-if="comparison" class="s-day__delta" :class="`s-day__delta--${comparison.tone}`">
          <span aria-hidden="true">{{ comparison.arrow }}</span>
          {{ comparison.text }}
        </span>
        <span v-else class="s-day__sub">{{ emptyLine }}</span>
      </div>

      <div class="s-day__week" role="img" :aria-label="weekLabel">
        <span
          v-for="day in week"
          :key="day.key"
          class="s-day__col"
          :class="{ 's-day__col--today': day.isToday }"
        >
          <span class="s-day__track">
            <span class="s-day__bar" :style="{ height: `${day.height}%` }" />
          </span>
          <span class="s-day__weekday">{{ day.label }}</span>
        </span>
      </div>
    </div>

    <template v-if="showMoney && today.sold > 0">
      <div class="s-day__split" role="img" :aria-label="splitLabel">
        <span
          v-if="today.collected > 0"
          class="s-day__seg s-day__seg--paid"
          :style="{ flexGrow: today.collected }"
        />
        <span
          v-if="today.owed > 0"
          class="s-day__seg s-day__seg--owed"
          :style="{ flexGrow: today.owed }"
        />
      </div>
      <ul class="s-day__legend">
        <li>
          <span class="s-day__dot s-day__dot--paid" aria-hidden="true" />
          Collected <strong data-figure>{{ formatCurrency(today.collected) }}</strong>
        </li>
        <li v-if="today.owed > 0">
          <span class="s-day__dot s-day__dot--owed" aria-hidden="true" />
          Still owed <strong data-figure>{{ formatCurrency(today.owed) }}</strong>
        </li>
      </ul>
    </template>

    <dl class="s-day__minis">
      <div class="s-day__mini">
        <dt>Sales</dt>
        <dd data-figure>{{ today.count }}</dd>
      </div>
      <div v-if="showMoney" class="s-day__mini">
        <dt>Avg. sale</dt>
        <dd data-figure>
          {{ today.count > 0 ? formatCurrency(today.sold / today.count) : EMPTY_CELL }}
        </dd>
      </div>
      <div v-else class="s-day__mini">
        <dt>Items sold</dt>
        <dd data-figure>{{ itemsSold }}</dd>
      </div>
      <div class="s-day__mini">
        <dt>Best seller</dt>
        <dd :title="bestSeller ?? undefined">{{ bestSeller ?? EMPTY_CELL }}</dd>
      </div>
      <div class="s-day__mini">
        <dt>Refunds</dt>
        <dd data-figure :class="{ 's-day__mini--bad': today.refunds.count > 0 }">
          {{ today.refunds.count }}
        </dd>
      </div>
    </dl>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { EMPTY_CELL } from '~/utils/ui-empty'
import { summarizeDaySales, type DaySalesSummary } from '~/utils/day-sales-summary'
import type { Receipt } from '~/stores/receipts'

const props = defineProps<{
  receipts: Receipt[]
  viewerUid: string
  /** Owner, or staff with the Financial figures grant: whole-store money. Others see their own sales. */
  canViewStoreTotals: boolean
  formatCurrency: (value: number, options?: { wholeNoDecimals?: boolean }) => string
  todayHref: string
}>()

const DAYS = 7

function summarize(day: Date, now: Date): DaySalesSummary {
  return summarizeDaySales(props.receipts, {
    day,
    now,
    viewerUid: props.viewerUid,
    mode: 'everyone',
    canViewStoreTotals: props.canViewStoreTotals,
  })
}

/** The same summary the Sales page's Today tab shows, for today and the six days before it. */
const days = computed(() => {
  const now = new Date()
  return Array.from({ length: DAYS }, (_, i) => {
    const day = new Date(now)
    day.setDate(now.getDate() - (DAYS - 1 - i))
    return { day, summary: summarize(day, now) }
  })
})

const today = computed(() => days.value[DAYS - 1]!.summary)
const showMoney = computed(() => props.canViewStoreTotals)

const dateLabel = computed(() =>
  new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' })
)

const comparison = computed(() => {
  if (!showMoney.value) return null
  const { changePct, previousSold, sameTimeCutoff } = today.value.comparison
  if (changePct === null || previousSold <= 0) return null
  const rounded = Math.round(changePct)
  const when = sameTimeCutoff ? 'yesterday by this time' : 'yesterday'
  if (rounded === 0) return { tone: 'flat', arrow: '→', text: `Same as ${when}` }
  return {
    tone: rounded > 0 ? 'up' : 'down',
    arrow: rounded > 0 ? '↑' : '↓',
    text: `${Math.abs(rounded)}% on ${when}`,
  }
})

const emptyLine = computed(() =>
  today.value.count === 0 ? 'No sales yet today' : 'Nothing to compare with yesterday'
)

const week = computed(() => {
  const values = days.value.map((d) => (showMoney.value ? d.summary.sold : d.summary.count))
  const max = Math.max(...values, 0)
  return days.value.map((d, i) => ({
    key: d.day.toDateString(),
    label: d.day.toLocaleDateString(undefined, { weekday: 'short' }),
    isToday: i === DAYS - 1,
    height: max > 0 ? Math.max(6, Math.round((values[i]! / max) * 100)) : 6,
    value: values[i]!,
  }))
})

const weekLabel = computed(
  () =>
    'Last 7 days: ' +
    week.value
      .map(
        (d) => `${d.label} ${showMoney.value ? props.formatCurrency(d.value) : `${d.value} sales`}`
      )
      .join(', ')
)

const splitLabel = computed(
  () =>
    `Collected ${props.formatCurrency(today.value.collected)}, still owed ${props.formatCurrency(
      today.value.owed
    )}`
)

const bestSeller = computed(() => today.value.products[0]?.name ?? null)
const itemsSold = computed(() => today.value.products.reduce((n, p) => n + p.quantity, 0))
</script>
