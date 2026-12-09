<template>
  <section
    id="try"
    ref="rootEl"
    class="mv-section mvd"
    :class="{ 'is-still': still }"
    aria-labelledby="mvd-title"
  >
    <div class="mk-container">
      <div class="mv-head">
        <div>
          <p class="mv-eyebrow">See it work</p>
          <h2 id="mvd-title" class="mv-h2">Watch one sale, <MvMark>start to receipt.</MvMark></h2>
        </div>
        <div class="mv-head__aside">
          <p class="mv-lede">
            A sample shop sells a phone with a trade-in, a pair of sneakers and a bag of rice. Scan,
            pay, receipt, and the stock moves. Tap any step to look closer.
          </p>
        </div>
      </div>

      <!-- A sample shop with made-up stock. It plays itself; nothing talks to a server or is saved. -->
      <div class="mvd__app" role="group" aria-label="Sample sale with made-up stock">
        <div class="mvd__chrome">
          <span class="mvd__dots" aria-hidden="true"><i /><i /><i /></span>
          <span class="mvd__url" aria-hidden="true">app.storvv.com/sell</span>
          <span class="mvd__sample">
            <span class="mvd__live" aria-hidden="true" />
            Sample shop
            <button
              type="button"
              class="mvd__reset"
              :disabled="pristine"
              aria-label="Reset the sample data"
              @click="reset"
            >
              <RotateCcw :size="13" :stroke-width="2" aria-hidden="true" />
              Reset
            </button>
          </span>
        </div>

        <div class="mvd__body">
          <div class="mvd__main">
            <!-- What is happening right now, in plain words -->
            <p class="mvd__caption">
              <span class="mvd__caption-step">Step {{ scene + 1 }} of {{ SCENES.length }}</span>
              <Transition name="mvd-caption" mode="out-in">
                <span :key="`${saleIndex}-${scene}`" class="mvd__caption-text">{{ caption }}</span>
              </Transition>
            </p>
            <!-- The stage: one moment of the sale at a time, drawn rather than filled in -->
            <div class="mvd__work">
              <div class="mvd__stage">
                <Transition name="mvd-scene" mode="out-in">
                  <!-- 1. Pick -->
                  <div v-if="scene === 0" :key="`pick-${saleIndex}`" class="mvd__scene mvd__pick">
                    <div
                      v-for="item in products"
                      :key="item.id"
                      class="mvd__device"
                      :class="{ 'is-picked': item.id === product.id }"
                    >
                      <span class="mvd__device-art">
                        <MvDeviceArt :kind="item.kind" :tone="item.tone" />
                      </span>
                      <span class="mvd__device-name">{{ item.short }}</span>
                      <span class="mvd__device-price">{{ naira(item.price) }}</span>
                      <span class="mvd__device-stock">{{ item.stock }} in stock</span>
                      <span v-if="item.id === product.id" class="mvd__chip mvd__chip--blue">
                        <Check :size="12" :stroke-width="3" aria-hidden="true" /> Picked
                      </span>
                    </div>
                  </div>

                  <!-- 2. Scan -->
                  <div
                    v-else-if="scene === 1"
                    :key="`scan-${saleIndex}`"
                    class="mvd__scene mvd__scan"
                  >
                    <span class="mvd__scan-art">
                      <MvDeviceArt :kind="product.kind" :tone="product.tone" />
                    </span>
                    <div class="mvd__scan-info">
                      <p class="mvd__scan-name">{{ product.name }}</p>
                      <div class="mvd__barcode" aria-hidden="true">
                        <span class="mvd__beam" />
                      </div>
                      <p class="mvd__scan-code">{{ product.code }}</p>
                      <span class="mvd__chip mvd__chip--green mvd__late">
                        <ShieldCheck :size="14" :stroke-width="2" aria-hidden="true" />
                        {{ product.check }}
                      </span>
                    </div>
                  </div>

                  <!-- 3. Trade-in and payment -->
                  <div
                    v-else-if="scene === 2"
                    :key="`deal-${saleIndex}`"
                    class="mvd__scene mvd__deal"
                  >
                    <div class="mvd__swap">
                      <figure class="mvd__swap-item">
                        <span class="mvd__swap-art">
                          <MvDeviceArt :kind="product.kind" :tone="product.tone" />
                        </span>
                        <figcaption>
                          {{ product.short }}<b>{{ naira(product.price) }}</b>
                        </figcaption>
                      </figure>
                      <template v-if="sale.trade">
                        <span class="mvd__swap-arrow" aria-hidden="true">
                          <Repeat :size="18" :stroke-width="2" />
                        </span>
                        <figure class="mvd__swap-item is-old mvd__late">
                          <span class="mvd__swap-art">
                            <MvDeviceArt kind="phone" :tone="TRADE_TONE" />
                          </span>
                          <figcaption>
                            Trade-in iPhone 11<b class="is-minus">−{{ naira(TRADE_IN) }}</b>
                          </figcaption>
                        </figure>
                      </template>
                    </div>

                    <div class="mvd__money">
                      <p class="mvd__total">
                        Total <b>{{ naira(total) }}</b>
                      </p>
                      <div
                        class="mvd__paybar"
                        role="img"
                        :aria-label="`${naira(paid)} paid of ${naira(total)}`"
                      >
                        <span :style="{ width: `${(paid / total) * 100}%` }" />
                      </div>
                      <p class="mvd__paynote">
                        <template v-if="owed > 0">
                          <b>{{ naira(paid) }}</b> paid now ·
                          <b class="is-owed">{{ naira(owed) }}</b> on the customer's balance
                        </template>
                        <template v-else>Paid in full by transfer</template>
                      </p>
                    </div>
                  </div>

                  <!-- 4. Receipt, as the PDF the shop downloads -->
                  <div v-else :key="`receipt-${saleIndex}`" class="mvd__scene mvd__receipt">
                    <div class="mvd__phone">
                      <p class="mvd__phone-head">
                        <span class="mvd__phone-avatar" aria-hidden="true">S</span>
                        Storvv Sample Shop
                      </p>
                      <div class="mvd__phone-chat">
                        <div class="mvd__bubble">
                          <span class="mvd__bubble-head">Receipt #{{ lastReceipt }}</span>
                          <span>{{ product.name }}</span>
                          <span v-if="sale.trade">Trade-in iPhone 11 −{{ naira(TRADE_IN) }}</span>
                          <span>
                            Paid <b>{{ naira(paid) }}</b>
                            <template v-if="owed > 0">&nbsp;· Balance {{ naira(owed) }}</template>
                          </span>
                          <span class="mvd__bubble-meta">
                            <span>{{ product.terms }}</span>
                            <span class="mvd__ticks">
                              <FileDown :size="14" :stroke-width="2" aria-hidden="true" />
                              receipt-{{ lastReceipt }}.pdf
                            </span>
                          </span>
                        </div>
                      </div>
                    </div>
                    <ul class="mvd__after">
                      <li class="mvd__late">
                        <FileDown :size="16" :stroke-width="2" aria-hidden="true" />
                        PDF receipt downloaded
                      </li>
                      <li class="mvd__late">
                        <PackageCheck :size="16" :stroke-width="2" aria-hidden="true" />
                        {{ product.short }}: {{ product.stock }} left
                      </li>
                      <li v-if="owed > 0" class="mvd__late">
                        <Wallet :size="16" :stroke-width="2" aria-hidden="true" />
                        Balance saved on the customer
                      </li>
                    </ul>
                  </div>
                </Transition>
              </div>
              <!-- The sale as it builds up: each step adds its lines; later steps wait greyed out -->
              <aside class="mvd__ticket" aria-label="This sale">
                <p class="mvd__ticket-head">
                  This sale
                  <span>{{ scene === SCENES.length - 1 ? 'Done' : 'In progress' }}</span>
                </p>
                <ol class="mvd__ticket-rows">
                  <li class="is-on">
                    <span class="mvd__ticket-num">1</span>
                    <span class="mvd__ticket-what">
                      <small>Item</small>
                      {{ product.name }}
                    </span>
                    <b>{{ naira(product.price) }}</b>
                  </li>
                  <li :class="{ 'is-on': scene >= 1 }">
                    <span class="mvd__ticket-num">2</span>
                    <span class="mvd__ticket-what">
                      <small>{{ product.kind === 'phone' ? 'IMEI checked' : 'Scanned' }}</small>
                      {{ scene >= 1 ? product.check : 'Waiting for the scan' }}
                    </span>
                    <Check
                      v-if="scene >= 1"
                      class="mvd__ticket-ok"
                      :size="16"
                      :stroke-width="2.5"
                    />
                  </li>
                  <li :class="{ 'is-on': scene >= 2 }">
                    <span class="mvd__ticket-num">3</span>
                    <span class="mvd__ticket-what">
                      <small>Payment</small>
                      <template v-if="scene < 2">Waiting for payment</template>
                      <template v-else>
                        <span v-if="sale.trade" class="mvd__ticket-line">
                          Their iPhone 11 <em>−{{ naira(TRADE_IN) }}</em>
                        </span>
                        <span class="mvd__ticket-line">
                          Paid now <em>{{ naira(paid) }}</em>
                        </span>
                        <span v-if="owed > 0" class="mvd__ticket-line is-owed">
                          Still owes <em>{{ naira(owed) }}</em>
                        </span>
                      </template>
                    </span>
                  </li>
                  <li :class="{ 'is-on': scene >= 3 }">
                    <span class="mvd__ticket-num">4</span>
                    <span class="mvd__ticket-what">
                      <small>Receipt</small>
                      {{ scene >= 3 ? `#${lastReceipt} ready as a PDF` : 'Not yet' }}
                    </span>
                    <Check
                      v-if="scene >= 3"
                      class="mvd__ticket-ok"
                      :size="16"
                      :stroke-width="2.5"
                    />
                  </li>
                </ol>
                <p class="mvd__ticket-total">
                  Total
                  <b>{{ scene >= 2 ? naira(total) : naira(product.price) }}</b>
                </p>
              </aside>
            </div>

            <!-- The timeline: play or pause, or tap a step to stop on it -->
            <div class="mvd__controls">
              <button
                type="button"
                class="mvd__play"
                :aria-label="playing ? 'Pause the sample sale' : 'Play the sample sale'"
                @click="togglePlay"
              >
                <Pause v-if="playing" :size="16" :stroke-width="2.25" aria-hidden="true" />
                <Play v-else :size="16" :stroke-width="2.25" aria-hidden="true" />
              </button>
              <ol class="mvd__steps" aria-label="Sale steps">
                <li v-for="(label, i) in SCENES" :key="label">
                  <button
                    type="button"
                    class="mvd__step"
                    :class="{ 'is-done': scene > i, 'is-now': scene === i }"
                    :aria-current="scene === i ? 'step' : undefined"
                    @click="jump(i)"
                  >
                    <span class="mvd__step-bar">
                      <span
                        :key="`${saleIndex}-${scene}-${autoplay}`"
                        :class="{ 'is-running': scene === i && autoplay }"
                        :style="{ '--mvd-ms': `${SCENE_MS[i]}ms` }"
                      />
                    </span>
                    {{ label }}
                  </button>
                </li>
              </ol>
            </div>
          </div>

          <!-- Today, as the owner sees it, moving with every sale -->
          <aside class="mvd__today" aria-label="Today in the sample shop">
            <p class="mvd__today-title">Today · Ikeja</p>
            <p class="mvd__today-hint">Your totals and stock update after every sale.</p>
            <dl class="mvd__stats">
              <div>
                <dt>Sales</dt>
                <dd :key="`s-${sales}`" class="mvd__tick">{{ naira(sales) }}</dd>
              </div>
              <div>
                <dt>Receipts</dt>
                <dd :key="`c-${count}`" class="mvd__tick">{{ count }}</dd>
              </div>
              <div>
                <dt>Owed to you</dt>
                <dd :key="`o-${owedTotal}`" class="mvd__tick" :class="{ 'is-owed': owedTotal > 0 }">
                  {{ naira(owedTotal) }}
                </dd>
              </div>
            </dl>
            <p class="mvd__today-title">Stock</p>
            <ul class="mvd__stock">
              <li v-for="item in products" :key="item.id">
                <span>{{ item.short }}</span>
                <span class="mvd__stock-bar">
                  <span :style="{ width: `${(item.stock / item.start) * 100}%` }" />
                </span>
                <b :key="`${item.id}-${item.stock}`" class="mvd__tick">{{ item.stock }}</b>
              </li>
            </ul>
            <p class="mvd__fine">
              Sample data. Nothing is saved.
              <button type="button" class="mvd__fine-reset" :disabled="pristine" @click="reset">
                Reset data
              </button>
            </p>
          </aside>
        </div>
      </div>

      <p class="ds-sr-only" aria-live="polite">{{ announce }}</p>
    </div>
  </section>
</template>

<script setup lang="ts">
import MvMark from '~/components/marketing/v2/MvMark.vue'
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import {
  Check,
  FileDown,
  PackageCheck,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  ShieldCheck,
  Wallet,
} from '~/icons'
import MvDeviceArt from '~/components/marketing/v2/MvDeviceArt.vue'
import { useMarketingMotion } from '~/composables/useMarketingMotion'

const SCENES = ['Choose item', 'Scan it', 'Take payment', 'Receipt']
/** How long each moment stays on screen while it plays: long enough to read the caption */
const SCENE_MS = [3200, 3400, 4200, 4800]
const TRADE_IN = 180000
const TRADE_TONE: [string, string] = ['#475569', '#cbd5e1']

/*
 * Gadgets first, then the other shops Storvv runs: a phone tracked by IMEI with a trade-in,
 * fashion counted by size, and food sold by the bag.
 */
const START = [
  {
    id: 'ip13',
    name: 'iPhone 13 · 128GB',
    short: 'iPhone 13',
    price: 485000,
    start: 4,
    code: 'IMEI 356 938 035 643 809',
    check: 'Not sold before',
    terms: 'Warranty 6 months',
    kind: 'phone' as const,
    tone: ['#1e3a8a', '#60a5fa'] as [string, string],
  },
  {
    id: 'am90',
    name: 'Air Max 90 · Size 42',
    short: 'Sneakers',
    price: 65000,
    start: 12,
    code: 'SKU AM90-42-WHT',
    check: 'Size 42 in stock',
    terms: 'Exchange within 7 days',
    kind: 'shoe' as const,
    tone: ['#e11d48', '#fb7185'] as [string, string],
  },
  {
    id: 'rice50',
    name: 'Rice · 50kg bag',
    short: 'Rice 50kg',
    price: 82000,
    start: 20,
    code: 'Barcode 6 154001 220 034',
    check: 'Counted from stock',
    terms: 'Thank you for buying',
    kind: 'sack' as const,
    tone: ['#15803d', '#4ade80'] as [string, string],
  },
]

/** The day the sample shop plays through, one sale after another */
const SALES = [
  { product: 'ip13', trade: true, part: true },
  { product: 'am90', trade: false, part: false },
  { product: 'rice50', trade: false, part: true },
]

const products = reactive(START.map((item) => ({ ...item, stock: item.start })))

const saleIndex = ref(0)
const scene = ref(0)
const sale = computed(() => SALES[saleIndex.value]!)
const product = computed(() => products.find((item) => item.id === sale.value.product)!)

const total = computed(() => product.value.price - (sale.value.trade ? TRADE_IN : 0))
/* Part payment: about half now, rounded to ₦10,000 */
const paid = computed(() =>
  sale.value.part ? Math.round(total.value / 2 / 10000) * 10000 : total.value
)
const owed = computed(() => total.value - paid.value)

/** The caption over the stage: what happens at this step of this sale */
const caption = computed(() => {
  const item = product.value
  switch (scene.value) {
    case 0:
      return `A customer wants ${item.name.replace(' · ', ', ')}. Tap it to start the sale.`
    case 1:
      return item.kind === 'phone'
        ? 'Scan the IMEI. Storvv checks this exact phone was never sold before.'
        : 'Scan the barcode. Storvv knows the item and takes it from stock.'
    case 2:
      if (sale.value.trade) {
        return `They hand in an old iPhone 11, worth ${naira(
          TRADE_IN
        )} off. They pay part now and owe the rest.`
      }
      return owed.value > 0
        ? `They pay ${naira(paid.value)} now. The rest is saved as their balance.`
        : 'They pay in full by transfer.'
    default:
      return 'Done. A PDF receipt is ready, and your stock and totals update by themselves.'
  }
})

const sales = ref(0)
const count = ref(0)
const owedTotal = ref(0)
const lastReceipt = ref(1043)
const counted = ref(false)
const announce = ref('')

const naira = (n: number) => `₦${n.toLocaleString('en-NG')}`

/** The receipt lands: the day and the stock move once per sale */
function countSale() {
  if (counted.value) return
  counted.value = true
  product.value.stock -= 1
  sales.value += total.value
  count.value += 1
  owedTotal.value += owed.value
  lastReceipt.value = 1042 + count.value
  announce.value = `Sale complete. Receipt ${lastReceipt.value} downloaded as a PDF. ${product.value.short}: ${product.value.stock} left.`
}

function show(index: number) {
  scene.value = index
  if (index === SCENES.length - 1) countSale()
}

function resetDay() {
  for (const item of products) item.stock = item.start
  sales.value = 0
  count.value = 0
  owedTotal.value = 0
  lastReceipt.value = 1043
}

function nextSale() {
  saleIndex.value = (saleIndex.value + 1) % SALES.length
  // A full day played: start the sample shop's day again so stock never runs out
  if (saleIndex.value === 0) resetDay()
  counted.value = false
  scene.value = 0
}

function advance() {
  if (scene.value < SCENES.length - 1) show(scene.value + 1)
  else nextSale()
}

/* Plays while on screen; reduced motion or the site's pause starts it stopped */
const { still } = useMarketingMotion()
const playing = ref(true)
const inView = ref(false)
const autoplay = computed(() => playing.value && inView.value)

let timer: ReturnType<typeof setTimeout> | null = null
function clearTimer() {
  if (timer) clearTimeout(timer)
  timer = null
}
watch(
  [autoplay, scene, saleIndex],
  () => {
    clearTimer()
    if (autoplay.value) timer = setTimeout(advance, SCENE_MS[scene.value])
  },
  { flush: 'post' }
)

function togglePlay() {
  playing.value = !playing.value
}

/** Tapping a step stops on it, so the visitor can look */
function jump(index: number) {
  playing.value = false
  show(index)
}

/* Nothing to reset until the sample has moved */
const pristine = computed(() => count.value === 0 && scene.value === 0 && saleIndex.value === 0)

function reset() {
  clearTimer()
  resetDay()
  saleIndex.value = 0
  counted.value = false
  scene.value = 0
  announce.value = 'Sample shop reset.'
}

const rootEl = ref<HTMLElement | null>(null)
let observer: IntersectionObserver | null = null
onMounted(() => {
  if (still.value) playing.value = false
  if (typeof IntersectionObserver === 'undefined' || !rootEl.value) {
    inView.value = true
    return
  }
  observer = new IntersectionObserver(
    ([entry]) => {
      inView.value = Boolean(entry?.isIntersecting)
    },
    { threshold: 0.35 }
  )
  observer.observe(rootEl.value)
})
watch(still, (isStill) => {
  if (isStill) playing.value = false
})

onBeforeUnmount(() => {
  clearTimer()
  observer?.disconnect()
})
</script>

<style>
/* Brand background: the logo pattern as a soft wash behind the heading that fades out before
   the app window, so the window sits on a clean, quiet surface */
.mv .mvd {
  position: relative;
  isolation: isolate;
  background: color-mix(in srgb, var(--mv-navy) 3%, var(--mv-page));
}

.mv .mvd::before {
  position: absolute;
  z-index: -1;
  inset: 0;
  background: url('/marketing/bg/pattern-light.svg') center top / max(1600px, 110%) auto no-repeat;
  opacity: 0.7;
  pointer-events: none;
  content: '';
  -webkit-mask-image: radial-gradient(90% 60% at 50% 0%, #000 20%, transparent 75%);
  mask-image: radial-gradient(90% 60% at 50% 0%, #000 20%, transparent 75%);
}

html.dark .mv .mvd {
  background: var(--mv-page);
}

html.dark .mv .mvd::before {
  background-image: url('/marketing/bg/pattern-navy-clear.svg');
  opacity: 0.5;
}

/* ── The app window ────────────────────────────────────────────────────── */

.mv .mvd__app {
  overflow: hidden;
  border-radius: 20px;
  background: var(--mv-surface);
  /* A double bezel: the window's hairline, a frosted 8px rim, then a long soft shadow */
  box-shadow: 0 0 0 1px var(--mv-hair), 0 0 0 8px rgb(255 255 255 / 0.6),
    0 0 0 9px rgb(11 18 32 / 0.06), 0 40px 80px -40px rgb(20 63 141 / 0.4),
    0 20px 40px -30px rgb(11 18 32 / 0.25);
}

html.dark .mv .mvd__app {
  box-shadow: 0 0 0 1px var(--mv-hair), 0 0 0 8px rgb(255 255 255 / 0.04),
    0 0 0 9px rgb(255 255 255 / 0.08), 0 40px 80px -40px rgb(0 0 0 / 0.8);
}

.mv .mvd__chrome {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 16px;
  height: 46px;
  padding: 0 16px;
  border-bottom: 1px solid var(--mv-hair);
  background: linear-gradient(180deg, var(--mv-surface), var(--mv-inset));
}

.mv .mvd__dots {
  display: inline-flex;
  gap: 7px;
}

.mv .mvd__dots i {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--mv-ink) 12%, transparent);
}

.mv .mvd__url {
  justify-self: center;
  padding: 4px 14px;
  border-radius: 8px;
  background: var(--mv-surface);
  box-shadow: inset 0 0 0 1px var(--mv-line);
  color: var(--mv-ink-3);
  font: 500 0.75rem / 1.2 var(--s-font-sans);
}

.mv .mvd__sample {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--mv-ink-2);
  font: 600 0.75rem / 1 var(--s-font-sans);
}

.mv .mvd__live {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #22c55e;
  box-shadow: 0 0 0 3px rgb(34 197 94 / 0.2);
}

.mv .mvd__reset {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-left: 6px;
  padding: 6px 10px;
  border: 0;
  border-radius: 8px;
  background: var(--mv-surface);
  box-shadow: inset 0 0 0 1px var(--mv-line);
  color: var(--mv-ink);
  font: 600 0.75rem / 1 var(--s-font-sans);
  cursor: pointer;
  transition: box-shadow 0.2s ease, color 0.2s ease;
}

.mv .mvd__reset:hover:not(:disabled) {
  box-shadow: inset 0 0 0 1px #3d63f2;
  color: #3d63f2;
}

.mv .mvd__reset:disabled,
.mv .mvd__fine-reset:disabled {
  cursor: default;
  opacity: 0.45;
}

.mv .mvd__reset:focus-visible,
.mv .mvd__fine-reset:focus-visible,
.mv .mvd__play:focus-visible,
.mv .mvd__step:focus-visible {
  outline: 2px solid #3d63f2;
  outline-offset: 2px;
}

.mv .mvd__body {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 300px;
}

.mv .mvd__main {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

/* ── The stage ─────────────────────────────────────────────────────────── */

.mv .mvd__stage {
  position: relative;
  isolation: isolate;
  display: grid;
  flex: 1;
  place-items: center;
  min-height: 440px;
  padding: clamp(24px, 3.5vw, 44px);
}

.mv .mvd__scene {
  width: 100%;
}

/* Chips */
.mv .mvd__chip {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 10px;
  border-radius: 999px;
  font: 600 0.75rem / 1 var(--s-font-sans);
}

.mv .mvd__chip--blue {
  background: #3d63f2;
  color: #ffffff;
}

.mv .mvd__chip--green {
  background: color-mix(in srgb, #16a34a 14%, transparent);
  color: #15803d;
}

html.dark .mv .mvd__chip--green {
  color: #4ade80;
}

/* 1. Pick: three drawn products, the chosen one lifted */
.mv .mvd__pick {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}

.mv .mvd__device {
  position: relative;
  display: grid;
  justify-items: center;
  gap: 4px;
  padding: 24px 14px 20px;
  border-radius: 18px;
  background: var(--mv-surface);
  box-shadow: var(--mv-shadow-1);
  text-align: center;
  transition: transform 0.4s ease, box-shadow 0.4s ease, opacity 0.4s ease;
}

.mv .mvd__device:not(.is-picked) {
  opacity: 0.55;
}

.mv .mvd__device.is-picked {
  box-shadow: 0 0 0 2px #3d63f2, 0 0 0 6px rgb(61 99 242 / 0.12),
    0 24px 40px -24px rgb(61 99 242 / 0.6);
  transform: translateY(-6px);
}

.mv .mvd__device-art {
  display: grid;
  place-items: end center;
  width: 100%;
  height: 132px;
  margin-bottom: 12px;
}

.mv .mvd__device-art .mvda--phone {
  max-width: 62px;
}

.mv .mvd__device-art .mvda--laptop {
  max-width: 168px;
}

.mv .mvd__device-art .mvda--shoe {
  max-width: 150px;
}

.mv .mvd__device-art .mvda--sack {
  max-width: 82px;
}

.mv .mvd__device-name {
  color: var(--mv-ink);
  font: 600 0.9375rem / 1.3 var(--s-font-sans);
}

.mv .mvd__device-price {
  color: var(--mv-ink);
  font: 700 1.0625rem / 1.3 var(--s-font-sans);
  font-variant-numeric: tabular-nums;
}

.mv .mvd__device-stock {
  color: var(--mv-ink-3);
  font: 400 0.8125rem / 1.3 var(--s-font-sans);
}

.mv .mvd__device .mvd__chip {
  position: absolute;
  top: 10px;
  right: 10px;
}

/* 2. Scan: the product, its code with a beam, and the check */
.mv .mvd__scan {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: clamp(24px, 5vw, 56px);
}

.mv .mvd__scan-art {
  display: grid;
  flex: none;
  place-items: center;
  width: 160px;
}

.mv .mvd__scan-art .mvda--phone {
  max-width: 104px;
}

.mv .mvd__scan-art .mvda--laptop {
  max-width: 180px;
}

.mv .mvd__scan-art .mvda--shoe {
  max-width: 160px;
}

.mv .mvd__scan-art .mvda--sack {
  max-width: 110px;
}

.mv .mvd__scan-info {
  display: grid;
  justify-items: start;
  gap: 12px;
}

.mv .mvd__scan-name {
  margin: 0;
  color: var(--mv-ink);
  font: 700 1.25rem / 1.2 var(--s-font-sans);
}

.mv .mvd__barcode {
  position: relative;
  width: 240px;
  height: 56px;
  overflow: hidden;
  border-radius: 6px;
  background: repeating-linear-gradient(
    90deg,
    var(--mv-ink) 0 2px,
    transparent 2px 4px,
    var(--mv-ink) 4px 5px,
    transparent 5px 8px,
    var(--mv-ink) 8px 11px,
    transparent 11px 13px
  );
}

.mv .mvd__beam {
  position: absolute;
  top: 0;
  bottom: 0;
  left: -20%;
  width: 20%;
  background: linear-gradient(90deg, transparent, rgb(61 99 242 / 0.75), transparent);
}

.mv .mvd__scan-code {
  margin: 0;
  color: var(--mv-ink-2);
  font: 500 0.875rem / 1 ui-monospace, SFMono-Regular, Menlo, monospace;
}

/* 3. Trade-in and payment */
.mv .mvd__deal {
  display: grid;
  justify-items: center;
  gap: 28px;
}

.mv .mvd__swap {
  display: flex;
  align-items: center;
  gap: clamp(16px, 4vw, 40px);
}

.mv .mvd__swap-item {
  display: grid;
  justify-items: center;
  gap: 10px;
  margin: 0;
}

.mv .mvd__swap-art {
  display: grid;
  place-items: end center;
  height: 150px;
}

.mv .mvd__swap-art .mvda--phone {
  max-width: 72px;
}

.mv .mvd__swap-art .mvda--laptop {
  width: 176px;
}

.mv .mvd__swap-art .mvda--shoe {
  width: 160px;
}

.mv .mvd__swap-art .mvda--sack {
  width: 92px;
}

.mv .mvd__swap-item figcaption {
  display: grid;
  gap: 2px;
  color: var(--mv-ink-2);
  font: 500 0.875rem / 1.3 var(--s-font-sans);
  text-align: center;
}

.mv .mvd__swap-item figcaption b {
  color: var(--mv-ink);
  font: 700 1rem / 1.3 var(--s-font-sans);
  font-variant-numeric: tabular-nums;
}

.mv .mvd__swap-item figcaption b.is-minus {
  color: #7c3aed;
}

html.dark .mv .mvd__swap-item figcaption b.is-minus {
  color: #c4b5fd;
}

.mv .mvd__swap-arrow {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 50%;
  background: color-mix(in srgb, #7c3aed 12%, transparent);
  color: #7c3aed;
}

.mv .mvd__money {
  display: grid;
  gap: 10px;
  width: min(100%, 420px);
}

.mv .mvd__total {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin: 0;
  color: var(--mv-ink-2);
  font: 500 0.9375rem / 1 var(--s-font-sans);
}

.mv .mvd__total b {
  color: var(--mv-ink);
  font: 700 1.5rem / 1 var(--s-font-sans);
  font-variant-numeric: tabular-nums;
}

.mv .mvd__paybar {
  height: 12px;
  overflow: hidden;
  border-radius: 12px;
  background: color-mix(in srgb, #ea580c 22%, transparent);
}

.mv .mvd__paybar > span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #16a34a, #4ade80);
}

.mv .mvd__paynote {
  margin: 0;
  color: var(--mv-ink-2);
  font: 400 0.875rem / 1.4 var(--s-font-sans);
}

.mv .mvd__paynote b {
  color: var(--mv-ink);
  font-weight: 700;
}

.mv .mvd__paynote b.is-owed {
  color: #ea580c;
}

/* 4. Receipt: the PDF receipt, as a sheet */
.mv .mvd__receipt {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: clamp(24px, 5vw, 48px);
}

.mv .mvd__phone {
  flex: none;
  width: 250px;
  overflow: hidden;
  border: 1px solid #e3e7ef;
  border-radius: 14px;
  background: #f6f8fc;
  box-shadow: 0 20px 40px -24px rgb(11 18 32 / 0.5);
}

.mv .mvd__phone-head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  padding: 12px;
  background: #11141c;
  color: #ffffff;
  font: 600 0.8125rem / 1 var(--s-font-sans);
}

.mv .mvd__phone-avatar {
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: #3d63f2;
  font: 700 0.75rem / 1 var(--s-font-sans);
}

.mv .mvd__phone-chat {
  display: flex;
  justify-content: flex-start;
  min-height: 190px;
  padding: 14px 10px;
}

.mv .mvd__bubble {
  display: grid;
  align-self: flex-start;
  gap: 4px;
  max-width: 92%;
  padding: 10px 12px;
  border-radius: 10px;
  background: #ffffff;
  box-shadow: 0 1px 1px rgb(0 0 0 / 0.08);
  color: #111b21;
  font: 400 0.8125rem / 1.4 var(--s-font-sans);
}

.mv .mvd__bubble-head {
  font-weight: 700;
}

.mv .mvd__bubble-meta {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: #667781;
  font-size: 0.6875rem;
}

.mv .mvd__ticks {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: #3d63f2;
  font-weight: 500;
}

.mv .mvd__after {
  display: grid;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.mv .mvd__after li {
  display: flex;
  align-items: center;
  gap: 10px;
  color: var(--mv-ink);
  font: 600 0.9375rem / 1.3 var(--s-font-sans);
}

.mv .mvd__after svg {
  flex: none;
  color: #16a34a;
}

/* ── Timeline ──────────────────────────────────────────────────────────── */

.mv .mvd__controls {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 16px clamp(16px, 2.5vw, 28px);
  border-top: 1px solid var(--mv-hair);
  background: var(--mv-surface);
}

.mv .mvd__play {
  display: grid;
  flex: none;
  place-items: center;
  width: 38px;
  height: 38px;
  border: 0;
  border-radius: 50%;
  background: var(--mv-ink);
  box-shadow: 0 6px 14px -8px rgb(11 18 32 / 0.6);
  color: var(--mv-surface);
  cursor: pointer;
  transition: transform 0.2s ease;
}

.mv .mvd__play:hover {
  transform: scale(1.06);
}

.mv .mvd__steps {
  display: grid;
  flex: 1;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.mv .mvd__step {
  display: grid;
  gap: 8px;
  width: 100%;
  padding: 4px 0;
  border: 0;
  background: none;
  color: var(--mv-ink-3);
  font: 600 0.8125rem / 1.2 var(--s-font-sans);
  text-align: left;
  cursor: pointer;
}

.mv .mvd__step.is-now,
.mv .mvd__step.is-done {
  color: var(--mv-ink);
}

.mv .mvd__step-bar {
  display: block;
  height: 3px;
  overflow: hidden;
  border-radius: 3px;
  background: color-mix(in srgb, var(--mv-ink) 8%, transparent);
}

.mv .mvd__step-bar > span {
  display: block;
  width: 0;
  height: 100%;
  border-radius: inherit;
  background: #3d63f2;
}

.mv .mvd__step.is-done .mvd__step-bar > span,
.mv .mvd__step.is-now .mvd__step-bar > span {
  width: 100%;
}

.mv .mvd__step.is-now .mvd__step-bar > span.is-running {
  animation: mvd-fill var(--mvd-ms) linear both;
}

@keyframes mvd-fill {
  from {
    width: 0;
  }
  to {
    width: 100%;
  }
}

/* ── Today ─────────────────────────────────────────────────────────────── */

.mv .mvd__today {
  padding: clamp(20px, 3vw, 28px);
  border-left: 1px solid var(--mv-hair);
  background: var(--mv-inset);
}

.mv .mvd__today-title {
  margin: 0 0 12px;
  color: var(--mv-ink-3);
  font: 500 0.6875rem / 1 var(--mv-font-mono);
  letter-spacing: 0.06em;
  text-transform: uppercase;
  font-variant-numeric: tabular-nums;
}

.mv .mvd__stats {
  display: grid;
  margin: 0 0 28px;
  overflow: hidden;
  border-radius: 14px;
  background: var(--mv-surface);
  box-shadow: var(--mv-shadow-2);
}

.mv .mvd__stats > div {
  display: grid;
  gap: 8px;
  padding: 14px 16px;
}

.mv .mvd__stats > div + div {
  border-top: 1px solid var(--mv-hair);
}

.mv .mvd__stats dt {
  color: var(--mv-ink-3);
  font: 500 0.75rem / 1 var(--s-font-sans);
}

.mv .mvd__stats dd {
  margin: 0;
  color: var(--mv-ink);
  font: 700 1.375rem / 1 var(--s-font-sans);
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
}

.mv .mvd__stats dd.is-owed {
  color: #ea580c;
}

.mv .mvd__stock {
  display: grid;
  gap: 12px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.mv .mvd__stock li {
  display: grid;
  grid-template-columns: 96px minmax(0, 1fr) 20px;
  align-items: center;
  gap: 10px;
  color: var(--mv-ink-2);
  font: 500 0.8125rem / 1 var(--s-font-sans);
}

.mv .mvd__stock b {
  color: var(--mv-ink);
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.mv .mvd__stock-bar {
  height: 5px;
  overflow: hidden;
  border-radius: 5px;
  background: color-mix(in srgb, var(--mv-ink) 8%, transparent);
}

.mv .mvd__stock-bar > span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, #3d63f2, #8ea2ff);
  transition: width 0.6s cubic-bezier(0.2, 0.7, 0.2, 1);
}

.mv .mvd__fine {
  margin: 28px 0 0;
  color: var(--mv-ink-3);
  font: 400 0.75rem / 1.4 var(--s-font-sans);
}

.mv .mvd__fine-reset {
  padding: 0;
  border: 0;
  background: none;
  color: #3d63f2;
  font: 600 0.75rem / 1.4 var(--s-font-sans);
  text-decoration: underline;
  text-underline-offset: 3px;
  cursor: pointer;
}

html.dark .mv .mvd__fine-reset {
  color: #8ea2ff;
}

/* ── Motion: scenes cross-fade, the beam sweeps, details land a beat late ── */

@media (prefers-reduced-motion: no-preference) {
  .mv .mvd:not(.is-still) .mvd-scene-enter-active,
  .mv .mvd:not(.is-still) .mvd-scene-leave-active {
    transition: opacity 0.35s ease, transform 0.35s ease;
  }

  .mv .mvd:not(.is-still) .mvd-scene-enter-from {
    opacity: 0;
    transform: translateY(10px) scale(0.98);
  }

  .mv .mvd:not(.is-still) .mvd-scene-leave-to {
    opacity: 0;
    transform: translateY(-6px);
  }

  .mv .mvd:not(.is-still) .mvd__beam {
    animation: mvd-beam 1.4s ease-in-out 2;
  }

  .mv .mvd:not(.is-still) .mvd__late {
    animation: mvd-in 0.45s ease 0.9s both;
  }

  .mv .mvd:not(.is-still) .mvd__after li:nth-child(2) {
    animation-delay: 1.2s;
  }

  .mv .mvd:not(.is-still) .mvd__after li:nth-child(3) {
    animation-delay: 1.5s;
  }

  .mv .mvd:not(.is-still) .mvd__bubble {
    animation: mvd-pop 0.45s cubic-bezier(0.2, 0.9, 0.3, 1.2) 0.3s both;
  }

  .mv .mvd:not(.is-still) .mvd__paybar > span {
    animation: mvd-grow 0.9s cubic-bezier(0.2, 0.7, 0.2, 1) 0.4s both;
  }

  .mv .mvd:not(.is-still) .mvd__tick {
    animation: mvd-tick 0.5s cubic-bezier(0.2, 0.9, 0.3, 1.2);
  }
}

@keyframes mvd-beam {
  to {
    left: 100%;
  }
}

@keyframes mvd-in {
  from {
    opacity: 0;
    transform: translateY(8px);
  }
}

@keyframes mvd-pop {
  from {
    opacity: 0;
    transform: translateY(10px) scale(0.94);
  }
}

@keyframes mvd-grow {
  from {
    width: 0;
  }
}

@keyframes mvd-tick {
  from {
    opacity: 0.2;
    transform: translateY(-6px);
  }
}

/* ── Smaller screens ───────────────────────────────────────────────────── */

@media (max-width: 959px) {
  .mv .mvd__body {
    grid-template-columns: 1fr;
  }

  .mv .mvd__today {
    border-top: 1px solid var(--mv-hair);
    border-left: 0;
  }

  /* Below the stage there is room for the three numbers side by side */
  .mv .mvd__stats {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  .mv .mvd__stats > div + div {
    border-top: 0;
    border-left: 1px solid var(--mv-hair);
  }
}

@media (max-width: 639px) {
  .mv .mvd__url {
    display: none;
  }

  .mv .mvd__chrome {
    grid-template-columns: auto 1fr;
  }

  .mv .mvd__sample {
    justify-self: end;
  }

  .mv .mvd__stage {
    min-height: 360px;
    padding: 20px 16px;
  }

  .mv .mvd__pick {
    gap: 8px;
  }

  .mv .mvd__device {
    padding: 16px 6px 12px;
  }

  .mv .mvd__device-art {
    height: 84px;
  }

  .mv .mvd__device-art .mvda--phone {
    max-width: 38px;
  }

  .mv .mvd__device-art .mvda--laptop {
    max-width: 92px;
  }

  .mv .mvd__device-name {
    font-size: 0.8125rem;
  }

  .mv .mvd__device-price {
    font-size: 0.875rem;
  }

  .mv .mvd__device .mvd__chip {
    top: 6px;
    right: 6px;
    padding: 4px 6px;
    font-size: 0;
  }

  .mv .mvd__scan,
  .mv .mvd__receipt {
    flex-direction: column;
    gap: 20px;
  }

  .mv .mvd__scan-info {
    justify-items: center;
    text-align: center;
  }

  .mv .mvd__barcode {
    width: 200px;
  }

  .mv .mvd__phone {
    width: 230px;
  }

  .mv .mvd__controls {
    gap: 10px;
  }

  .mv .mvd__stats > div {
    padding: 12px;
  }

  .mv .mvd__stats dd {
    font-size: 1rem;
  }

  .mv .mvd__steps {
    gap: 6px;
  }

  .mv .mvd__step {
    font-size: 0.6875rem;
  }
}

/* ── The caption: one plain sentence per step ───────────────────────────── */

.mv .mvd__caption {
  display: flex;
  align-items: center;
  gap: 12px;
  min-height: 56px;
  margin: 0;
  padding: 12px 20px;
  border-bottom: 1px solid var(--mv-line);
  background: color-mix(in srgb, var(--mv-accent) 6%, var(--mv-surface));
  color: var(--mv-ink);
  font: 500 0.9375rem / 1.4 var(--s-font-sans);
}

.mv .mvd__caption-step {
  flex: none;
  padding: 5px 10px;
  border-radius: 999px;
  background: var(--mv-ink);
  color: var(--mv-page);
  font: 600 0.75rem / 1 var(--s-font-sans);
  font-variant-numeric: tabular-nums;
}

.mv .mvd-caption-enter-active,
.mv .mvd-caption-leave-active {
  transition: opacity 0.25s ease, transform 0.25s ease;
}

.mv .mvd-caption-enter-from {
  opacity: 0;
  transform: translateY(4px);
}

.mv .mvd-caption-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}

@media (max-width: 599px) {
  .mv .mvd__caption {
    align-items: flex-start;
    flex-direction: column;
    gap: 8px;
    font-size: 0.875rem;
  }
}

.mv .mvd__today-hint {
  margin: -4px 0 14px;
  color: var(--mv-ink-3);
  font: 400 0.8125rem / 1.4 var(--s-font-sans);
}

/* ── The stage and the sale ticket beside it ────────────────────────────── */

.mv .mvd__work {
  display: grid;
  flex: 1;
  grid-template-columns: minmax(0, 1fr) minmax(260px, 320px);
}

.mv .mvd__ticket {
  display: flex;
  flex-direction: column;
  margin: 20px 20px 20px 0;
  padding: 18px;
  border-radius: 16px;
  background: var(--mv-inset);
  box-shadow: inset 0 0 0 1px var(--mv-line);
}

.mv .mvd__ticket-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 0 0 14px;
  color: var(--mv-ink);
  font: 700 1rem / 1 var(--s-font-sans);
}

.mv .mvd__ticket-head span {
  padding: 4px 8px;
  border-radius: 999px;
  background: var(--mv-surface);
  box-shadow: 0 0 0 1px var(--mv-line);
  color: var(--mv-ink-3);
  font: 600 0.6875rem / 1 var(--s-font-sans);
}

.mv .mvd__ticket-rows {
  display: grid;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.mv .mvd__ticket-rows li {
  display: grid;
  grid-template-columns: 22px minmax(0, 1fr) auto;
  gap: 10px;
  align-items: start;
  padding: 10px 12px;
  border-radius: 12px;
  background: transparent;
  box-shadow: inset 0 0 0 1px var(--mv-line);
  color: var(--mv-ink-3);
  font: 400 0.8125rem / 1.4 var(--s-font-sans);
  transition: background-color 0.35s ease, color 0.35s ease, box-shadow 0.35s ease;
}

.mv .mvd__ticket-rows li.is-on {
  background: var(--mv-surface);
  box-shadow: 0 0 0 1px var(--mv-hair), 0 6px 14px -10px rgb(11 18 32 / 0.25);
  color: var(--mv-ink);
}

.mv .mvd__ticket-num {
  display: grid;
  place-items: center;
  width: 22px;
  height: 22px;
  border-radius: 999px;
  background: var(--mv-line);
  color: var(--mv-ink-3);
  font: 700 0.6875rem / 1 var(--s-font-sans);
  transition: background-color 0.35s ease, color 0.35s ease;
}

.mv .mvd__ticket-rows li.is-on .mvd__ticket-num {
  background: var(--mv-accent);
  color: #ffffff;
}

.mv .mvd__ticket-what {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.mv .mvd__ticket-what small {
  color: var(--mv-ink-3);
  font: 600 0.6875rem / 1 var(--s-font-sans);
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.mv .mvd__ticket-line {
  display: flex;
  justify-content: space-between;
  gap: 8px;
}

.mv .mvd__ticket-line em {
  flex: none;
  font-style: normal;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.mv .mvd__ticket-line.is-owed em {
  color: var(--mv-warning);
}

.mv .mvd__ticket-rows li > b {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.mv .mvd__ticket-ok {
  color: var(--mv-success);
}

.mv .mvd__ticket-total {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  margin: auto 0 0;
  padding-top: 14px;
  border-top: 1px dashed var(--mv-line);
  color: var(--mv-ink-2);
  font: 500 0.875rem / 1 var(--s-font-sans);
}

.mv .mvd__ticket-total b {
  color: var(--mv-ink);
  font: 700 1.375rem / 1 var(--mv-font-display);
  font-variant-numeric: tabular-nums;
}

@media (max-width: 1179px) {
  .mv .mvd__work {
    grid-template-columns: 1fr;
  }

  .mv .mvd__ticket {
    margin: 0 16px 16px;
  }
}
</style>
