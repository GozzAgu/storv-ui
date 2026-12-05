<template>
  <section
    ref="sectionEl"
    class="mv-section mvpf"
    :class="{ 'is-in': shown, 'is-still': still }"
    aria-label="What your shop gets"
    @pointerenter="hovering = true"
    @pointerleave="hovering = false"
  >
    <div class="mk-container">
      <!-- A dark instrument console docked on the foot of the hero: four readouts, one per job -->
      <ul class="mvpf__panel">
        <li v-for="(tile, n) in tiles" :key="tile.id" class="mvpf__cell">
          <div class="mvpf__meta" aria-hidden="true">
            <span>{{ `0${n + 1}` }}</span>
            <span>{{ tile.id === 'serial' ? sale.codeKind : tile.code }}</span>
          </div>

          <!-- A readout of the real thing, so there is next to nothing to read -->
          <!-- Keyed by the sample sale, so each new business replays the readout's entrance -->
          <div :key="`${tile.id}-${saleIndex}`" class="mvpf__vis" aria-hidden="true">
            <template v-if="tile.id === 'serial'">
              <span class="mvpf__barcode"><span class="mvpf__beam" /></span>
              <span class="mvpf__readout">
                <span>{{ sale.code }}</span>
                <span class="mvpf__ok"><Check :size="12" :stroke-width="3" /> Saved once</span>
              </span>
            </template>

            <template v-else-if="tile.id === 'trade'">
              <dl class="mvpf__ledger">
                <div>
                  <dt>{{ sale.item }}</dt>
                  <dd>{{ naira(sale.price) }}</dd>
                </div>
                <div>
                  <dt>{{ sale.tradeIn }} in</dt>
                  <dd>−{{ naira(sale.credit) }}</dd>
                </div>
                <div class="mvpf__ledger-total">
                  <dt>To pay</dt>
                  <dd>{{ naira(toPay) }}</dd>
                </div>
              </dl>
            </template>

            <template v-else-if="tile.id === 'part'">
              <span class="mvpf__figure"
                ><b>{{ paidPercent }}%</b> paid</span
              >
              <span class="mvpf__meter">
                <i
                  v-for="s in SEGMENTS"
                  :key="s"
                  :class="{ 'is-on': s <= paidSegments }"
                  :style="{ '--i': s }"
                />
              </span>
              <span class="mvpf__readout">
                <span>{{ short(sale.paid) }} of {{ short(toPay) }}</span>
                <span class="mvpf__owed">{{ short(toPay - sale.paid) }} owed</span>
              </span>
            </template>

            <template v-else>
              <span class="mvpf__bubble">
                <b>Receipt #{{ receiptNo }}</b>
                <span>{{ sale.short }} · {{ naira(toPay) }}</span>
                <span>{{ sale.terms }}</span>
                <span class="mvpf__file">
                  <FileDown :size="14" :stroke-width="2" aria-hidden="true" />
                  receipt-{{ receiptNo }}.pdf
                </span>
              </span>
            </template>
          </div>

          <h2 class="mvpf__label">{{ tile.label }}</h2>
          <p class="mvpf__line">{{ tile.line }}</p>
        </li>
      </ul>

      <!-- Gadget dealers first, but every kind of shop fits: these are the shop types the app's
           categories are built for (utils/category-kinds.ts) -->
      <div class="mvpf__any">
        <p class="mvpf__any-title">Storvv works for <strong>any shop with stock</strong>.</p>
        <ul class="mvpf__kinds" aria-label="Shops Storvv is set up for">
          <li v-for="k in shopKinds" :key="k.label" class="mvpf__kind">
            <component :is="k.icon" :size="16" :stroke-width="2" aria-hidden="true" />
            {{ k.label }}
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  BookOpen,
  Car,
  Check,
  FileDown,
  Pill,
  Shirt,
  ShoppingBasket,
  Smartphone,
  Sofa,
  Wrench,
} from '~/icons'
import { useMarketingMotion } from '~/composables/useMarketingMotion'

// Category groups from utils/category-kinds.ts, gadgets first
const shopKinds = [
  { label: 'Phones & tech', icon: Smartphone },
  { label: 'Fashion & beauty', icon: Shirt },
  { label: 'Food & drink', icon: ShoppingBasket },
  { label: 'Health & pharmacy', icon: Pill },
  { label: 'Building & hardware', icon: Wrench },
  { label: 'Auto & transport', icon: Car },
  { label: 'Home & appliances', icon: Sofa },
  { label: 'Office, books & school', icon: BookOpen },
]

// Four things every shop with stock needs; every one is in the app today
const tiles = [
  {
    id: 'serial',
    code: 'SERIAL',
    label: 'Serial tracking',
    line: 'IMEI, chassis or serial, saved once',
  },
  { id: 'trade', code: 'TRADE-IN', label: 'Trade-ins', line: 'The old item off the price' },
  { id: 'part', code: 'BALANCE', label: 'Part payments', line: 'Balances tracked' },
  { id: 'receipt', code: 'RECEIPT', label: 'PDF receipts', line: 'With your terms on them' },
]

/*
 * Made-up sample sales from different shops, gadgets first. All four tiles show the same sale,
 * so the sums agree: price − trade-in credit = to pay, and paid + owed = to pay.
 */
const SALES = [
  {
    codeKind: 'IMEI',
    code: '35 291108 482914 7',
    item: 'iPhone 14 Pro',
    short: 'iPhone 14 Pro',
    price: 1_150_000,
    tradeIn: 'iPhone 11',
    credit: 180_000,
    paid: 690_000,
    terms: 'Warranty: 6 months',
  },
  {
    codeKind: 'CHASSIS NO.',
    code: '4T1BF1FK8JU512947',
    item: 'Toyota Camry 2018',
    short: 'Toyota Camry',
    price: 14_500_000,
    tradeIn: 'Corolla 2012',
    credit: 4_500_000,
    paid: 6_000_000,
    terms: 'Papers handed over',
  },
  {
    codeKind: 'SERIAL',
    code: 'S/N 5CG2147QXR',
    item: 'HP EliteBook 840',
    short: 'HP EliteBook 840',
    price: 610_000,
    tradeIn: 'Dell Latitude',
    credit: 160_000,
    paid: 250_000,
    terms: 'Warranty: 3 months',
  },
  {
    codeKind: 'SERIAL',
    code: 'S/N RT45K6000S8',
    item: 'Samsung fridge 450L',
    short: 'Samsung fridge',
    price: 780_000,
    tradeIn: 'Old fridge',
    credit: 120_000,
    paid: 450_000,
    terms: 'Warranty: 1 year',
  },
  {
    codeKind: 'SERIAL',
    code: 'S/N SPG3800E2-0417',
    item: 'Generator 3.5kVA',
    short: 'Generator 3.5kVA',
    price: 520_000,
    tradeIn: 'Old generator',
    credit: 90_000,
    paid: 300_000,
    terms: 'Warranty: 6 months',
  },
]

const saleIndex = ref(0)
const sale = computed(() => SALES[saleIndex.value]!)
const toPay = computed(() => sale.value.price - sale.value.credit)
const paidPercent = computed(() => Math.round((sale.value.paid / toPay.value) * 100))
const receiptNo = computed(() => 1042 + saleIndex.value)

// The balance meter: 24 segments, lit in proportion to what has been paid
const SEGMENTS = 24
const paidSegments = computed(() => Math.round((sale.value.paid / toPay.value) * SEGMENTS))

const naira = (n: number) => `₦${n.toLocaleString('en-NG')}`
/** Whole millions read shorter (₦6m), so the balance line fits a narrow tile */
const short = (n: number) =>
  n >= 1_000_000 && n % 1_000_000 === 0 ? `₦${n / 1_000_000}m` : naira(n)

/* The console powers up once, when it first comes into view */
const { still } = useMarketingMotion()
const sectionEl = ref<HTMLElement | null>(null)
const shown = ref(false)
let observer: IntersectionObserver | null = null

onMounted(() => {
  if (!sectionEl.value || !('IntersectionObserver' in window)) {
    shown.value = true
    return
  }
  observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      shown.value = true
      observer?.disconnect()
    },
    { threshold: 0.35 }
  )
  observer.observe(sectionEl.value)
})

/*
 * A new shop's sale every few seconds, once the console is in view. It holds while the pointer
 * is over it, and never runs for reduced motion or after the site-wide pause.
 */
const hovering = ref(false)
let timer: ReturnType<typeof setInterval> | undefined
const cycling = computed(() => shown.value && !still.value && !hovering.value)
watch(cycling, (on) => {
  clearInterval(timer)
  if (on) timer = setInterval(() => (saleIndex.value = (saleIndex.value + 1) % SALES.length), 5000)
})

onBeforeUnmount(() => {
  observer?.disconnect()
  clearInterval(timer)
})
</script>

<style>
/* The console floats up over the foot of the hero, so it reads as part of it */
.mv .mv-section.mvpf {
  position: relative;
  z-index: 2;
  margin-top: calc(-1 * clamp(36px, 5vw, 72px));
  padding-top: 0;
  padding-bottom: clamp(24px, 3vw, 40px);
}

/* Same colours in light and dark: it is a piece of hardware, not a page surface */
.mv .mvpf {
  --pf-bg: #0a0e1a;
  --pf-cell: #0d1220;
  --pf-line: rgb(255 255 255 / 0.08);
  --pf-ink: #f2f4fa;
  --pf-ink-2: rgb(226 232 245 / 0.62);
  --pf-ink-3: rgb(226 232 245 / 0.4);
  --pf-accent: #8ea2ff;
  --pf-green: #4ade80;
}

/* Any shop: a quiet line and a row of shop types under the console */
.mv .mvpf__any {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
  margin-top: clamp(28px, 4vw, 40px);
  text-align: center;
}

.mv .mvpf__any-title {
  margin: 0;
  color: var(--mv-ink-2);
  font: 400 1rem / 1.5 var(--s-font-sans);
}

.mv .mvpf__any-title strong {
  color: var(--mv-ink);
  font-weight: 600;
}

.mv .mvpf__kinds {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.mv .mvpf__kind {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 7px 12px;
  border-radius: 999px;
  background: var(--mv-surface);
  box-shadow: 0 0 0 1px var(--mv-line);
  color: var(--mv-ink);
  font: 500 0.875rem / 1 var(--s-font-sans);
  white-space: nowrap;
}

.mv .mvpf__kind svg {
  flex: none;
  color: var(--mv-accent);
}

/* Four cells split by hairlines, inside a thin bright frame */
.mv .mvpf__panel {
  position: relative;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 1px;
  margin: 0;
  padding: 0;
  overflow: hidden;
  border-radius: var(--mv-radius-xl);
  background: var(--pf-line);
  box-shadow: 0 0 0 1px rgb(255 255 255 / 0.1), 0 0 0 1px var(--pf-bg),
    0 40px 80px -40px rgb(6 10 24 / 0.6), 0 18px 36px -24px rgb(6 10 24 / 0.45);
  color: var(--pf-ink);
  list-style: none;
}

/* A single scan line sweeps the console as it powers up */
.mv .mvpf__panel::after {
  position: absolute;
  z-index: 1;
  top: 0;
  bottom: 0;
  left: 0;
  width: 1px;
  background: var(--pf-accent);
  box-shadow: 0 0 24px 6px rgb(142 162 255 / 0.25);
  opacity: 0;
  pointer-events: none;
  content: '';
}

.mv .mvpf__cell {
  position: relative;
  display: flex;
  flex-direction: column;
  padding: 20px 24px 24px;
  background: var(--pf-cell);
}

/* Crop marks in each cell's corners, like a spec sheet */
.mv .mvpf__cell::before {
  position: absolute;
  inset: 10px;
  background: linear-gradient(var(--pf-ink-3), var(--pf-ink-3)) top left / 8px 1px,
    linear-gradient(var(--pf-ink-3), var(--pf-ink-3)) top left / 1px 8px,
    linear-gradient(var(--pf-ink-3), var(--pf-ink-3)) top right / 8px 1px,
    linear-gradient(var(--pf-ink-3), var(--pf-ink-3)) top right / 1px 8px,
    linear-gradient(var(--pf-ink-3), var(--pf-ink-3)) bottom left / 8px 1px,
    linear-gradient(var(--pf-ink-3), var(--pf-ink-3)) bottom left / 1px 8px,
    linear-gradient(var(--pf-ink-3), var(--pf-ink-3)) bottom right / 8px 1px,
    linear-gradient(var(--pf-ink-3), var(--pf-ink-3)) bottom right / 1px 8px;
  background-repeat: no-repeat;
  opacity: 0.6;
  pointer-events: none;
  content: '';
}

.mv .mvpf__meta {
  display: flex;
  justify-content: space-between;
  color: var(--pf-ink-3);
  font: 500 0.6875rem / 1 var(--mv-font-mono);
  letter-spacing: 0.1em;
  font-variant-numeric: tabular-nums;
}

.mv .mvpf__meta span:first-child {
  color: var(--pf-accent);
}

/* The readout: a fixed-height screen so the four labels line up */
.mv .mvpf__vis {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 12px;
  height: 132px;
  margin: 16px 0 20px;
  padding: 16px;
  border-radius: 12px;
  background: rgb(255 255 255 / 0.025);
  box-shadow: inset 0 0 0 1px var(--pf-line);
}

.mv .mvpf__label {
  margin: 0;
  color: var(--pf-ink);
  font: 700 1.1875rem / 1.15 var(--mv-font-display);
  letter-spacing: -0.02em;
}

.mv .mvpf__line {
  margin: 6px 0 0;
  color: var(--pf-ink-2);
  font: 400 0.875rem / 1.4 var(--s-font-sans);
}

.mv .mvpf__readout {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 10px;
  color: var(--pf-ink-2);
  font: 500 0.75rem / 1 var(--mv-font-mono);
  font-variant-numeric: tabular-nums;
}

/* IMEI: a barcode a beam runs over, then the number and a saved mark */
.mv .mvpf__barcode {
  position: relative;
  height: 40px;
  overflow: hidden;
  background: repeating-linear-gradient(
    90deg,
    var(--pf-ink) 0 2px,
    transparent 2px 4px,
    var(--pf-ink) 4px 5px,
    transparent 5px 8px,
    var(--pf-ink) 8px 11px,
    transparent 11px 13px,
    var(--pf-ink) 13px 14px,
    transparent 14px 17px
  );
  opacity: 0.88;
}

.mv .mvpf__beam {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 2px;
  background: #ff5a5a;
  box-shadow: 0 0 10px 2px rgb(255 90 90 / 0.65);
  opacity: 0;
}

.mv .mvpf__ok {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--pf-green);
  font-family: var(--s-font-sans);
  font-weight: 700;
}

/* Trade-in: a three-line price ledger */
.mv .mvpf__ledger {
  display: grid;
  gap: 7px;
  margin: 0;
  font: 500 0.75rem / 1 var(--mv-font-mono);
  font-variant-numeric: tabular-nums;
}

.mv .mvpf__ledger div {
  display: flex;
  justify-content: space-between;
  gap: 10px;
}

.mv .mvpf__ledger dt {
  color: var(--pf-ink-2);
}

.mv .mvpf__ledger dd {
  margin: 0;
  color: var(--pf-ink);
}

.mv .mvpf__ledger div:nth-child(2) dd {
  color: var(--pf-green);
}

.mv .mvpf__ledger-total {
  padding-top: 9px;
  border-top: 1px dashed rgb(255 255 255 / 0.18);
}

.mv .mvpf__ledger-total dt {
  color: var(--pf-ink) !important;
}

.mv .mvpf__ledger-total dd {
  color: var(--pf-accent) !important;
  font: 700 1.125rem / 1 var(--mv-font-display);
  letter-spacing: -0.01em;
}

/* Part payments: the figure, a segmented meter, then what is still owed */
.mv .mvpf__figure {
  color: var(--pf-ink-2);
  font: 500 0.8125rem / 1 var(--s-font-sans);
}

.mv .mvpf__figure b {
  margin-right: 4px;
  color: var(--pf-ink);
  font: 700 1.75rem / 1 var(--mv-font-display);
  letter-spacing: -0.03em;
}

.mv .mvpf__meter {
  display: grid;
  grid-template-columns: repeat(24, minmax(0, 1fr));
  gap: 3px;
  height: 14px;
}

.mv .mvpf__meter i {
  border-radius: 1.5px;
  background: rgb(255 255 255 / 0.1);
}

.mv .mvpf__meter i.is-on {
  background: var(--pf-accent);
}

.mv .mvpf__owed {
  color: #fbbf24;
}

/* The receipt as a PDF, ready to download or print */
.mv .mvpf__vis:has(.mvpf__bubble) {
  align-items: flex-start;
}

.mv .mvpf__bubble {
  position: relative;
  display: grid;
  gap: 5px;
  min-width: 78%;
  padding: 10px 12px 10px;
  border-radius: 10px;
  background: rgb(255 255 255 / 0.08);
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.12);
  color: rgb(233 237 239 / 0.78);
  font: 400 0.75rem / 1.2 var(--s-font-sans);
}

.mv .mvpf__bubble b {
  color: #e9edef;
  font-size: 0.875rem;
  font-weight: 600;
}

.mv .mvpf__file {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-top: 3px;
  color: #93c5fd;
  font-weight: 500;
}

/* ── Power-up (the finished state is the default) ──────────────────────── */

@media (prefers-reduced-motion: no-preference) {
  .mv .mvpf:not(.is-in):not(.is-still) .mvpf__panel {
    opacity: 0;
    transform: translateY(16px);
  }

  .mv .mvpf.is-in .mvpf__panel {
    transition: opacity 0.5s ease, transform 0.5s cubic-bezier(0.2, 0.7, 0.2, 1);
  }

  .mv .mvpf.is-in:not(.is-still) .mvpf__panel::after {
    animation: mvpf-scan 1.6s cubic-bezier(0.4, 0, 0.2, 1) 0.3s both;
  }

  .mv .mvpf.is-in:not(.is-still) .mvpf__beam {
    animation: mvpf-beam 1.2s ease-in-out 0.5s both;
  }

  .mv .mvpf.is-in:not(.is-still) .mvpf__ok {
    animation: mvpf-in 0.4s cubic-bezier(0.2, 0.9, 0.3, 1.3) 1.6s both;
  }

  .mv .mvpf.is-in:not(.is-still) .mvpf__ledger > div {
    animation: mvpf-in 0.4s ease both;
  }

  .mv .mvpf.is-in:not(.is-still) .mvpf__ledger > div:nth-child(1) {
    animation-delay: 0.6s;
  }

  .mv .mvpf.is-in:not(.is-still) .mvpf__ledger > div:nth-child(2) {
    animation-delay: 0.8s;
  }

  .mv .mvpf.is-in:not(.is-still) .mvpf__ledger > div:nth-child(3) {
    animation-delay: 1.05s;
  }

  /* Segments light up one after another */
  .mv .mvpf.is-in:not(.is-still) .mvpf__meter i.is-on {
    animation: mvpf-seg 0.2s ease both;
    animation-delay: calc(0.7s + var(--i) * 0.045s);
  }

  .mv .mvpf.is-in:not(.is-still) .mvpf__bubble {
    animation: mvpf-in 0.4s cubic-bezier(0.2, 0.9, 0.3, 1.3) 1.1s both;
  }

  .mv .mvpf.is-in:not(.is-still) .mvpf__ticks {
    animation: mvpf-read 0.3s ease 1.9s both;
  }
}

@keyframes mvpf-scan {
  0% {
    opacity: 1;
    transform: translateX(0);
  }

  85% {
    opacity: 1;
  }

  100% {
    opacity: 0;
    transform: translateX(min(1240px, 100vw));
  }
}

@keyframes mvpf-in {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
}

@keyframes mvpf-seg {
  from {
    background: rgb(255 255 255 / 0.1);
  }
}

@keyframes mvpf-beam {
  0% {
    opacity: 1;
    left: 0;
  }
  85% {
    opacity: 1;
  }
  100% {
    opacity: 0;
    left: 100%;
  }
}

/* Ticks go from grey (sent) to blue (read) */
@keyframes mvpf-read {
  from {
    color: #8696a0;
  }
}

/* ── Dark page: a brighter frame so the console still stands off the page ── */

html.dark .mv .mvpf__panel {
  box-shadow: 0 0 0 1px rgb(142 162 255 / 0.22), 0 40px 80px -40px rgb(0 0 0 / 0.8);
}

/* ── Smaller screens ───────────────────────────────────────────────────── */

@media (max-width: 1023px) {
  .mv .mvpf__panel {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 479px) {
  .mv .mv-section.mvpf {
    margin-top: -24px;
  }

  .mv .mvpf__panel {
    grid-template-columns: 1fr;
    border-radius: 18px;
  }

  .mv .mvpf__cell {
    padding: 18px 18px 20px;
  }
}
</style>
