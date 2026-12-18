<template>
  <SCard flush class="s-pnl-trend" title="Sales and net profit" :description="description">
    <template #actions>
      <ul class="s-pnl-trend__legend" aria-hidden="true">
        <li><span class="s-pnl-trend__key s-pnl-trend__key--sales" />Sales</li>
        <li><span class="s-pnl-trend__key s-pnl-trend__key--net" />Net profit</li>
      </ul>
    </template>

    <div class="s-pnl-trend__plot">
      <ClientOnly>
        <LazyApexChart type="line" :height="height" :options="options" :series="series" />
        <template #fallback>
          <SSkeleton :height="`${height}px`" />
        </template>
      </ClientOnly>
    </div>

    <!-- The chart is drawn as a picture; the month table below carries the same numbers -->
    <p class="ds-sr-only">{{ summary }}</p>
  </SCard>
</template>

<script setup lang="ts">
import {
  computed,
  defineAsyncComponent,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from 'vue'
import SCard from '~/components/s/SCard.vue'
import SSkeleton from '~/components/s/SSkeleton.vue'
import { useThemeStore } from '~/stores/theme'
import {
  DS_CHART_PALETTE_FALLBACK,
  mixColor,
  readDsChartPalette,
  solidColor,
  type DsChartPalette,
} from '~/utils/ds-apex-chart'
import { formatAxisMoney, formatFullMoney } from '~/utils/format-money'

const LazyApexChart = defineAsyncComponent(
  () => import('~/components/charts/LazyApexChart.client.vue')
)

export interface TrendMonth {
  label: string
  /** Short axis label, e.g. "Dec". */
  short: string
  sales: number
  netProfit: number
}

const props = defineProps<{
  /** Oldest first. */
  months: TrendMonth[]
  currencySymbol: string
  description?: string
}>()

const series = computed(() => [
  { name: 'Sales', type: 'column', data: props.months.map((m) => m.sales) },
  { name: 'Net profit', type: 'line', data: props.months.map((m) => m.netProfit) },
])

const summary = computed(() =>
  props.months
    .map(
      (m) =>
        `${m.label}: sales ${formatFullMoney(
          m.sales,
          props.currencySymbol
        )}, net profit ${formatFullMoney(m.netProfit, props.currencySymbol)}`
    )
    .join('. ')
)

const compact = ref(false)
let compactQuery: MediaQueryList | null = null
function syncCompact() {
  compact.value = compactQuery?.matches ?? false
}
const height = computed(() => (compact.value ? 220 : 280))

const palette = ref<DsChartPalette>(DS_CHART_PALETTE_FALLBACK)
function readPalette() {
  palette.value = readDsChartPalette(palette.value)
}

const themeStore = useThemeStore()
const isDark = computed(() => themeStore.actualTheme === 'dark')
watch(isDark, () => nextTick(readPalette), { flush: 'post' })

onMounted(() => {
  compactQuery = window.matchMedia('(max-width: 639px)')
  syncCompact()
  compactQuery.addEventListener('change', syncCompact)
  readPalette()
})

onBeforeUnmount(() => {
  compactQuery?.removeEventListener('change', syncCompact)
})

/** Bars a soft tint of the brand blue, so the net profit line reads first. */
const salesColor = computed(() =>
  mixColor(
    solidColor(palette.value.accent, DS_CHART_PALETTE_FALLBACK.accent),
    solidColor(palette.value.surface, DS_CHART_PALETTE_FALLBACK.surface),
    isDark.value ? 0.55 : 0.35
  )
)
const netColor = computed(() => solidColor(palette.value.accent, DS_CHART_PALETTE_FALLBACK.accent))

const options = computed(() => {
  const { grid, muted, font } = palette.value
  const axisLabel = { colors: muted, fontSize: '11px', fontWeight: 400 }
  const money = (value: number) => formatFullMoney(value, props.currencySymbol)
  return {
    chart: {
      type: 'line',
      height: height.value,
      toolbar: { show: false },
      zoom: { enabled: false },
      fontFamily: font,
      background: 'transparent',
      animations: { enabled: true, easing: 'easeout', speed: 250 },
      // Soft glow on the net-profit line only, matching the Overview and Insights charts
      dropShadow: {
        enabled: true,
        enabledOnSeries: [1],
        top: 5,
        left: 0,
        blur: 7,
        opacity: 0.16,
        color: netColor.value,
      },
    },
    colors: [salesColor.value, netColor.value],
    plotOptions: {
      bar: {
        columnWidth: props.months.length > 8 ? '58%' : '42%',
        borderRadius: 6,
        borderRadiusApplication: 'end',
      },
    },
    dataLabels: { enabled: false },
    stroke: { curve: 'monotoneCubic', width: [0, 3], lineCap: 'round' },
    markers: {
      size: [0, 4],
      strokeWidth: 2,
      strokeColors: isDark.value ? '#161a24' : '#ffffff',
      hover: { sizeOffset: 2 },
    },
    xaxis: {
      categories: props.months.map((m) => m.short),
      labels: { style: axisLabel, rotate: 0, hideOverlappingLabels: true, offsetY: 2 },
      axisBorder: { show: false },
      axisTicks: { show: false },
      tooltip: { enabled: false },
      crosshairs: { show: false },
    },
    yaxis: {
      forceNiceScale: true,
      labels: {
        style: axisLabel,
        formatter: (value: number) => formatAxisMoney(value, props.currencySymbol),
      },
    },
    // A firm line at zero so months in loss clearly sit below it
    annotations: {
      yaxis: [{ y: 0, borderColor: muted, strokeDashArray: 0, opacity: 0.5 }],
    },
    grid: {
      borderColor: grid,
      strokeDashArray: 3,
      xaxis: { lines: { show: false } },
      yaxis: { lines: { show: true } },
      padding: { top: 0, right: 16, bottom: 4, left: 12 },
    },
    tooltip: {
      theme: isDark.value ? 'dark' : 'light',
      shared: true,
      intersect: false,
      x: {
        formatter: (_value: unknown, opts?: { dataPointIndex?: number }) =>
          props.months[opts?.dataPointIndex ?? -1]?.label ?? '',
      },
      y: { formatter: money },
    },
    legend: { show: false },
    states: { hover: { filter: { type: 'none' } }, active: { filter: { type: 'none' } } },
  }
})
</script>

<style scoped>
.s-pnl-trend__plot {
  padding: var(--s-space-1) var(--s-space-1) var(--s-space-1-5);
}

.s-pnl-trend__legend {
  display: flex;
  gap: var(--s-space-2);
  margin: 0;
  padding: 0;
  color: var(--s-text-muted);
  font: var(--s-text-small);
  list-style: none;
}

.s-pnl-trend__legend li {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}

.s-pnl-trend__key {
  display: inline-block;
  flex: none;
}

.s-pnl-trend__key--sales {
  width: 10px;
  height: 10px;
  border-radius: 3px;
  background: color-mix(in srgb, var(--s-accent) 40%, var(--s-surface));
}

.s-pnl-trend__key--net {
  width: 14px;
  height: 3px;
  border-radius: 999px;
  background: var(--s-accent);
}
</style>
