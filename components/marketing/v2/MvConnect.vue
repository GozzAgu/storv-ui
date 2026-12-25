<template>
  <section class="mv-section mvw" :class="{ 'is-still': still }" aria-labelledby="mvw-title">
    <div class="mk-container">
      <div class="mvw__head">
        <h2 id="mvw-title" class="mv-h2">One app instead of <MvMark>ten notebooks.</MvMark></h2>
        <p class="mv-lede">
          Everything your shop juggles today, brought together in one connected system. Flip the
          switch to see what Storvv replaces.
        </p>
      </div>

      <!-- The apps: what Storvv does, one tile each. The hand-written notes are what a shop
           uses for it without Storvv; the switch shows or hides them. Every tile is in the app. -->
      <div class="mvh" :class="{ 'is-imagining': imagine, 'is-in': hubIn }">
        <!-- A badge above the tiles says it's all one system; without Storvv it counts the
             separate tools instead. -->
        <div class="mvh__system">
          <p class="mvh__badge" aria-live="polite">
            <img src="/brand/storvv-symbol-small.svg" alt="" width="22" height="22" />
            <span v-if="!imagine">All in <b>one Storvv system</b></span>
            <span v-else
              ><b>{{ apps.length }} separate</b> things to juggle</span
            >
          </p>
          <ul ref="hubEl" class="mvh__grid" aria-label="What Storvv handles">
            <li
              v-for="(app, i) in apps"
              :key="app.label"
              class="mvh__app"
              :style="{ '--c1': app.c1, '--c2': app.c2, '--i': i }"
            >
              <span class="mvh__tile" aria-hidden="true">
                <span class="mvh__blob" />
                <component :is="app.icon" class="mvh__glyph" :size="44" :stroke-width="2" />
              </span>
              <span class="mvh__label">{{ app.label }}</span>
              <span class="mvh__note" :class="`is-${app.at}`" :aria-hidden="!imagine">
                <span class="ds-sr-only">Instead of </span>{{ app.note }}
                <svg class="mvh__arrow" viewBox="0 0 40 40" aria-hidden="true" focusable="false">
                  <path pathLength="1" d="M4 5C18 6 31 15 33 33" />
                  <path pathLength="1" d="M25 28l8 7 4-10" />
                </svg>
              </span>
            </li>
          </ul>
          <p class="mvh__together">
            <span v-if="!imagine">
              One login, one stock count, one set of books. Even the day's cash-up, stocktake and
              debtors book read from the same sales, so every sale, debt and branch updates the rest.
            </span>
            <span v-else>Nothing talks to anything else. You keep it all in sync, by hand.</span>
          </p>
        </div>

        <div class="mvh__foot">
          <button
            type="button"
            role="switch"
            class="mvh__switch"
            :aria-checked="imagine"
            @click="imagine = !imagine"
          >
            <span class="mvh__spark" aria-hidden="true"><i /><i /><i /></span>
            <span class="mvh__track" aria-hidden="true"><span /></span>
            Imagine without Storvv
          </button>
          <NuxtLink to="/features" class="mv-link mvh__all">
            See every feature
            <ArrowRight :size="16" :stroke-width="2" aria-hidden="true" />
          </NuxtLink>
        </div>
      </div>

      <!-- The questions every dealer asks before switching, as the chat they come in on.
           Every answer is something the app does today (offline sales: utils/sales-outbox.ts). -->
      <div
        ref="askEl"
        class="mva"
        :class="{ 'is-still': still, 'has-active': active !== null && shown === chat.length }"
      >
        <div class="mva__copy">
          <p class="mva__eyebrow">Before you switch</p>
          <h3 class="mva__title mv-mark-host">What shop owners <MvMark>ask us first.</MvMark></h3>
          <p class="mva__text">Tap a question for our answer, just like on WhatsApp.</p>

          <!-- One row per question in the chat; hovering or focusing one lights up that exchange -->
          <ol class="mva__topics" aria-label="Asked most">
            <li v-for="(topic, k) in topics" :key="topic.label">
              <button
                type="button"
                class="mva__topic"
                :class="{ 'is-active': active === k }"
                :aria-expanded="active === k"
                @click="active = active === k ? null : k"
              >
                <span class="mva__topic-icon-wrap" aria-hidden="true">
                  <component :is="topic.icon" :size="18" :stroke-width="1.9" />
                </span>
                <span>{{ topic.label }}</span>
                <Plus class="mva__topic-plus" :size="18" :stroke-width="2" aria-hidden="true" />
              </button>
              <!-- The answer from the chat, opened under its question -->
              <div class="mva__answer" :class="{ 'is-open': active === k }">
                <p>{{ chat[k * 2 + 1]!.text }}</p>
              </div>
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

            <ol
              ref="threadEl"
              class="mva__thread"
              aria-label="Questions shop owners ask, with Storvv's answers"
            >
              <li class="mva__day" aria-hidden="true"><span>Today</span></li>
              <li
                v-for="(msg, i) in chat"
                :key="i"
                class="mva__msg"
                :class="[
                  `mva__msg--${msg.from}`,
                  {
                    'is-shown': i < shown,
                    'is-next': typing && i === shown,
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
        </figure>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import '@fontsource-variable/caveat'
import MvMark from '~/components/marketing/v2/MvMark.vue'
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
  Plus,
  Repeat,
  ScanBarcode,
  SendHorizontal,
  Store,
  Package,
  Users,
  ArrowLeftRight,
  ShieldCheck,
  UsersRound,
  WifiOff,
  Wallet,
} from '~/icons'
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useMarketingMotion } from '~/composables/useMarketingMotion'
import { storvvWhatsappLink } from '~/utils/storvv-whatsapp'

const { still } = useMarketingMotion()

/*
 * One tile per thing Storvv does today. `note` is what a shop uses for it without Storvv;
 * `at` is where that note sits around the tile (top row above it, bottom row below it).
 */
const apps = [
  {
    label: 'Point of sale',
    icon: Store,
    c1: '#3d63f2',
    c2: '#a5b8ff',
    note: 'Receipt booklet',
    at: 'tl',
  },
  {
    label: 'Inventory',
    icon: Package,
    c1: '#ea580c',
    c2: '#fed7aa',
    note: 'Counting shelves',
    at: 'tl',
  },
  {
    label: 'IMEI & serials',
    icon: ScanBarcode,
    c1: '#7c3aed',
    c2: '#ddd6fe',
    note: 'Marker on the box',
    at: 'tl',
  },
  {
    label: 'Offline sales',
    icon: WifiOff,
    c1: '#0891b2',
    c2: '#a5f3fc',
    note: 'Pen and paper',
    at: 'tr',
  },
  { label: 'Payments', icon: Banknote, c1: '#16a34a', c2: '#bbf7d0', note: 'Calculator', at: 'tr' },
  {
    label: 'Debts',
    icon: HandCoins,
    c1: '#e11d48',
    c2: '#fecdd3',
    note: 'The debt book',
    at: 'tr',
  },
  {
    label: 'Trade-ins',
    icon: Repeat,
    c1: '#0d9488',
    c2: '#99f6e4',
    note: 'Maths in your head',
    at: 'bl',
  },
  {
    label: 'Stock lent out',
    icon: Handshake,
    c1: '#a16207',
    c2: '#fde68a',
    note: 'Phone calls',
    at: 'bl',
  },
  {
    label: 'Branches',
    icon: ArrowLeftRight,
    c1: '#2563eb',
    c2: '#bfdbfe',
    note: 'Driving between shops',
    at: 'bl',
  },
  {
    label: 'Staff roles',
    icon: ShieldCheck,
    c1: '#0f7b45',
    c2: '#bbf7d0',
    note: 'Hoping for the best',
    at: 'br',
  },
  {
    label: 'Customers',
    icon: Users,
    c1: '#db2777',
    c2: '#fbcfe8',
    note: 'Contacts in your phone',
    at: 'br',
  },
  {
    label: 'Reports',
    icon: ChartColumn,
    c1: '#4f46e5',
    c2: '#c7d2fe',
    note: 'Excel at midnight',
    at: 'br',
  },
]

/* Notes stay hidden until the switch is turned on; arrows draw in once the grid is in view */
const imagine = ref(false)
const hubEl = ref<HTMLElement | null>(null)
const hubIn = ref(false)
let hubObserver: IntersectionObserver | null = null

// One line per question in the chat below, in the same order
const topics = [
  { label: 'Can I sell when the network is down?', icon: WifiOff },
  { label: 'Can customers pay by cash, transfer, POS or bit by bit?', icon: Wallet },
  { label: 'Can I control what my staff see?', icon: UsersRound },
  { label: 'Can I bring in my stock from Excel?', icon: FileSpreadsheet },
]

type Msg = { from: 'dealer' | 'storvv'; text: string; time: string }

const chat: Msg[] = [
  {
    from: 'dealer',
    time: '10:02',
    text: 'Good morning. I run a shop in Ikeja. If light and network go, can I still sell?',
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

const askLink = storvvWhatsappLink('Hi Storvv, I have a question about my store.')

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
  if (still.value || !hubEl.value || !('IntersectionObserver' in window)) hubIn.value = true
  else {
    hubObserver = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return
        hubObserver?.disconnect()
        hubIn.value = true
      },
      { threshold: 0.3 }
    )
    hubObserver.observe(hubEl.value)
  }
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

/*
 * The chat window has a fixed height: it follows the newest message while it plays, and
 * scrolls to the exchange of the question that is open.
 */
const threadEl = ref<HTMLElement | null>(null)

function scrollThread(to: number) {
  const el = threadEl.value
  if (!el) return
  el.scrollTo({ top: to, behavior: still.value ? 'auto' : 'smooth' })
}

watch(shown, async () => {
  if (active.value !== null) return
  await nextTick()
  if (threadEl.value) scrollThread(threadEl.value.scrollHeight)
})

watch(active, async (k) => {
  await nextTick()
  const el = threadEl.value
  if (!el || k === null) return
  const msg = el.querySelectorAll<HTMLElement>('.mva__msg')[k * 2]
  if (msg) scrollThread(msg.offsetTop - 12)
})

onBeforeUnmount(() => {
  hubObserver?.disconnect()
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

/* ── Apps: one tile per feature, with hand-written notes of what it replaces ─ */

.mv .mvh {
  --hand: 'Caveat Variable', 'Noteworthy', 'Bradley Hand', 'Segoe Print', 'Ink Free',
    'Comic Sans MS', cursive;
  --note: #6b3f6b;
  position: relative;
  isolation: isolate;
  margin-top: clamp(40px, 6vw, 72px);
  padding: clamp(56px, 7vw, 96px) 0 clamp(40px, 5vw, 64px);
}

/* A full-width grey band with a gently curved top, setting the apps apart from the page */
.mv .mvh::before {
  position: absolute;
  z-index: -1;
  top: 0;
  bottom: 0;
  left: calc(50% - 50vw);
  width: 100vw;
  border-radius: 50% 50% 0 0 / clamp(48px, 9vw, 140px) clamp(48px, 9vw, 140px) 0 0;
  background: var(--mv-band-grey);
  content: '';
}

.mv .mvw {
  overflow-x: clip;
}

.mv .mvh__grid {
  display: grid;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  row-gap: 64px;
  margin: 0 auto;
  max-width: 1040px;
  padding: 8px 0;
  list-style: none;
  transition: padding 0.35s ease;
}

.mv .mvh.is-imagining .mvh__grid {
  padding: 72px 0 104px;
}

.mv .mvh__app {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 14px;
}

/* The tile: a white square with a two-tone glyph, like an app icon */
.mv .mvh__tile {
  position: relative;
  display: grid;
  place-items: center;
  width: 104px;
  height: 104px;
  overflow: hidden;
  border-radius: 24px;
  background: var(--mv-surface);
  box-shadow: 0 0 0 1px var(--mv-hair), 0 14px 28px -18px rgb(11 18 32 / 0.3);
  transition: transform 0.4s cubic-bezier(0.3, 1.5, 0.5, 1);
}

.mv .mvh__blob {
  position: absolute;
  right: 16px;
  bottom: 16px;
  width: 46px;
  height: 46px;
  border-radius: 14px 50% 50% 50%;
  background: var(--c2);
  opacity: 0.85;
}

.mv .mvh__glyph {
  position: relative;
  color: var(--c1);
}

@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .mv .mvh__app:hover .mvh__tile {
    transform: translateY(-5px) rotate(-3deg);
  }
}

.mv .mvh__label {
  color: var(--mv-ink);
  font: 600 0.9375rem / 1.2 var(--s-font-sans);
  text-align: center;
}

/* The note, in hand-writing, with a drawn arrow pointing at the tile */
.mv .mvh__note {
  position: absolute;
  width: max-content;
  max-width: 160px;
  color: var(--note);
  font: 500 1.5rem / 1 var(--hand);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.35s ease, translate 0.35s ease;
  translate: 0 6px;
}

.mv .mvh.is-imagining .mvh__note {
  opacity: 1;
  translate: 0 0;
  transition-delay: calc(var(--i) * 40ms);
}

.mv .mvh__note.is-tl,
.mv .mvh__note.is-tr {
  bottom: calc(100% + 34px);
}

.mv .mvh__note.is-bl,
.mv .mvh__note.is-br {
  top: calc(100% + 30px);
}

.mv .mvh__note.is-tl,
.mv .mvh__note.is-bl {
  right: 62%;
  text-align: right;
  rotate: -4deg;
}

.mv .mvh__note.is-tr,
.mv .mvh__note.is-br {
  left: 62%;
  rotate: 3deg;
}

.mv .mvh__arrow {
  position: absolute;
  width: 36px;
  height: 36px;
  fill: none;
  stroke: var(--note);
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.mv .mvh__note.is-tl .mvh__arrow {
  top: calc(100% - 2px);
  right: -30px;
}

.mv .mvh__note.is-tr .mvh__arrow {
  top: calc(100% - 2px);
  left: -30px;
  transform: scaleX(-1);
}

.mv .mvh__note.is-bl .mvh__arrow {
  bottom: calc(100% - 2px);
  right: -30px;
  transform: scaleY(-1);
}

.mv .mvh__note.is-br .mvh__arrow {
  bottom: calc(100% - 2px);
  left: -30px;
  transform: scale(-1, -1);
}

/* The arrows draw themselves in once the grid is on screen */
.mv .mvh__arrow path {
  stroke-dasharray: 1;
  stroke-dashoffset: 1;
  transition: stroke-dashoffset 0.6s ease;
}

.mv .mvh.is-in.is-imagining .mvh__arrow path {
  stroke-dashoffset: 0;
  transition-delay: calc(0.2s + var(--i) * 70ms);
}

/* The system: no box around the tiles, just a badge above them and a line under them */
.mv .mvh__system {
  display: flex;
  flex-direction: column;
  align-items: center;
  margin: 0 auto 40px;
}

.mv .mvh__system > .mvh__grid {
  width: 100%;
}

.mv .mvh__badge {
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  margin: 0;
  padding: 9px 18px 9px 10px;
  border-radius: 999px;
  background: var(--mv-surface);
  box-shadow: 0 0 0 1px var(--mv-hair), 0 10px 24px -14px rgb(11 18 32 / 0.35);
  color: var(--mv-ink-2);
  font: 500 0.9375rem / 1.2 var(--s-font-sans);
  white-space: nowrap;
}

.mv .mvh__badge b {
  color: var(--mv-ink);
  font-weight: 650;
}

.mv .mvh__together {
  max-width: 560px;
  margin: 0 auto;
  color: var(--mv-ink-2);
  font: 500 0.9375rem / 1.5 var(--s-font-sans);
  text-align: center;
  text-wrap: balance;
}

.mv .mvh.is-imagining .mvh__badge {
  color: var(--mv-ink-2);
}

/* The switch and the link under the grid */
.mv .mvh__foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 16px 32px;
  max-width: 1040px;
  margin: 0 auto;
}

.mv .mvh__switch {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 14px;
  padding: 6px 0;
  border: 0;
  background: none;
  color: var(--mv-ink-2);
  font: 500 1.0625rem / 1 var(--s-font-sans);
  cursor: pointer;
}

.mv .mvh__track {
  position: relative;
  width: 60px;
  height: 34px;
  border-radius: 999px;
  background: var(--mv-line);
  box-shadow: inset 0 1px 3px rgb(11 18 32 / 0.15);
  transition: background-color 0.25s ease;
}

.mv .mvh__track span {
  position: absolute;
  top: 4px;
  left: 4px;
  width: 26px;
  height: 26px;
  border-radius: 999px;
  background: #ffffff;
  box-shadow: 0 2px 6px rgb(11 18 32 / 0.25);
  transition: transform 0.3s cubic-bezier(0.3, 1.5, 0.5, 1);
}

.mv .mvh__switch[aria-checked='true'] .mvh__track {
  background: var(--mv-accent);
}

.mv .mvh__switch[aria-checked='true'] .mvh__track span {
  transform: translateX(26px);
}

.mv .mvh__switch:focus-visible {
  outline: 2px solid var(--mv-accent);
  outline-offset: 4px;
  border-radius: 999px;
}

/* Three little sparks by the switch, like a doodle */
.mv .mvh__spark {
  position: absolute;
  top: -14px;
  left: -22px;
  width: 26px;
  height: 26px;
}

.mv .mvh__spark i {
  position: absolute;
  width: 3px;
  height: 11px;
  border-radius: 2px;
  background: var(--mv-marker);
  transform-origin: 50% 100%;
}

.mv .mvh__spark i:nth-child(1) {
  top: 14px;
  left: 0;
  rotate: -70deg;
}

.mv .mvh__spark i:nth-child(2) {
  top: 4px;
  left: 9px;
  rotate: -25deg;
}

.mv .mvh__spark i:nth-child(3) {
  top: 2px;
  left: 20px;
  rotate: 15deg;
}

.mv .mvh__all {
  font-size: 1.0625rem;
}

/* Narrower screens: the notes sit quietly under each label, no arrows */
@media (max-width: 1099px) {
  .mv .mvh__grid {
    grid-template-columns: repeat(4, minmax(0, 1fr));
    row-gap: 32px;
    padding: 24px 0 40px;
  }

  .mv .mvh.is-imagining .mvh__note {
    position: static;
    width: auto;
    max-width: 100%;
    margin-top: -6px;
    text-align: center;
    rotate: -2deg;
    font-size: 1.3125rem;
  }

  .mv .mvh__note.is-tl,
  .mv .mvh__note.is-tr,
  .mv .mvh__note.is-bl,
  .mv .mvh__note.is-br {
    text-align: center;
  }

  .mv .mvh__arrow {
    display: none;
  }
}

@media (max-width: 599px) {
  .mv .mvh__grid {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    column-gap: 8px;
  }

  .mv .mvh__badge {
    font-size: 0.8125rem;
  }

  .mv .mvh__tile {
    width: 76px;
    height: 76px;
    border-radius: 20px;
  }

  .mv .mvh__glyph {
    width: 32px;
    height: 32px;
  }

  .mv .mvh__blob {
    right: 11px;
    bottom: 11px;
    width: 34px;
    height: 34px;
  }

  .mv .mvh__label {
    font-size: 0.8125rem;
  }

  .mv .mvh__note {
    font-size: 1.125rem;
  }

  .mv .mvh__foot {
    justify-content: center;
  }
}

@media (prefers-reduced-motion: reduce) {
  .mv .mvh__note,
  .mv .mvh__arrow path,
  .mv .mvh__grid {
    transition: none;
  }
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
  padding: clamp(28px, 4vw, 56px);
}

.mv .mva__eyebrow {
  margin: 0 0 12px;
  color: var(--mv-accent);
  font: 600 0.8125rem / 1 var(--s-font-sans);
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.mv .mva__title {
  max-width: 14ch;
  margin: 0;
  color: var(--mv-ink);
  font: 700 clamp(2rem, 3.2vw, 2.75rem) / 1.05 var(--mv-font-display);
  letter-spacing: -0.035em;
}

.mv .mva__text {
  max-width: 40ch;
  margin: 14px 0 0;
  color: var(--mv-ink-2);
  font: 400 1.0625rem / 1.6 var(--s-font-sans);
}

.mv .mva__topics {
  display: grid;
  gap: 10px;
  margin: 24px 0 0;
  padding: 0;
  list-style: none;
}

.mv .mva__topics li {
  overflow: hidden;
  border-radius: 14px;
  background: var(--mv-surface);
  box-shadow: 0 0 0 1px var(--mv-line);
  transition: box-shadow 0.25s ease;
}

.mv .mva__topics li:has(.is-active) {
  box-shadow: 0 0 0 1.5px var(--mv-accent), 0 16px 32px -20px rgb(61 99 242 / 0.45);
}

.mv .mva__topic {
  display: grid;
  grid-template-columns: 36px minmax(0, 1fr) auto;
  gap: 14px;
  align-items: center;
  width: 100%;
  padding: 14px 16px;
  border: 0;
  background: none;
  color: var(--mv-ink);
  font: 600 0.9844rem / 1.35 var(--s-font-sans);
  text-align: left;
  cursor: pointer;
}

.mv .mva__topic-icon-wrap {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 10px;
  background: color-mix(in srgb, var(--mv-accent) 10%, transparent);
  color: var(--mv-accent);
}

.mv .mva__topic-plus {
  color: var(--mv-ink-3);
  transition: transform 0.25s ease, color 0.2s ease;
}

.mv .mva__topic.is-active .mva__topic-plus {
  color: var(--mv-accent);
  transform: rotate(45deg);
}

.mv .mva__topic:focus-visible {
  outline: 2px solid var(--mv-accent);
  outline-offset: -2px;
  border-radius: 14px;
}

/* The answer slides open under its question */
.mv .mva__answer {
  display: grid;
  grid-template-rows: 0fr;
  transition: grid-template-rows 0.3s ease;
}

.mv .mva__answer.is-open {
  grid-template-rows: 1fr;
}

.mv .mva__answer p {
  min-height: 0;
  margin: 0;
  overflow: hidden;
  padding: 0 16px 0 66px;
  color: var(--mv-ink-2);
  font: 400 0.9375rem / 1.55 var(--s-font-sans);
}

.mv .mva__answer.is-open p {
  padding-bottom: 16px;
}

.mv .mva__actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 14px 24px;
  margin-top: 24px;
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

/* The stage: a flat tinted half, the phone standing in the middle of it */
.mv .mva__stage {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  margin: 0;
  padding: clamp(24px, 3vw, 40px) clamp(20px, 4vw, 56px);
  border-left: 1px solid var(--mv-hair);
  background: var(--mv-inset);
}

/* The phone: a dark frame around WhatsApp's own light chat colours */
.mv .mva__phone {
  width: 100%;
  max-width: 360px;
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
  position: relative;
  height: 380px;
  padding: 14px 12px 16px;
  overflow-y: auto;
  overscroll-behavior: contain;
  scrollbar-width: none;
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

/* Messages not yet landed are left out; the one Storvv is typing keeps its space for the dots */
.mv .mva:not(.is-still) .mva__msg:not(.is-shown) {
  visibility: hidden;
}

.mv .mva:not(.is-still) .mva__msg:not(.is-shown):not(.is-next) {
  display: none;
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
</style>
