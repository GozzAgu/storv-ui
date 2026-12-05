<template>
  <section class="mv-section mvw" :class="{ 'is-still': still }" aria-labelledby="mvw-title">
    <div class="mk-container">
      <div class="mvw__head">
        <h2 id="mvw-title" class="mv-h2">Every phone, payment and branch, in one place.</h2>
        <p class="mv-lede">
          Offline sales, split payments, customer debts, trade-ins, stock loans and staff access all
          come into the same Storvv workspace. Nothing copied across by hand.
        </p>
      </div>

      <!-- The hub: each problem Storvv solves runs a line in to Storvv in the middle, and the
           sparks travel inward: Storvv houses all of it -->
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
          <!-- The looping logo GIF can't be paused, so the still logo stands in when motion is off.
               Both are in the markup and CSS picks one, so server and browser render the same. -->
          <img
            src="/brand/storvv-symbol.svg"
            alt="Storvv"
            width="40"
            height="40"
            class="mvw__core-still"
          />
          <img
            src="/brand/storvv-loader.gif"
            alt="Storvv"
            width="64"
            height="64"
            class="mvw__core-gif mvw__core-gif--light"
          />
          <img
            src="/brand/storvv-loader-dark.gif"
            alt=""
            width="64"
            height="64"
            loading="lazy"
            class="mvw__core-gif mvw__core-gif--dark"
          />
        </span>

        <ul class="mvw__nodes" aria-label="What Storvv handles">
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

      <!-- The questions every dealer asks before switching, as the chat they come in on.
           Every answer is something the app does today (offline sales: utils/sales-outbox.ts). -->
      <div
        ref="askEl"
        class="mva"
        :class="{ 'is-still': still, 'has-active': active !== null && shown === chat.length }"
      >
        <div class="mva__copy">
          <h3 class="mva__title">What dealers ask before they switch.</h3>
          <p class="mva__text">
            Straight answers from the Storvv team, on WhatsApp. Point at a question to find it in
            the chat.
          </p>

          <!-- One row per question in the chat; hovering or focusing one lights up that exchange -->
          <ol class="mva__topics" aria-label="Asked most">
            <li v-for="(topic, k) in topics" :key="topic.label">
              <button
                type="button"
                class="mva__topic"
                :class="{ 'is-active': active === k }"
                @mouseenter="active = k"
                @mouseleave="active = null"
                @focus="active = k"
                @blur="active = null"
              >
                <span class="mva__topic-num" aria-hidden="true">{{ `0${k + 1}` }}</span>
                <span>{{ topic.label }}</span>
                <component
                  :is="topic.icon"
                  class="mva__topic-icon"
                  :size="18"
                  :stroke-width="1.75"
                  aria-hidden="true"
                />
              </button>
            </li>
          </ol>

          <div class="mva__actions">
            <a :href="askLink" class="mva__btn" target="_blank" rel="noopener">
              <MessageCircle :size="18" :stroke-width="2" aria-hidden="true" />
              Ask us on WhatsApp
            </a>
            <a href="#faq" class="mv-link">
              All questions
              <ArrowRight :size="16" :stroke-width="2" aria-hidden="true" />
            </a>
          </div>
          <p class="mva__note"><span class="mv-barcode" aria-hidden="true" />Same-day replies</p>
        </div>

        <figure class="mva__stage">
          <div class="mva__phone">
            <div class="mva__status" aria-hidden="true">
              <span>10:09</span>
              <span class="mva__island" />
              <span class="mva__status-icons">
                <span class="mva__signal"><i /><i /><i /><i /></span>
                <span class="mva__battery"><i /></span>
              </span>
            </div>
            <div class="mva__bar" aria-hidden="true">
              <ChevronLeft :size="22" :stroke-width="2" />
              <img
                src="/brand/storvv-symbol-small.svg"
                alt=""
                width="36"
                height="36"
                class="mva__avatar"
              />
              <span class="mva__who">
                <b>Storvv</b>
                <span>{{ typing ? 'typing…' : 'online' }}</span>
              </span>
            </div>

            <ol class="mva__thread" aria-label="Questions dealers ask, with Storvv's answers">
              <li class="mva__day" aria-hidden="true"><span>Today</span></li>
              <li
                v-for="(msg, i) in chat"
                :key="i"
                class="mva__msg"
                :class="[
                  `mva__msg--${msg.from}`,
                  {
                    'is-shown': i < shown,
                    'is-active': active !== null && Math.floor(i / 2) === active,
                  },
                ]"
              >
                <span class="ds-sr-only">{{ msg.from === 'dealer' ? 'Dealer:' : 'Storvv:' }}</span>
                {{ msg.text }}
                <span class="mva__time" aria-hidden="true">
                  {{ msg.time }}
                  <CheckCheck v-if="msg.from === 'dealer'" :size="15" :stroke-width="2" />
                </span>
                <!-- Storvv "typing" sits where its answer is about to land, so nothing moves -->
                <span v-if="typing && i === shown" class="mva__typing" aria-hidden="true"
                  ><i /><i /><i
                /></span>
              </li>
            </ol>

            <div class="mva__input" aria-hidden="true">
              <span>Message</span>
              <span class="mva__send"><SendHorizontal :size="16" :stroke-width="2" /></span>
            </div>
          </div>
          <figcaption class="mva__caption">A typical first chat, shortened.</figcaption>
        </figure>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import {
  ArrowRight,
  Banknote,
  ChartColumn,
  CheckCheck,
  ChevronLeft,
  FileSpreadsheet,
  HandCoins,
  Handshake,
  MessageCircle,
  Pause,
  Play,
  Repeat,
  ScanBarcode,
  SendHorizontal,
  ShieldCheck,
  UsersRound,
  WifiOff,
  Wallet,
} from '~/icons'
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useMarketingMotion } from '~/composables/useMarketingMotion'
import { storvvWhatsappLink } from '~/utils/storvv-whatsapp'

const { paused, still, toggle } = useMarketingMotion()

/* Canvas in viewBox units; nodes sit at fixed rows so the two columns line up */
const W = 1200
const H = 400
const CX = W / 2
const CY = H / 2
const ANCHOR = 330
const ROWS = [62, 154, 246, 338]

/**
 * Drawn from the feature in to Storvv, so the sparks (which run along the path) travel inward.
 * Each line ends on the logo itself, inside the tile, so the sparks visibly go into it.
 */
const LOGO_EDGE = 18

function curve(side: 'left' | 'right', y: number) {
  const dir = side === 'left' ? -1 : 1
  const feature = CX + dir * ANCHOR
  const core = CX + dir * LOGO_EDGE
  return `M${feature} ${y} C${CX + dir * 200} ${y} ${CX + dir * 170} ${CY} ${core} ${CY}`
}

const nodes = [
  // Each one is a problem dealers bring us, solved by something the app does today
  { side: 'left', label: 'Sell with no network', icon: WifiOff, color: '#2563eb' },
  { side: 'left', label: 'Cash, transfer & POS', icon: Banknote, color: '#16a34a' },
  { side: 'left', label: 'Know who owes you', icon: HandCoins, color: '#f97316' },
  { side: 'left', label: 'Track every IMEI', icon: ScanBarcode, color: '#7c3aed' },
  { side: 'right', label: 'Trade-ins on the sale', icon: Repeat, color: '#0891b2' },
  { side: 'right', label: 'Stock lent to dealers', icon: Handshake, color: '#475069' },
  { side: 'right', label: 'Control staff access', icon: ShieldCheck, color: '#0f7b45' },
  { side: 'right', label: 'Profit on every sale', icon: ChartColumn, color: '#e11d48' },
].map((node, i) => {
  const side = node.side as 'left' | 'right'
  const y = ROWS[i % 4]!
  return { ...node, side, y, d: curve(side, y) }
})

// One line per question in the chat below, in the same order
const topics = [
  { label: 'Selling when the network is down', icon: WifiOff },
  { label: 'Cash, transfer, POS and part payments', icon: Wallet },
  { label: 'What each staff member can see', icon: UsersRound },
  { label: 'Bringing in your Excel stock', icon: FileSpreadsheet },
]

type Msg = { from: 'dealer' | 'storvv'; text: string; time: string }

const chat: Msg[] = [
  {
    from: 'dealer',
    time: '10:02',
    text: 'Good morning. I run a phone shop in Ikeja. If light and network go, can I still sell?',
  },
  {
    from: 'storvv',
    time: '10:03',
    text: 'Yes. Keep selling. Sales save on your device for up to 3 days and sync once you are back online.',
  },
  {
    from: 'dealer',
    time: '10:04',
    text: 'My customers pay cash, transfer and POS. Some pay small small.',
  },
  {
    from: 'storvv',
    time: '10:04',
    text: 'All three are recorded on each sale. Part payments too, with what each customer still owes.',
  },
  { from: 'dealer', time: '10:06', text: "And my staff? I can't be in the shop every day." },
  {
    from: 'storvv',
    time: '10:07',
    text: 'Give each person a role so they only see their own work. On Medium, the activity log shows who did what.',
  },
  { from: 'dealer', time: '10:08', text: 'All my stock is in Excel and a notebook.' },
  {
    from: 'storvv',
    time: '10:08',
    text: "Import your Excel list. Stuck? Send it here and we'll help you bring it in.",
  },
  { from: 'dealer', time: '10:09', text: 'Okay. Let me try it 👍' },
]

const askLink = storvvWhatsappLink('Hi Storvv, I have a question about my gadget store.')

/*
 * The chat plays once as it scrolls into view: each dealer message lands, Storvv "types", then
 * answers. Everything is in the page from the start for screen readers and search; this only
 * reveals it. Shown all at once for reduced motion or the site-wide pause.
 */
const askEl = ref<HTMLElement | null>(null)
const shown = ref(chat.length)
const typing = ref(false)
// Which question (0 to 3) is lit up in the chat; question k is messages 2k and 2k + 1
const active = ref<number | null>(null)
let timers: ReturnType<typeof setTimeout>[] = []
let askObserver: IntersectionObserver | null = null

function play() {
  shown.value = 0
  let at = 300
  chat.forEach((msg, i) => {
    if (msg.from === 'storvv') {
      timers.push(setTimeout(() => (typing.value = true), at))
      at += 1100
    } else {
      at += 700
    }
    timers.push(
      setTimeout(() => {
        typing.value = false
        shown.value = i + 1
      }, at)
    )
  })
}

onMounted(() => {
  if (still.value || !askEl.value || !('IntersectionObserver' in window)) return
  shown.value = 0
  askObserver = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      askObserver?.disconnect()
      play()
    },
    { threshold: 0.35 }
  )
  askObserver.observe(askEl.value)
})

watch(still, (now) => {
  if (!now) return
  timers.forEach(clearTimeout)
  timers = []
  typing.value = false
  shown.value = chat.length
})

onBeforeUnmount(() => {
  askObserver?.disconnect()
  timers.forEach(clearTimeout)
})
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
  z-index: 1;
  inset: 0;
  pointer-events: none;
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

/* Sparks run from each feature in to Storvv */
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

/* The ring closes in on the logo, with the sparks */
@keyframes mvw-ring {
  from {
    opacity: 0;
    transform: scale(1.35);
  }
  to {
    opacity: 0.9;
    transform: scale(1);
  }
}

.mv .mvw__core-gif {
  display: block;
}

/* The light GIF sits on white; multiply drops the white into the tile. Dark mode swaps in the
   GIF with a see-through background. */
.mv .mvw__core-gif--light {
  mix-blend-mode: multiply;
}

.mv .mvw__core-gif--dark,
html.dark .mv .mvw__core-gif--light {
  display: none;
}

@media (prefers-reduced-motion: no-preference) {
  html.dark .mv .mvw:not(.is-still) .mvw__core-gif--dark {
    display: block;
  }
}

.mv .mvw__core-still,
.mv .mvw.is-still .mvw__core-gif {
  display: none;
}

.mv .mvw.is-still .mvw__core-still {
  display: block;
}

@media (prefers-reduced-motion: reduce) {
  .mv .mvw__core-gif {
    display: none;
  }

  .mv .mvw__core-still {
    display: block;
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

/* ── What dealers ask: a WhatsApp chat ──────────────────────────────────── */

/* A split panel: the questions on a plain surface, the phone on its own flat stage */
.mv .mva {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  margin-top: clamp(48px, 6vw, 80px);
  overflow: hidden;
  border-radius: var(--mv-radius-xl);
  background: var(--mv-surface);
  box-shadow: 0 0 0 1px var(--mv-hair), var(--mv-shadow-2);
}

.mv .mva__copy {
  display: flex;
  flex-direction: column;
  justify-content: center;
  padding: clamp(32px, 5vw, 72px);
}

.mv .mva__title {
  max-width: 13ch;
  margin: 0;
  color: var(--mv-ink);
  font: 700 clamp(2rem, 3.6vw, 3rem) / 1.02 var(--mv-font-display);
  letter-spacing: -0.035em;
}

.mv .mva__text {
  max-width: 40ch;
  margin: 18px 0 0;
  color: var(--mv-ink-2);
  font: 400 1.0625rem / 1.6 var(--s-font-sans);
}

.mv .mva__topics {
  margin: 36px 0 0;
  padding: 0;
  border-top: 2px solid var(--mv-ink);
  list-style: none;
}

.mv .mva__topics li {
  border-bottom: 1px solid var(--mv-hair);
}

.mv .mva__topic {
  display: grid;
  grid-template-columns: 36px minmax(0, 1fr) auto;
  align-items: center;
  width: 100%;
  padding: 16px 4px 16px 0;
  border: 0;
  background: none;
  color: var(--mv-ink);
  font: 500 1rem / 1.35 var(--s-font-sans);
  text-align: left;
  cursor: default;
  transition: color 0.2s ease, padding 0.25s ease;
}

.mv .mva__topic-num {
  color: var(--mv-accent);
  font: 500 0.75rem / 1 var(--mv-font-mono);
  font-variant-numeric: tabular-nums;
}

.mv .mva__topic-icon {
  color: var(--mv-ink-3);
  transition: color 0.2s ease, transform 0.25s ease;
}

.mv .mva__topic.is-active {
  padding-left: 6px;
}

.mv .mva__topic.is-active .mva__topic-icon {
  color: #16a34a;
  transform: translateX(-4px);
}

.mv .mva__topic:focus-visible {
  outline: 2px solid var(--mv-accent);
  outline-offset: 2px;
  border-radius: 6px;
}

.mv .mva__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 14px 24px;
  margin-top: 32px;
}

.mv .mva__btn {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-height: 48px;
  padding: 0 20px;
  border-radius: 10px;
  background: #25d366;
  color: #062b16;
  font: 700 0.9375rem / 1 var(--s-font-sans);
  text-decoration: none;
  transition: background-color 0.2s ease, transform 0.2s ease;
}

.mv .mva__btn:hover {
  background: #1fbe5b;
  transform: translateY(-1px);
}

.mv .mva__btn:focus-visible {
  outline: 2px solid #3d63f2;
  outline-offset: 3px;
}

.mv .mva__note {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 22px 0 0;
  color: var(--mv-ink-3);
  font: 500 0.75rem / 1 var(--mv-font-mono);
  letter-spacing: 0.06em;
  text-transform: uppercase;
  font-variant-numeric: tabular-nums;
}

/* The stage: a flat tinted half, the phone standing in the middle of it */
.mv .mva__stage {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  margin: 0;
  padding: clamp(32px, 5vw, 64px) clamp(20px, 4vw, 56px);
  border-left: 1px solid var(--mv-hair);
  background: var(--mv-inset);
}

.mv .mva__caption {
  margin-top: 22px;
  color: var(--mv-ink-3);
  font: 500 0.75rem / 1 var(--mv-font-mono);
  letter-spacing: 0.04em;
  font-variant-numeric: tabular-nums;
}

/* The phone: a dark frame around WhatsApp's own light chat colours */
.mv .mva__phone {
  width: 100%;
  max-width: 400px;
  overflow: hidden;
  border: 10px solid #0b0f19;
  border-radius: 46px;
  background: #efeae2;
  box-shadow: 0 0 0 1px #2a3142, 0 50px 80px -40px rgb(11 26 58 / 0.45),
    0 20px 30px -22px rgb(11 26 58 / 0.3);
}

.mv .mva__status {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 40px;
  padding: 0 22px 0 26px;
  background: #ffffff;
  color: #111b21;
  font: 600 0.8125rem / 1 var(--s-font-sans);
}

.mv .mva__island {
  width: 84px;
  height: 24px;
  border-radius: 999px;
  background: #0b0f19;
}

.mv .mva__status-icons {
  display: inline-flex;
  align-items: flex-end;
  gap: 6px;
}

/* Four signal bars, then a battery */
.mv .mva__signal {
  display: inline-flex;
  align-items: flex-end;
  gap: 1.5px;
  height: 11px;
}

.mv .mva__signal i {
  width: 3px;
  border-radius: 1px;
  background: currentColor;
}

.mv .mva__signal i:nth-child(1) {
  height: 4px;
}

.mv .mva__signal i:nth-child(2) {
  height: 6px;
}

.mv .mva__signal i:nth-child(3) {
  height: 8.5px;
}

.mv .mva__signal i:nth-child(4) {
  height: 11px;
}

.mv .mva__battery {
  position: relative;
  display: inline-block;
  width: 22px;
  height: 11px;
  padding: 1.5px;
  border: 1px solid rgb(17 27 33 / 0.45);
  border-radius: 3.5px;
}

.mv .mva__battery::after {
  position: absolute;
  top: 3px;
  right: -3.5px;
  width: 1.5px;
  height: 4px;
  border-radius: 0 1px 1px 0;
  background: rgb(17 27 33 / 0.45);
  content: '';
}

.mv .mva__battery i {
  display: block;
  width: 72%;
  height: 100%;
  border-radius: 1.5px;
  background: currentColor;
}

.mv .mva__bar {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 6px 16px 12px 10px;
  background: #ffffff;
  border-bottom: 1px solid #e9edef;
  color: #111b21;
}

.mv .mva__avatar {
  width: 36px;
  height: 36px;
  padding: 7px;
  border-radius: 50%;
  background: #eef2ff;
}

.mv .mva__who {
  display: grid;
  gap: 1px;
  font: 400 0.75rem / 1.2 var(--s-font-sans);
  color: #667781;
}

.mv .mva__who b {
  color: #111b21;
  font-size: 0.9375rem;
  font-weight: 600;
}

/* The whole conversation shows; no fixed height, nothing scrolled out of view */
.mv .mva__thread {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin: 0;
  padding: 14px 12px 16px;
  list-style: none;
  background-image: radial-gradient(rgb(17 27 33 / 0.05) 1px, transparent 1px);
  background-size: 18px 18px;
}

.mv .mva__day {
  align-self: center;
  margin-bottom: 4px;
}

.mv .mva__day span {
  display: inline-block;
  padding: 5px 12px;
  border-radius: 8px;
  background: #ffffff;
  color: #54656f;
  font: 500 0.6875rem / 1 var(--s-font-sans);
  box-shadow: 0 1px 1px rgb(11 20 26 / 0.08);
}

.mv .mva__msg {
  position: relative;
  max-width: 84%;
  padding: 7px 10px 8px;
  border-radius: 10px;
  color: #111b21;
  font: 400 0.84375rem / 1.4 var(--s-font-sans);
  box-shadow: 0 1px 1px rgb(11 20 26 / 0.13);
  transition: opacity 0.25s ease, box-shadow 0.25s ease;
}

/* The dealer is the one asking, so they are the green, right-hand bubble */
.mv .mva__msg--dealer {
  align-self: flex-end;
  border-top-right-radius: 3px;
  background: #d9fdd3;
}

.mv .mva__msg--storvv {
  align-self: flex-start;
  border-top-left-radius: 3px;
  background: #ffffff;
}

.mv .mva__time {
  display: inline-flex;
  float: right;
  align-items: center;
  gap: 3px;
  margin: 6px 0 -4px 10px;
  color: #667781;
  font-size: 0.6875rem;
}

.mv .mva__time svg {
  color: #53bdeb;
}

/* Pointing at a question dims the rest of the chat */
.mv .mva.has-active .mva__msg {
  opacity: 0.32;
}

.mv .mva.has-active .mva__msg.is-active {
  opacity: 1;
  box-shadow: 0 1px 1px rgb(11 20 26 / 0.13), 0 0 0 2px #25d366;
}

/* Messages not yet landed keep their space, so the phone never grows while the chat plays */
.mv .mva:not(.is-still) .mva__msg:not(.is-shown) {
  visibility: hidden;
}

.mv .mva__typing {
  position: absolute;
  top: 0;
  left: 0;
  display: inline-flex;
  gap: 4px;
  padding: 12px 14px;
  border-radius: 10px;
  border-top-left-radius: 3px;
  background: #ffffff;
  box-shadow: 0 1px 1px rgb(11 20 26 / 0.13);
  visibility: visible;
}

.mv .mva__typing i {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: #8696a0;
  animation: mva-dot 1s ease-in-out infinite;
}

.mv .mva__typing i:nth-child(2) {
  animation-delay: 0.15s;
}

.mv .mva__typing i:nth-child(3) {
  animation-delay: 0.3s;
}

@keyframes mva-dot {
  0%,
  60%,
  100% {
    opacity: 0.35;
    transform: none;
  }
  30% {
    opacity: 1;
    transform: translateY(-3px);
  }
}

.mv .mva__input {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 12px 18px;
}

.mv .mva__input > span:first-child {
  flex: 1;
  padding: 11px 16px;
  border-radius: 999px;
  background: #ffffff;
  color: #8696a0;
  font: 400 0.875rem / 1 var(--s-font-sans);
}

.mv .mva__send {
  display: grid;
  width: 40px;
  height: 40px;
  place-items: center;
  border-radius: 50%;
  background: #00a884;
  color: #ffffff;
}

@media (prefers-reduced-motion: no-preference) {
  .mv .mva:not(.is-still) .mva__msg.is-shown,
  .mv .mva__typing {
    animation: mva-in 0.3s cubic-bezier(0.2, 0.9, 0.3, 1.2) both;
  }
}

@keyframes mva-in {
  from {
    opacity: 0;
    transform: translateY(8px) scale(0.97);
  }
}

/* Dark mode: WhatsApp's own dark chat */
html.dark .mv .mva__topic.is-active .mva__topic-icon {
  color: #4ade80;
}

html.dark .mv .mva__phone {
  border-color: #05070c;
  background: #0b141a;
  box-shadow: 0 0 0 1px #2a3560, 0 40px 70px -40px rgb(0 0 0 / 0.8);
}

html.dark .mv .mva__status,
html.dark .mv .mva__bar {
  border-bottom-color: #222d34;
  background: #202c33;
  color: #e9edef;
}

html.dark .mv .mva__island {
  background: #05070c;
}

html.dark .mv .mva__battery {
  border-color: rgb(233 237 239 / 0.5);
}

html.dark .mv .mva__battery::after {
  background: rgb(233 237 239 / 0.5);
}

html.dark .mv .mva__who b {
  color: #e9edef;
}

html.dark .mv .mva__who {
  color: #8696a0;
}

html.dark .mv .mva__thread {
  background-image: radial-gradient(rgb(255 255 255 / 0.04) 1px, transparent 1px);
}

html.dark .mv .mva__day span,
html.dark .mv .mva__msg--storvv,
html.dark .mv .mva__typing {
  background: #202c33;
  color: #e9edef;
}

html.dark .mv .mva__msg--dealer {
  background: #005c4b;
  color: #e9edef;
}

html.dark .mv .mva__time {
  color: rgb(233 237 239 / 0.6);
}

html.dark .mv .mva__input > span:first-child {
  background: #2a3942;
  color: #8696a0;
}

@media (max-width: 899px) {
  .mv .mva {
    grid-template-columns: 1fr;
  }

  .mv .mva__title {
    max-width: none;
  }

  .mv .mva__stage {
    border-top: 1px solid var(--mv-hair);
    border-left: 0;
  }
}

@media (max-width: 479px) {
  .mv .mva {
    border-radius: 20px;
  }

  .mv .mva__copy {
    padding: 28px 20px 32px;
  }

  .mv .mva__stage {
    padding: 28px 12px;
  }

  .mv .mva__phone {
    border-width: 7px;
    border-radius: 36px;
  }

  .mv .mva__msg {
    max-width: 88%;
  }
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
}
</style>
