<template>
  <section class="mv-section mvw" :class="{ 'is-still': still }" aria-labelledby="mvw-title">
    <div class="mk-container">
      <div class="mvw__head">
        <p class="mv-eyebrow">One workspace</p>
        <h2 id="mvw-title" class="mv-h2">Everything the counter touches, wired into one place.</h2>
        <p class="mv-lede">
          Payments, scanning, receipts, imports and every branch report to the same Storvv
          workspace, so nothing has to be copied across by hand.
        </p>
      </div>

      <!-- The hub: each tool on the left and right runs a line in to Storvv in the middle -->
      <div class="mvw__hub">
        <svg class="mvw__lines" :viewBox="`0 0 ${W} ${H}`" aria-hidden="true" focusable="false">
          <defs>
            <linearGradient id="mvw-fade-l" x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" stop-color="currentColor" stop-opacity="0.15" />
              <stop offset="1" stop-color="currentColor" stop-opacity="0.6" />
            </linearGradient>
            <linearGradient id="mvw-fade-r" x1="1" x2="0" y1="0" y2="0">
              <stop offset="0" stop-color="currentColor" stop-opacity="0.15" />
              <stop offset="1" stop-color="currentColor" stop-opacity="0.6" />
            </linearGradient>
          </defs>
          <path
            v-for="node in nodes"
            :key="node.label"
            :d="node.d"
            class="mvw__line"
            :stroke="`url(#mvw-fade-${node.side === 'left' ? 'l' : 'r'})`"
          />
          <path
            v-for="(node, i) in nodes"
            :key="`p-${node.label}`"
            :d="node.d"
            pathLength="1"
            class="mvw__pulse"
            :style="{ '--delay': `${i * -0.55}s` }"
          />
        </svg>

        <span class="mvw__core">
          <img src="/brand/storvv-symbol.png" alt="Storvv" width="40" height="40" />
        </span>

        <ul class="mvw__nodes" aria-label="Works with">
          <li
            v-for="node in nodes"
            :key="node.label"
            class="mvw__node"
            :class="`mvw__node--${node.side}`"
            :style="{ top: `${(node.y / H) * 100}%`, '--node': node.color }"
          >
            <component :is="node.icon" :size="20" :stroke-width="2" aria-hidden="true" />
            {{ node.label }}
          </li>
        </ul>

        <button
          type="button"
          class="mvw__pause"
          :aria-pressed="paused"
          :aria-label="paused ? 'Play animation' : 'Pause animation'"
          @click="toggle"
        >
          <Play v-if="paused" :size="12" aria-hidden="true" />
          <Pause v-else :size="12" aria-hidden="true" />
        </button>
      </div>

      <!-- The trades Storvv is built for, as a quiet numbered index -->
      <div class="mvw__trades">
        <div class="mvw__trades-head">
          <p id="mvw-trades" class="mvw__label">Built for shops that sell</p>
          <p class="mvw__label mvw__label--muted" aria-hidden="true">
            {{ trades.length }} trades · one workspace
          </p>
        </div>
        <ul class="mvw__grid" aria-labelledby="mvw-trades">
          <li v-for="(trade, i) in trades" :key="trade.label" class="mvw__trade">
            <span class="mvw__trade-top" aria-hidden="true">
              <span class="mv-num">{{ String(i + 1).padStart(2, '0') }}</span>
              <StorvvIcon
                :name="trade.icon"
                :size="24"
                class="mvw__trade-icon"
                :style="{ color: trade.color }"
              />
            </span>
            <span class="mvw__trade-name">{{ trade.label }}</span>
            <span class="mvw__trade-line">{{ trade.line }}</span>
          </li>
        </ul>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import {
  Banknote,
  CreditCard,
  FileSpreadsheet,
  Landmark,
  MessageCircle,
  Pause,
  Play,
  Printer,
  ScanBarcode,
  Store,
} from '~/icons'
import StorvvIcon from '~/components/brand/StorvvIcon.vue'
import type { StorvvIconName } from '~/utils/storvv-icons'
import { useMarketingMotion } from '~/composables/useMarketingMotion'

const { paused, still, toggle } = useMarketingMotion()

/* Canvas in viewBox units; nodes sit at fixed rows so the two columns line up */
const W = 1200
const H = 400
const CX = W / 2
const CY = H / 2
const ANCHOR = 330
const ROWS = [62, 154, 246, 338]

function curve(side: 'left' | 'right', y: number) {
  const dir = side === 'left' ? -1 : 1
  const start = CX + dir * 52
  const end = CX + dir * ANCHOR
  return `M${start} ${CY} C${CX + dir * 170} ${CY} ${CX + dir * 200} ${y} ${end} ${y}`
}

const nodes = [
  { side: 'left', label: 'Cash', icon: Banknote, color: '#16a34a' },
  { side: 'left', label: 'Bank transfer', icon: Landmark, color: '#2563eb' },
  { side: 'left', label: 'Card payments', icon: CreditCard, color: '#f97316' },
  { side: 'left', label: 'Barcode scanning', icon: ScanBarcode, color: '#7c3aed' },
  { side: 'right', label: 'WhatsApp receipts', icon: MessageCircle, color: '#16a34a' },
  { side: 'right', label: 'Receipt printing', icon: Printer, color: '#475069' },
  { side: 'right', label: 'Excel import', icon: FileSpreadsheet, color: '#0f7b45' },
  { side: 'right', label: 'Every branch', icon: Store, color: '#e11d48' },
].map((node, i) => {
  const side = node.side as 'left' | 'right'
  const y = ROWS[i % 4]!
  return { ...node, side, y, d: curve(side, y) }
})

/* Every sector Storvv's category kinds cover (utils/category-kinds.ts) */
const trades: { icon: StorvvIconName; label: string; line: string; color: string }[] = [
  {
    icon: 'phone',
    label: 'Phones & gadgets',
    line: 'Phone shops, laptops, accessories, gaming',
    color: '#3d63f2',
  },
  {
    icon: 'tv',
    label: 'Electronics & appliances',
    line: 'TVs, home appliances, solar and power',
    color: '#0891b2',
  },
  {
    icon: 'basket',
    label: 'Food & drink',
    line: 'Supermarkets, provisions, bakeries, restaurants',
    color: '#16a34a',
  },
  {
    icon: 'shirt',
    label: 'Fashion & beauty',
    line: 'Boutiques, shoes, cosmetics, perfumes, hair',
    color: '#db2777',
  },
  {
    icon: 'pill',
    label: 'Pharmacy & health',
    line: 'Medicines, medical supplies, wellness',
    color: '#dc2626',
  },
  {
    icon: 'hammer',
    label: 'Building & hardware',
    line: 'Tools, paints, electrical, plumbing',
    color: '#d97706',
  },
  {
    icon: 'car',
    label: 'Auto & transport',
    line: 'Car dealers, auto parts, motorcycles, fuel',
    color: '#475069',
  },
  {
    icon: 'sofa',
    label: 'Home & furniture',
    line: 'Furniture, decor, kitchen, bedding',
    color: '#a16207',
  },
  {
    icon: 'book',
    label: 'Books, office & school',
    line: 'Bookshops, stationery, printing, uniforms',
    color: '#7c3aed',
  },
  {
    icon: 'gift',
    label: 'Kids, sports & gifts',
    line: 'Toys, baby items, sports, music, gifts',
    color: '#e11d48',
  },
  {
    icon: 'sprout',
    label: 'Farm, pets & garden',
    line: 'Agro supplies, pet shops, plants',
    color: '#15803d',
  },
  {
    icon: 'boxes',
    label: 'Wholesale & procurement',
    line: 'Distributors, bulk stock, multi-site supply',
    color: '#143f8d',
  },
]
</script>

<style>
.mv .mvw__head {
  max-width: 720px;
  margin: 0 auto;
  text-align: center;
}

.mv .mvw__head .mv-lede {
  margin-inline: auto;
}

/* ── Hub ───────────────────────────────────────────────────────────────── */

.mv .mvw__hub {
  position: relative;
  aspect-ratio: 1200 / 400;
  margin-top: clamp(40px, 5vw, 64px);
  color: var(--mv-accent);
}

.mv .mvw__lines {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
}

.mv .mvw__line {
  fill: none;
  stroke-width: 1.25;
}

.mv .mvw__pulse {
  fill: none;
  stroke: var(--mv-accent);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-dasharray: 0.08 1;
  stroke-dashoffset: 1.08;
  animation: mvw-pulse 3.6s cubic-bezier(0.45, 0, 0.55, 1) infinite;
  animation-delay: var(--delay);
}

/* Sparks run from each tool in to Storvv */
@keyframes mvw-pulse {
  to {
    stroke-dashoffset: 0;
  }
}

.mv .mvw__core {
  position: absolute;
  top: 50%;
  left: 50%;
  display: grid;
  width: 88px;
  height: 88px;
  place-items: center;
  border-radius: 24px;
  background: var(--mv-surface);
  box-shadow: 0 0 0 1px var(--mv-line),
    0 0 0 10px color-mix(in srgb, var(--mv-accent) 6%, transparent),
    0 16px 32px -20px rgb(20 63 141 / 0.45);
  transform: translate(-50%, -50%);
}

.mv .mvw__core::after {
  position: absolute;
  inset: -10px;
  border-radius: 34px;
  box-shadow: 0 0 0 1px color-mix(in srgb, var(--mv-accent) 28%, transparent);
  animation: mvw-ring 3.6s ease-out infinite;
  content: '';
}

@keyframes mvw-ring {
  from {
    opacity: 0.9;
    transform: scale(1);
  }
  to {
    opacity: 0;
    transform: scale(1.35);
  }
}

.mv .mvw__nodes {
  margin: 0;
  padding: 0;
  list-style: none;
}

.mv .mvw__node {
  position: absolute;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 9px 14px;
  border-radius: 999px;
  background: var(--mv-surface);
  box-shadow: 0 0 0 1px var(--mv-line);
  color: var(--mv-ink);
  font: 500 0.9375rem / 1 var(--s-font-sans);
  white-space: nowrap;
  transform: translateY(-50%);
}

.mv .mvw__node svg {
  flex: none;
  color: var(--node);
}

/* Left nodes end on their line; right nodes start on theirs */
.mv .mvw__node--left {
  right: calc(50% + (330 / 1200) * 100%);
}

.mv .mvw__node--right {
  left: calc(50% + (330 / 1200) * 100%);
}

.mv .mvw__pause {
  position: absolute;
  right: 0;
  bottom: 0;
  display: grid;
  width: 28px;
  height: 28px;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: none;
  box-shadow: inset 0 0 0 1px var(--mv-line);
  color: var(--mv-ink-3);
  cursor: pointer;
}

.mv .mvw__pause:hover {
  color: var(--mv-ink);
}

.mv .mvw.is-still .mvw__pulse,
.mv .mvw.is-still .mvw__core::after {
  animation: none;
  opacity: 0;
}

/* ── Trades ────────────────────────────────────────────────────────────── */

.mv .mvw__trades {
  margin-top: clamp(48px, 6vw, 80px);
}

.mv .mvw__trades-head {
  display: flex;
  justify-content: space-between;
  gap: 16px;
  padding-bottom: 16px;
  border-bottom: 1px solid var(--mv-line);
}

.mv .mvw__label {
  margin: 0;
  color: var(--mv-ink);
  font: 600 0.75rem / 1 var(--s-font-sans);
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.mv .mvw__label--muted {
  color: var(--mv-ink-3);
  font-weight: 500;
}

.mv .mvw__grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  margin: 0;
  padding: 0;
  list-style: none;
}

.mv .mvw__trade {
  display: grid;
  align-content: start;
  gap: 6px;
  padding: 24px 24px 28px;
  border-bottom: 1px solid var(--mv-line);
  transition: background-color 0.2s ease;
}

.mv .mvw__trade:not(:nth-child(4n + 1)) {
  border-left: 1px solid var(--mv-line);
}

.mv .mvw__trade:hover {
  background: color-mix(in srgb, var(--mv-accent) 4%, transparent);
}

.mv .mvw__trade-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 18px;
}

.mv .mvw__trade-icon {
  flex: none;
}

.mv .mvw__trade-name {
  color: var(--mv-ink);
  font: 600 1rem / 1.3 var(--s-font-sans);
  letter-spacing: -0.01em;
}

.mv .mvw__trade-line {
  color: var(--mv-ink-3);
  font: 400 0.875rem / 1.5 var(--s-font-sans);
}

@media (prefers-reduced-motion: reduce) {
  .mv .mvw__pulse,
  .mv .mvw__core::after {
    animation: none;
    opacity: 0;
  }
}

/* Mid widths: narrower chips so they stay clear of the edges */
@media (max-width: 1099px) {
  .mv .mvw__node {
    padding: 7px 11px;
    font-size: 0.8125rem;
  }

  .mv .mvw__node svg {
    width: 16px;
    height: 16px;
  }
}

/* Phones and small tablets: Storvv on top, the tools as a tidy two-column list */
@media (max-width: 859px) {
  .mv .mvw__hub {
    display: grid;
    justify-items: center;
    gap: 24px;
    aspect-ratio: auto;
  }

  .mv .mvw__lines,
  .mv .mvw__pause {
    display: none;
  }

  .mv .mvw__core {
    position: relative;
    top: auto;
    left: auto;
    width: 72px;
    height: 72px;
    border-radius: 20px;
    transform: none;
  }

  .mv .mvw__core::after {
    border-radius: 30px;
  }

  .mv .mvw__nodes {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
    width: 100%;
  }

  .mv .mvw__node {
    position: static;
    min-width: 0;
    padding: 10px 12px;
    border-radius: var(--mv-radius-s);
    white-space: normal;
    transform: none;
  }

  .mv .mvw__grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .mv .mvw__trade:not(:nth-child(4n + 1)) {
    border-left: 0;
  }

  .mv .mvw__trade:nth-child(2n) {
    border-left: 1px solid var(--mv-line);
  }

  .mv .mvw__trade {
    padding: 20px 16px 22px;
  }
}

@media (max-width: 479px) {
  .mv .mvw__trades-head {
    flex-direction: column;
    gap: 8px;
  }

  .mv .mvw__trade-top {
    margin-bottom: 10px;
  }

  .mv .mvw__trade-line {
    font-size: 0.8125rem;
  }
}
</style>
