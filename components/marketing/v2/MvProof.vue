<template>
  <section
    ref="sectionEl"
    class="mv-section mvpf"
    :class="{ 'is-in': shown, 'is-still': still }"
    aria-label="What gadget stores get"
  >
    <div class="mk-container">
      <!-- A dark instrument console docked on the foot of the hero: four readouts, one per job -->
      <ul class="mvpf__panel">
        <li v-for="(tile, n) in tiles" :key="tile.id" class="mvpf__cell">
          <div class="mvpf__meta" aria-hidden="true">
            <span>{{ `0${n + 1}` }}</span>
            <span>{{ tile.code }}</span>
          </div>

          <!-- A readout of the real thing, so there is next to nothing to read -->
          <div class="mvpf__vis" aria-hidden="true">
            <template v-if="tile.id === 'imei'">
              <span class="mvpf__barcode"><span class="mvpf__beam" /></span>
              <span class="mvpf__readout">
                <span>35 291108 482914 7</span>
                <span class="mvpf__ok"><Check :size="12" :stroke-width="3" /> Saved once</span>
              </span>
            </template>

            <template v-else-if="tile.id === 'trade'">
              <dl class="mvpf__ledger">
                <div>
                  <dt>iPhone 14 Pro</dt>
                  <dd>₦1,150,000</dd>
                </div>
                <div>
                  <dt>iPhone 11 in</dt>
                  <dd>−₦180,000</dd>
                </div>
                <div class="mvpf__ledger-total">
                  <dt>To pay</dt>
                  <dd>₦970,000</dd>
                </div>
              </dl>
            </template>

            <template v-else-if="tile.id === 'part'">
              <span class="mvpf__figure"><b>71%</b> paid</span>
              <span class="mvpf__meter">
                <i
                  v-for="s in SEGMENTS"
                  :key="s"
                  :class="{ 'is-on': s <= PAID }"
                  :style="{ '--i': s }"
                />
              </span>
              <span class="mvpf__readout">
                <span>₦710,000 of ₦1m</span>
                <span class="mvpf__owed">₦290,000 owed</span>
              </span>
            </template>

            <template v-else>
              <span class="mvpf__bubble">
                <b>Receipt #1042</b>
                <span>iPhone 14 Pro · ₦970,000</span>
                <span>Warranty: 6 months</span>
                <span class="mvpf__file">
                  <FileDown :size="14" :stroke-width="2" aria-hidden="true" />
                  receipt-1042.pdf
                </span>
              </span>
            </template>
          </div>

          <h2 class="mvpf__label">{{ tile.label }}</h2>
          <p class="mvpf__line">{{ tile.line }}</p>
        </li>
      </ul>
    </div>
  </section>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { Check, FileDown } from '~/icons'
import { useMarketingMotion } from '~/composables/useMarketingMotion'

// The four things a gadget store feels first; every one is in the app today.
// The readout figures are a made-up sample sale (1,150,000 − 180,000 = 970,000).
const tiles = [
  { id: 'imei', code: 'IMEI', label: 'IMEI tracking', line: 'No duplicate phones' },
  { id: 'trade', code: 'TRADE-IN', label: 'Trade-ins', line: 'Old phone off the price' },
  { id: 'part', code: 'BALANCE', label: 'Part payments', line: 'Balances tracked' },
  { id: 'receipt', code: 'RECEIPT', label: 'PDF receipts', line: 'With warranty terms' },
]

// The balance meter: 24 segments, 17 lit, about 71%
const SEGMENTS = 24
const PAID = 17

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

onBeforeUnmount(() => observer?.disconnect())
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
