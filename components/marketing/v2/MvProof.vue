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
      <!-- One sale, from the item to the receipt, docked on the foot of the hero -->
      <ul class="mvpf__panel">
        <li v-for="(tile, n) in tiles" :key="tile.id" class="mvpf__cell" :style="{ '--n': n }">
          <p class="mvpf__tag">
            <span class="mvpf__icon" aria-hidden="true">
              <component :is="tile.icon" :size="15" :stroke-width="2" />
            </span>
            {{ tile.tag }}
          </p>

          <div :key="`${tile.id}-${saleIndex}`" class="mvpf__stage" aria-hidden="true">
            <template v-if="tile.id === 'serial'">
              <span class="mvpf__bars">
                <i v-for="(w, i) in BARS" :key="i" :style="{ width: `${w}px` }" />
                <span class="mvpf__beam" />
              </span>
              <span class="mvpf__code">{{ sale.codeKind }} {{ sale.code }}</span>
              <span class="mvpf__ok"
                ><Check :size="12" :stroke-width="3" /> Saved, no duplicates</span
              >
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
              <p class="mvpf__figure">
                <b>{{ paidPercent }}%</b>
                <span>paid</span>
              </p>
              <span class="mvpf__bar"><i :style="{ width: `${paidPercent}%` }" /></span>
              <p class="mvpf__split">
                <span>{{ short(sale.paid) }} in</span>
                <span>{{ short(toPay - sale.paid) }} left</span>
              </p>
            </template>

            <template v-else>
              <div class="mvpf__slip">
                <b>Receipt #{{ receiptNo }}</b>
                <span>{{ sale.short }}</span>
                <strong>{{ naira(toPay) }}</strong>
                <em>{{ sale.terms }}</em>
                <span class="mvpf__file">
                  <FileDown :size="13" :stroke-width="2" />
                  receipt-{{ receiptNo }}.pdf
                </span>
              </div>
            </template>
          </div>

          <p class="mvpf__label">{{ tile.label }}</p>
          <p class="mvpf__line">{{ tile.line }}</p>
        </li>
      </ul>

      <div class="mvpf__any">
        <div class="mvpf__any-head">
          <p class="mvpf__any-eyebrow">Phones · Fashion · Food · Cars · and more</p>
          <h2 id="mvpf-title" class="mvpf__any-title mv-mark-host">
            Whatever you sell, <MvMark>Storvv keeps count.</MvMark>
          </h2>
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
 * Sample sales from different shops. All four cards show the same sale, so the sums agree:
 * price − trade-in credit = to pay, and paid + left = to pay.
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
    codeKind: 'CHASSIS',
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

const BARS = [2, 3, 2, 2, 4, 2, 3, 2, 2, 4, 2, 3, 2, 2, 3, 4, 2, 2, 3, 2, 4, 2]

const saleIndex = ref(0)
const sale = computed(() => SALES[saleIndex.value]!)
const toPay = computed(() => sale.value.price - sale.value.credit)
const paidPercent = computed(() => Math.round((sale.value.paid / toPay.value) * 100))
const receiptNo = computed(() => 1042 + saleIndex.value)

const naira = (n: number) => `₦${n.toLocaleString('en-NG')}`
const short = (n: number) =>
  n >= 1_000_000 && n % 1_000_000 === 0 ? `₦${n / 1_000_000}m` : naira(n)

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
    { threshold: 0.2 }
  )
  observer.observe(sectionEl.value)
})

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
</script>

<style>
/* Tuck the cards into the dark foot of the hero, leaving the dashboard clear */
.mv .mv-section.mvpf {
  position: relative;
  z-index: 2;
  margin-top: calc(-1 * clamp(108px, 10vw, 148px));
  padding-top: 0;
  padding-bottom: clamp(16px, 2vw, 28px);
}

.mv .mvpf__panel {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 18px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.mv .mvpf__cell {
  display: flex;
  flex-direction: column;
  min-width: 0;
  padding: 16px 16px 18px;
  border-radius: 22px;
  background: var(--mv-surface);
  box-shadow: 0 0 0 1px rgb(11 18 32 / 0.06), 0 8px 16px -12px rgb(5 10 24 / 0.22);
}

.mv .mvpf__tag {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 12px;
  color: var(--mv-ink-2);
  font: 600 0.75rem / 1 var(--s-font-sans);
  letter-spacing: 0.01em;
}

.mv .mvpf__icon {
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border-radius: 8px;
  background: color-mix(in srgb, var(--mv-accent) 12%, var(--mv-surface));
  color: var(--mv-accent);
}

/* Every demo occupies the same stage, so the four titles start on one line */
.mv .mvpf__stage {
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 8px;
  height: 132px;
  padding: 12px 12px;
  border-radius: 14px;
  background: var(--mv-page);
}

.mv .mvpf__bars {
  position: relative;
  display: flex;
  align-items: stretch;
  justify-content: space-between;
  width: min(100%, 196px);
  margin-inline: auto;
  height: 44px;
  overflow: hidden;
}

.mv .mvpf__bars i {
  display: block;
  height: 100%;
  border-radius: 1px;
  background: var(--mv-ink);
}

.mv .mvpf__beam {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  width: 2px;
  background: rgb(61 99 242 / 0.85);
  box-shadow: 0 0 10px rgb(61 99 242 / 0.55);
  animation: mvpf-scan 2.6s ease-in-out infinite;
}

.mv .mvpf__code,
.mv .mvpf__split,
.mv .mvpf__file {
  color: var(--mv-ink-2);
  font: 500 0.75rem / 1.2 var(--s-font-sans);
  font-variant-numeric: tabular-nums;
}

.mv .mvpf__code {
  overflow: hidden;
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mv .mvpf__ok {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  color: var(--mv-success);
  font: 600 0.75rem / 1 var(--s-font-sans);
}

.mv .mvpf__ledger {
  display: flex;
  flex-direction: column;
  gap: 7px;
  margin: 0;
}

.mv .mvpf__ledger div {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 8px;
  align-items: baseline;
}

.mv .mvpf__ledger dt {
  overflow: hidden;
  color: var(--mv-ink-2);
  font: 500 0.8125rem / 1.2 var(--s-font-sans);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mv .mvpf__ledger dd {
  margin: 0;
  color: var(--mv-ink);
  font: 600 0.8125rem / 1.2 var(--s-font-sans);
  font-variant-numeric: tabular-nums;
}

.mv .mvpf__ledger-total {
  margin-top: 2px;
  padding-top: 8px;
  border-top: 1px solid var(--mv-line);
}

.mv .mvpf__ledger-total dt,
.mv .mvpf__ledger-total dd {
  color: var(--mv-ink);
  font-weight: 700;
}

.mv .mvpf__figure {
  display: flex;
  align-items: baseline;
  gap: 6px;
  margin: 0;
}

.mv .mvpf__figure b {
  color: var(--mv-ink);
  font: 700 1.75rem / 1 var(--mv-font-display);
  letter-spacing: -0.03em;
  font-variant-numeric: tabular-nums;
}

.mv .mvpf__figure span {
  color: var(--mv-ink-3);
  font: 600 0.8125rem / 1 var(--s-font-sans);
}

.mv .mvpf__bar {
  display: block;
  height: 8px;
  overflow: hidden;
  border-radius: 99px;
  background: var(--mv-line);
}

.mv .mvpf__bar i {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, var(--mv-accent), var(--mv-accent-soft));
}

.mv .mvpf__split {
  display: flex;
  justify-content: space-between;
  gap: 8px;
}

.mv .mvpf__slip {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 10px 12px;
  border-radius: 12px;
  background: var(--mv-surface);
  box-shadow: 0 0 0 1px var(--mv-hair);
}

.mv .mvpf__slip b,
.mv .mvpf__slip strong {
  color: var(--mv-ink);
  font: 700 0.8125rem / 1.25 var(--s-font-sans);
}

.mv .mvpf__slip strong {
  font-size: 1.05rem;
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
}

.mv .mvpf__slip span,
.mv .mvpf__slip em {
  color: var(--mv-ink-2);
  font: 500 0.75rem / 1.3 var(--s-font-sans);
  font-style: normal;
}

.mv .mvpf__file {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  margin-top: 4px;
  color: var(--mv-accent);
}

.mv .mvpf__label {
  margin: 14px 0 0;
  color: var(--mv-ink);
  font: 600 1.0625rem / 1.25 var(--mv-font-display);
  letter-spacing: -0.02em;
  text-wrap: balance;
}

.mv .mvpf__line {
  margin: 6px 0 0;
  color: var(--mv-ink-2);
  font: 400 0.875rem / 1.45 var(--s-font-sans);
}

@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .mv .mvpf__cell {
    transition: transform 0.35s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.35s ease;
  }

  .mv .mvpf__cell:hover {
    transform: translateY(-4px);
    box-shadow: 0 0 0 1px rgb(11 18 32 / 0.08), 0 12px 20px -12px rgb(5 10 24 / 0.28);
  }
}

@media (prefers-reduced-motion: no-preference) {
  .mv .mvpf:not(.is-in):not(.is-still) .mvpf__cell {
    opacity: 0;
  }

  .mv .mvpf.is-in .mvpf__cell {
    animation: mvpf-rise 0.6s cubic-bezier(0.16, 1, 0.3, 1) both;
    animation-delay: calc(var(--n) * 70ms);
  }

  .mv .mvpf__stage {
    animation: mvpf-in 0.4s ease;
  }
}

@keyframes mvpf-rise {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@keyframes mvpf-in {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@keyframes mvpf-scan {
  0% {
    left: 0;
  }
  100% {
    left: calc(100% - 2px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .mv .mvpf__beam {
    animation: none;
  }
}

.mv .mvpf__any {
  margin-top: clamp(72px, 8vw, 104px);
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

@media (max-width: 1099px) {
  .mv .mvpf__panel {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 639px) {
  .mv .mv-section.mvpf {
    margin-top: -40px;
    padding-top: 0;
  }

  .mv .mvpf__panel {
    grid-template-columns: 1fr;
  }

  .mv .mvpf__stage {
    height: auto;
    min-height: 120px;
  }
}
</style>
