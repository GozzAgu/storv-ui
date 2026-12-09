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
      <!-- Four friendly cards docked on the foot of the hero: one sale, from the item to the receipt -->
      <ul class="mvpf__panel">
        <li v-for="(tile, n) in tiles" :key="tile.id" class="mvpf__cell">
          <div class="mvpf__meta" aria-hidden="true">
            <span class="mvpf__step">{{ n + 1 }}</span>
            <span class="mvpf__tag">
              <component :is="tile.icon" :size="14" :stroke-width="2" />
              {{ tile.tag }}
            </span>
          </div>

          <!-- A readout of the real thing, so there is next to nothing to read -->
          <!-- Keyed by the sample sale, so each new business replays the readout's entrance -->
          <div :key="`${tile.id}-${saleIndex}`" class="mvpf__vis" aria-hidden="true">
            <template v-if="tile.id === 'serial'">
              <span class="mvpf__barcode"><span class="mvpf__beam" /></span>
              <span class="mvpf__readout">
                <span>{{ sale.code }}</span>
                <span class="mvpf__ok"
                  ><Check :size="12" :stroke-width="3" /> Saved, no duplicates</span
                >
              </span>
            </template>

            <template v-else-if="tile.id === 'trade'">
              <dl class="mvpf__ledger">
                <div>
                  <dt>{{ sale.item }}</dt>
                  <dd>{{ naira(sale.price) }}</dd>
                </div>
                <div>
                  <dt>Their {{ sale.tradeIn }}</dt>
                  <dd>−{{ naira(sale.credit) }}</dd>
                </div>
                <div class="mvpf__ledger-total">
                  <dt>Customer pays</dt>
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
                <span class="mvpf__owed">{{ short(toPay - sale.paid) }} left to pay</span>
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

      <!-- Every kind of business: one card per group the app's categories are built for
           (utils/category-kinds.ts), with real kinds from that group as examples -->
      <div class="mvpf__any">
        <div class="mvpf__any-head">
          <p class="mvpf__any-eyebrow">Phones · Fashion · Food · Cars · and more</p>
          <h3 class="mvpf__any-title mv-mark-host">
            Whatever you sell, <MvMark>Storvv keeps count.</MvMark>
          </h3>
        </div>
        <ul class="mvpf__kinds" aria-label="Kinds of shops Storvv is set up for">
          <li v-for="k in shopKinds" :key="k.label" class="mvpf__kind" :style="{ '--k': k.color }">
            <span class="mvpf__kind-icon" aria-hidden="true">
              <component :is="k.icon" :size="34" :stroke-width="1.6" />
            </span>
            <b>{{ k.label }}</b>
          </li>
          <li class="mvpf__kind mvpf__kind--cta">
            <NuxtLink :to="signupUrl" class="mvpf__kind-link">
              <b>Yours?</b>
              <span
                >Start free <ArrowRight :size="16" :stroke-width="2.2" aria-hidden="true"
              /></span>
            </NuxtLink>
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import MvMark from '~/components/marketing/v2/MvMark.vue'
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  ArrowRight,
  Baby,
  BookOpen,
  Car,
  Check,
  FileDown,
  Pill,
  Receipt,
  Repeat,
  ScanBarcode,
  Wallet,
  Shirt,
  ShoppingBasket,
  Smartphone,
  Sofa,
  Sprout,
  Store,
  Wrench,
} from '~/icons'
import { useMarketingMotion } from '~/composables/useMarketingMotion'

const signupUrl = useMarketingSignupUrl()

// The category groups from utils/category-kinds.ts, each with kinds that sit in it
const shopKinds = [
  { label: 'Phones & gadgets', icon: Smartphone, color: '#3d63f2' },
  { label: 'Fashion', icon: Shirt, color: '#e11d48' },
  { label: 'Food & drinks', icon: ShoppingBasket, color: '#16a34a' },
  { label: 'Pharmacy', icon: Pill, color: '#0891b2' },
  { label: 'Hardware', icon: Wrench, color: '#ea580c' },
  { label: 'Cars & auto', icon: Car, color: '#475569' },
  { label: 'Home', icon: Sofa, color: '#a16207' },
  { label: 'Books & school', icon: BookOpen, color: '#7c3aed' },
  { label: 'Kids & sports', icon: Baby, color: '#db2777' },
  { label: 'Farm & pets', icon: Sprout, color: '#15803d' },
  { label: 'Wholesale', icon: Store, color: '#0f172a' },
]

// Four things every shop with stock needs, said the way a shop owner would; all in the app today
const tiles = [
  {
    id: 'serial',
    tag: 'Track items',
    icon: ScanBarcode,
    label: 'Know exactly which one you sold',
    line: 'Each phone’s IMEI, or a laptop’s serial, is saved once. No mix-ups, no doubles.',
  },
  {
    id: 'trade',
    tag: 'Trade-ins',
    icon: Repeat,
    label: 'Take their old one as part payment',
    line: 'Storvv takes it off the price and shows what the customer still pays.',
  },
  {
    id: 'part',
    tag: 'Part payments',
    icon: Wallet,
    label: 'Let customers pay bit by bit',
    line: 'See who still owes you and how much, without a notebook.',
  },
  {
    id: 'receipt',
    tag: 'Receipts',
    icon: Receipt,
    label: 'Hand over a proper receipt',
    line: 'A PDF with your shop’s name and warranty terms, ready to print or download.',
  },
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

/* Light, friendly cards in the page's own colours */
.mv .mvpf {
  --pf-bg: var(--mv-page);
  --pf-cell: var(--mv-surface);
  --pf-line: var(--mv-line);
  --pf-ink: var(--mv-ink);
  --pf-ink-2: var(--mv-ink-2);
  --pf-ink-3: var(--mv-ink-3);
  --pf-accent: var(--mv-accent);
  --pf-green: var(--mv-success);
}

/* Any shop: a heading, then one card per kind of business */
.mv .mvpf__any {
  margin-top: clamp(56px, 7vw, 96px);
}

.mv .mvpf__any-head {
  max-width: 680px;
  margin: 0 auto clamp(28px, 4vw, 40px);
  text-align: center;
}

.mv .mvpf__any-eyebrow {
  margin: 0 0 12px;
  color: var(--mv-accent);
  font: 600 0.8125rem / 1 var(--s-font-sans);
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.mv .mvpf__any-title {
  margin: 0;
  color: var(--mv-ink);
  font: 700 clamp(2rem, 4.4vw, 3.25rem) / 1.05 var(--mv-font-display);
  letter-spacing: -0.03em;
  text-wrap: balance;
}

.mv .mvpf__kinds {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}

/* One tile per kind of shop: a big icon and a word or two */
.mv .mvpf__kind {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  min-height: 132px;
  padding: 18px 10px;
  border-radius: var(--mv-radius-l);
  background: var(--mv-surface);
  box-shadow: 0 0 0 1px var(--mv-hair), 0 10px 24px -18px rgb(11 18 32 / 0.25);
  text-align: center;
  transition: transform 0.35s cubic-bezier(0.3, 1.4, 0.5, 1), box-shadow 0.3s ease,
    background-color 0.3s ease;
}

.mv .mvpf__kind b {
  color: var(--mv-ink);
  font: 600 0.9375rem / 1.25 var(--s-font-sans);
}

.mv .mvpf__kind-icon {
  display: grid;
  place-items: center;
  color: var(--k);
  transition: transform 0.4s cubic-bezier(0.3, 1.6, 0.5, 1);
}

/* A little bounce and a wash of the tile's colour on hover */
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .mv .mvpf__kind:not(.mvpf__kind--cta):hover {
    transform: translateY(-4px) rotate(-1deg);
    background: color-mix(in srgb, var(--k) 7%, var(--mv-surface));
  }

  .mv .mvpf__kind:hover .mvpf__kind-icon {
    transform: scale(1.18) rotate(-8deg);
  }

  .mv .mvpf__kind--cta:hover {
    transform: translateY(-4px) rotate(1deg);
  }
}

/* The last tile: your shop, as the way in */
.mv .mvpf__kind--cta {
  padding: 0;
  background: var(--mv-accent);
  box-shadow: 0 14px 28px -16px rgb(61 99 242 / 0.6);
}

.mv .mvpf__kind-link {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  height: 100%;
  border-radius: inherit;
  color: #ffffff;
  text-decoration: none;
}

.mv .mvpf__kind--cta b {
  color: #ffffff;
  font: 700 1.5rem / 1 var(--mv-font-display);
}

.mv .mvpf__kind-link span {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font: 600 0.875rem / 1 var(--s-font-sans);
  opacity: 0.9;
}

.mv .mvpf__kind-link:focus-visible {
  outline: 2px solid var(--mv-ink);
  outline-offset: 3px;
}

@media (max-width: 1023px) {
  .mv .mvpf__kinds {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}

@media (max-width: 599px) {
  .mv .mvpf__kinds {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 8px;
  }

  .mv .mvpf__kind {
    min-height: 104px;
    gap: 8px;
    padding: 14px 6px;
  }

  .mv .mvpf__kind b {
    font-size: 0.8125rem;
  }

  .mv .mvpf__kind-icon svg {
    width: 28px;
    height: 28px;
  }
}

/* Four separate cards with room between them */
.mv .mvpf__panel {
  position: relative;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 16px;
  margin: 0;
  padding: 0;
  color: var(--pf-ink);
  list-style: none;
}

.mv .mvpf__cell {
  position: relative;
  display: flex;
  flex-direction: column;
  padding: 18px 20px 22px;
  border-radius: var(--mv-radius-l);
  background: var(--pf-cell);
  box-shadow: 0 0 0 1px var(--mv-hair), 0 1px 2px rgb(11 18 32 / 0.04),
    0 24px 48px -24px rgb(11 18 32 / 0.22);
  transition: transform 0.35s cubic-bezier(0.2, 0.7, 0.2, 1);
}

@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .mv .mvpf__cell:hover {
    transform: translateY(-4px);
  }
}

.mv .mvpf__meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

/* The step, as a round number */
.mv .mvpf__step {
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 999px;
  background: var(--mv-ink);
  color: var(--mv-page);
  font: 700 0.8125rem / 1 var(--s-font-sans);
}

.mv .mvpf__tag {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--mv-accent) 10%, transparent);
  color: var(--mv-accent);
  font: 600 0.75rem / 1 var(--s-font-sans);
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
  background: var(--mv-inset);
  box-shadow: inset 0 0 0 1px var(--pf-line);
}

.mv .mvpf__label {
  margin: 0;
  color: var(--pf-ink);
  font: 700 1.125rem / 1.2 var(--mv-font-display);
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
  border-top: 1px dashed var(--mv-line);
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
  background: var(--mv-line);
}

.mv .mvpf__meter i.is-on {
  background: var(--pf-accent);
}

.mv .mvpf__owed {
  color: var(--mv-warning);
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
  background: var(--mv-surface);
  box-shadow: 0 0 0 1px var(--mv-line), 0 6px 16px -10px rgb(11 18 32 / 0.3);
  color: var(--mv-ink-2);
  font: 400 0.75rem / 1.2 var(--s-font-sans);
}

.mv .mvpf__bubble b {
  color: var(--mv-ink);
  font-size: 0.875rem;
  font-weight: 600;
}

.mv .mvpf__file {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-top: 3px;
  color: var(--mv-accent);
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

@keyframes mvpf-in {
  from {
    opacity: 0;
    transform: translateY(4px);
  }
}

@keyframes mvpf-seg {
  from {
    background: var(--mv-line);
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
  }

  .mv .mvpf__cell {
    padding: 18px 18px 20px;
  }
}
</style>
