<template>
  <section class="mv-section mvb" aria-labelledby="mvb-title">
    <div class="mk-container mvb__grid">
      <div class="mvb__copy">
        <p class="mv-eyebrow">Branches</p>
        <h2 id="mvb-title" class="mvb__h2">
          Stock moves between branches.
          <span class="mvb__accent">Every move is confirmed.</span>
        </h2>
        <p class="mv-lede">
          Send stock from one shop to another in a few taps. The receiving branch confirms what
          arrived, so the count is right in both places.
        </p>
        <ol class="mvb__how">
          <li><span>1</span> Pick the two branches on the map</li>
          <li><span>2</span> Choose what to send, then send it</li>
          <li><span>3</span> Confirm it at the other end</li>
        </ol>
        <p class="mvb__plan">Transfers come with the Medium and Enterprise plans.</p>
        <NuxtLink to="/features?area=inventory#explore" class="mv-link">
          See inventory features
          <ArrowRight :size="16" :stroke-width="2" aria-hidden="true" />
        </NuxtLink>
      </div>

      <!-- A working sample: send stock between three branches and confirm it on arrival -->
      <div class="mvb__card" role="group" aria-label="Try a transfer between sample branches">
        <div class="mvb__top">
          <p class="mvb__tag">
            <span class="mvb__live" aria-hidden="true" />
            Try it · sample shop
          </p>
          <button type="button" class="mvb__reset" @click="reset">
            <RotateCcw :size="14" :stroke-width="2" aria-hidden="true" />
            Reset
          </button>
        </div>

        <div class="mvb__map">
          <svg class="mvb__svg" :viewBox="`0 0 ${W} ${H}`" aria-hidden="true" focusable="false">
            <path
              v-for="route in routes"
              :key="route.id"
              :ref="(el) => setRouteEl(route.id, el)"
              :d="route.d"
              class="mvb__route"
              :class="{
                'is-active': activeRoutes.has(route.id),
                'is-picked': pickedRoute === route.id,
              }"
            />
            <g
              v-for="parcel in parcels"
              :key="parcel.id"
              class="mvb__parcel"
              :transform="`translate(${parcel.x} ${parcel.y})`"
            >
              <circle r="14" class="mvb__parcel-glow" />
              <circle r="5" class="mvb__parcel-dot" />
            </g>
          </svg>

          <div
            v-for="branch in branches"
            :key="branch.id"
            class="mvb__node"
            :class="{
              'is-from': from === branch.id,
              'is-to': to === branch.id,
              'is-bump': bumped === branch.id,
            }"
            :style="{ left: `${(branch.x / W) * 100}%`, top: `${(branch.y / H) * 100}%` }"
          >
            <button
              type="button"
              class="mvb__branch"
              :aria-pressed="from === branch.id || to === branch.id"
              :aria-label="branchLabel(branch.id)"
              @click="pick(branch.id)"
            >
              <StorvvIcon name="store" :size="22" class="mvb__branch-icon" />
              <span class="mvb__branch-text">
                <span class="mvb__branch-name">{{ branch.name }}</span>
                <span class="mvb__branch-meta">{{ branch.items }} items</span>
              </span>
              <span v-if="from === branch.id" class="mvb__role">From</span>
              <span v-else-if="to === branch.id" class="mvb__role mvb__role--to">To</span>
            </button>
            <button
              v-if="awaiting(branch.id)"
              type="button"
              class="mvb__confirm"
              @click="confirm(awaiting(branch.id)!.id)"
            >
              <Check :size="14" :stroke-width="2.5" aria-hidden="true" />
              Confirm arrival
            </button>
          </div>
        </div>

        <!-- Compose a transfer -->
        <div class="mvb__compose">
          <div class="mvb__route-pick">
            <span class="mvb__chip">{{ nameOf(from) }}</span>
            <ArrowRight :size="16" :stroke-width="2" aria-hidden="true" />
            <span class="mvb__chip mvb__chip--to">{{ to ? nameOf(to) : 'Pick a branch' }}</span>
          </div>
          <div class="mvb__items" role="radiogroup" aria-label="What to send">
            <button
              v-for="option in OPTIONS"
              :key="option.id"
              type="button"
              role="radio"
              class="mvb__item"
              :aria-checked="item === option.id"
              @click="item = option.id"
            >
              {{ option.qty }} {{ option.label }}
            </button>
          </div>
          <button type="button" class="mvb__send" :disabled="!canSend" @click="send">
            <Send :size="16" :stroke-width="2" aria-hidden="true" />
            Send
          </button>
        </div>
        <p v-if="hint" class="mvb__hint">{{ hint }}</p>

        <!-- The transfer log, newest first -->
        <ul class="mvb__log" aria-label="Transfers">
          <li v-for="move in log" :key="move.id" class="mvb__move" :class="`is-${move.state}`">
            <span class="mvb__move-route">
              {{ nameOf(move.from) }}
              <ArrowRight :size="14" :stroke-width="2" aria-label="to" />
              {{ nameOf(move.to) }}
            </span>
            <span class="mvb__move-items">{{ move.qty }} {{ move.label }}</span>
            <span class="mvb__status">{{ STATUS[move.state] }}</span>
          </li>
        </ul>
        <p class="ds-sr-only" aria-live="polite">{{ announcement }}</p>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref } from 'vue'
import { ArrowRight, Check, RotateCcw, Send } from '~/icons'
import StorvvIcon from '~/components/brand/StorvvIcon.vue'
import { useMarketingMotion } from '~/composables/useMarketingMotion'

type BranchId = 'ikeja' | 'lekki' | 'abuja'
type State = 'moving' | 'arrived' | 'done'

interface Move {
  id: number
  from: BranchId
  to: BranchId
  qty: number
  label: string
  state: State
}

const W = 640
const H = 300

const START: Record<BranchId, number> = { ikeja: 214, lekki: 168, abuja: 96 }

const branches = reactive([
  { id: 'ikeja' as BranchId, name: 'Ikeja', items: START.ikeja, x: 120, y: 214 },
  { id: 'lekki' as BranchId, name: 'Lekki', items: START.lekki, x: 320, y: 64 },
  { id: 'abuja' as BranchId, name: 'Abuja', items: START.abuja, x: 520, y: 214 },
])

const byId = (id: BranchId) => branches.find((branch) => branch.id === id)!
const nameOf = (id: BranchId | null) => (id ? byId(id).name : '')

/* One curved route per pair of branches; a transfer the other way runs it backwards */
const routes = [
  { id: 'ikeja-lekki', a: 'ikeja', b: 'lekki', d: 'M120 214 Q160 64 320 64' },
  { id: 'lekki-abuja', a: 'lekki', b: 'abuja', d: 'M320 64 Q480 64 520 214' },
  { id: 'abuja-ikeja', a: 'abuja', b: 'ikeja', d: `M520 214 Q${W / 2} 340 120 214` },
] as const

function routeFor(a: BranchId, b: BranchId) {
  const route = routes.find((r) => (r.a === a && r.b === b) || (r.a === b && r.b === a))!
  return { id: route.id, reverse: route.a !== a }
}

const routeEls = new Map<string, SVGPathElement>()
function setRouteEl(id: string, el: unknown) {
  if (el) routeEls.set(id, el as SVGPathElement)
}

const OPTIONS = [
  { id: 'phones', qty: 12, label: 'phones' },
  { id: 'laptops', qty: 6, label: 'laptops' },
  { id: 'chargers', qty: 20, label: 'chargers' },
] as const

const STATUS: Record<State, string> = {
  moving: 'On the way',
  arrived: 'Arrived',
  done: 'Confirmed',
}

const from = ref<BranchId>('ikeja')
const to = ref<BranchId | null>('lekki')
const item = ref<(typeof OPTIONS)[number]['id']>('phones')
const hint = ref('')
const announcement = ref('')
const bumped = ref<BranchId | null>(null)

let nextId = 3
const seed = (): Move[] => [
  { id: 2, from: 'lekki', to: 'abuja', qty: 6, label: 'laptops', state: 'arrived' },
  { id: 1, from: 'abuja', to: 'ikeja', qty: 20, label: 'chargers', state: 'done' },
]
const log = ref<Move[]>(seed())

/* Parcels in flight, positioned along their route each frame */
const parcels = ref<{ id: number; x: number; y: number }[]>([])
const activeRoutes = computed(
  () =>
    new Set<string>(
      log.value.filter((m) => m.state === 'moving').map((m) => routeFor(m.from, m.to).id)
    )
)
const pickedRoute = computed(() => (to.value ? routeFor(from.value, to.value).id : null))

const option = computed(() => OPTIONS.find((o) => o.id === item.value)!)
const canSend = computed(() => !!to.value && to.value !== from.value)

const awaiting = (id: BranchId) => log.value.find((m) => m.to === id && m.state === 'arrived')

function branchLabel(id: BranchId) {
  const branch = byId(id)
  const role = from.value === id ? ', sending from here' : to.value === id ? ', sending here' : ''
  return `${branch.name}, ${branch.items} items${role}`
}

/* First tap sets where stock leaves from, the next where it goes; tapping again starts over */
function pick(id: BranchId) {
  hint.value = ''
  if (to.value || id === from.value) {
    from.value = id
    to.value = null
  } else {
    to.value = id
  }
}

const { still } = useMarketingMotion()
const frames = new Set<number>()
const timers = new Set<ReturnType<typeof setTimeout>>()
const TRAVEL_MS = 2200

function send() {
  if (!to.value || to.value === from.value) return
  const sender = byId(from.value)
  const { qty, label } = option.value
  if (sender.items < qty) {
    hint.value = `${sender.name} only has ${sender.items} items left. Try a smaller transfer.`
    return
  }
  hint.value = ''
  sender.items -= qty
  const move: Move = { id: nextId++, from: from.value, to: to.value, qty, label, state: 'moving' }
  log.value = [move, ...log.value].slice(0, 4)
  announcement.value = `${qty} ${label} on the way from ${sender.name} to ${nameOf(move.to)}.`
  travel(move)
}

function arrive(move: Move) {
  const live = log.value.find((m) => m.id === move.id)
  if (!live) return
  live.state = 'arrived'
  announcement.value = `Arrived at ${nameOf(move.to)}. Confirm it there.`
}

function travel(move: Move) {
  const { id, reverse } = routeFor(move.from, move.to)
  const path = routeEls.get(id)
  const length = typeof path?.getTotalLength === 'function' ? path.getTotalLength() : 0
  // Reduced motion, or a path that cannot be measured: the stock simply arrives
  if (still.value || !path || !length) {
    arrive(move)
    return
  }
  const started = performance.now()
  const step = (now: number) => {
    const t = Math.min(1, (now - started) / TRAVEL_MS)
    const eased = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2
    const point = path.getPointAtLength(length * (reverse ? 1 - eased : eased))
    const others = parcels.value.filter((p) => p.id !== move.id)
    if (t < 1) {
      parcels.value = [...others, { id: move.id, x: point.x, y: point.y }]
      frames.add(requestAnimationFrame(step))
    } else {
      parcels.value = others
      arrive(move)
    }
  }
  frames.add(requestAnimationFrame(step))
}

function confirm(id: number) {
  const move = log.value.find((m) => m.id === id)
  if (!move || move.state !== 'arrived') return
  move.state = 'done'
  byId(move.to).items += move.qty
  bumped.value = move.to
  timers.add(setTimeout(() => (bumped.value = null), 700))
  announcement.value = `Confirmed. ${nameOf(move.to)} now has ${byId(move.to).items} items.`
}

function stopAll() {
  frames.forEach((frame) => cancelAnimationFrame(frame))
  frames.clear()
  timers.forEach((timer) => clearTimeout(timer))
  timers.clear()
}

function reset() {
  stopAll()
  parcels.value = []
  for (const branch of branches) branch.items = START[branch.id]
  from.value = 'ikeja'
  to.value = 'lekki'
  item.value = 'phones'
  hint.value = ''
  bumped.value = null
  log.value = seed()
  announcement.value = 'Reset to the sample shop.'
}

onBeforeUnmount(stopAll)
</script>

<style>
.mv .mvb {
  background: color-mix(in srgb, var(--mv-navy) 4%, var(--mv-page));
}

html.dark .mv .mvb {
  background: color-mix(in srgb, var(--mv-accent-soft) 4%, var(--mv-page));
}

.mv .mvb__grid {
  display: grid;
  grid-template-columns: minmax(0, 5fr) minmax(0, 7fr);
  gap: clamp(32px, 6vw, 88px);
  align-items: center;
}

.mv .mvb__h2 {
  margin: 0;
  color: var(--mv-ink);
  font: 700 clamp(2rem, 4vw, 3.25rem) / 1.06 var(--s-font-sans);
  letter-spacing: -0.035em;
  text-wrap: balance;
}

.mv .mvb__accent {
  display: block;
  color: var(--mv-accent);
}

.mv .mvb__how {
  display: grid;
  gap: 10px;
  margin: 24px 0 0;
  padding: 0;
  list-style: none;
}

.mv .mvb__how li {
  display: flex;
  align-items: center;
  gap: 12px;
  color: var(--mv-ink);
  font: 500 0.9375rem / 1.4 var(--s-font-sans);
}

.mv .mvb__how span {
  display: grid;
  width: 24px;
  height: 24px;
  flex: none;
  place-items: center;
  border-radius: 7px;
  background: #3d63f2;
  color: #ffffff;
  font: 600 0.75rem / 1 var(--s-font-sans);
}

.mv .mvb__plan {
  margin: 20px 0;
  color: var(--mv-ink-3);
  font: 500 0.8125rem / 1.5 var(--s-font-sans);
}

/* ── The demo card: dark, lit in the logo's blue ───────────────────────── */

.mv .mvb__card {
  position: relative;
  overflow: hidden;
  border-radius: 24px;
  background: radial-gradient(90% 70% at 50% 0%, rgb(61 99 242 / 0.35), transparent 70%), #0c1938;
  box-shadow: 0 0 0 1px #1d2c52, 0 18px 40px -28px rgb(12 25 56 / 0.7);
  color: #ffffff;
}

.mv .mvb__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 16px 18px 0;
}

.mv .mvb__tag {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  color: rgb(255 255 255 / 0.72);
  font: 600 0.75rem / 1 var(--s-font-sans);
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.mv .mvb__live {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #4ade80;
  box-shadow: 0 0 0 4px rgb(74 222 128 / 0.2);
}

.mv .mvb__reset {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 32px;
  padding: 0 12px;
  border: 0;
  border-radius: 8px;
  background: rgb(255 255 255 / 0.08);
  color: rgb(255 255 255 / 0.85);
  font: 600 0.8125rem / 1 var(--s-font-sans);
  cursor: pointer;
}

.mv .mvb__reset:hover {
  background: rgb(255 255 255 / 0.14);
}

/* Map */
.mv .mvb__map {
  position: relative;
  aspect-ratio: 640 / 300;
  margin: 8px 24px 0;
}

.mv .mvb__svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
}

.mv .mvb__route {
  fill: none;
  stroke: rgb(142 162 255 / 0.28);
  stroke-width: 1.5;
  stroke-dasharray: 4 7;
  stroke-linecap: round;
  transition: stroke 0.3s ease;
}

.mv .mvb__route.is-picked {
  stroke: rgb(142 162 255 / 0.55);
}

/* A route with stock on it flows */
.mv .mvb__route.is-active {
  stroke: #8ea2ff;
  stroke-width: 2;
  animation: mvb-flow 0.9s linear infinite;
}

@keyframes mvb-flow {
  to {
    stroke-dashoffset: -22;
  }
}

.mv .mvb__parcel-glow {
  fill: rgb(142 162 255 / 0.25);
}

.mv .mvb__parcel-dot {
  fill: #ffffff;
  filter: drop-shadow(0 0 6px #8ea2ff);
}

/* Branch chips */
.mv .mvb__node {
  position: absolute;
  display: grid;
  justify-items: center;
  gap: 8px;
  transform: translate(-50%, -50%);
}

.mv .mvb__branch {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 9px 14px 9px 10px;
  border: 0;
  border-radius: 14px;
  background: rgb(255 255 255 / 0.08);
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.14);
  color: #ffffff;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 0.2s ease, box-shadow 0.2s ease, transform 0.2s ease;
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
}

.mv .mvb__branch:hover {
  background: rgb(255 255 255 / 0.14);
  transform: translateY(-1px);
}

.mv .mvb__branch:focus-visible {
  outline: 2px solid #8ea2ff;
  outline-offset: 3px;
}

.mv .mvb__node.is-from .mvb__branch {
  background: #3d63f2;
  box-shadow: 0 0 0 4px rgb(61 99 242 / 0.3);
}

.mv .mvb__node.is-to .mvb__branch {
  background: rgb(142 162 255 / 0.22);
  box-shadow: inset 0 0 0 1.5px #8ea2ff, 0 0 0 4px rgb(142 162 255 / 0.15);
}

.mv .mvb__node.is-bump .mvb__branch {
  animation: mvb-bump 0.6s ease;
}

@keyframes mvb-bump {
  40% {
    transform: scale(1.08);
    box-shadow: 0 0 0 8px rgb(74 222 128 / 0.25);
  }
}

.mv .mvb__branch-icon {
  flex: none;
  color: #c9d3ff;
}

.mv .mvb__branch-text {
  display: grid;
  gap: 2px;
  text-align: left;
}

.mv .mvb__branch-name {
  font: 600 0.9375rem / 1.1 var(--s-font-sans);
}

.mv .mvb__branch-meta {
  color: rgb(255 255 255 / 0.7);
  font: 500 0.75rem / 1.1 var(--s-font-sans);
  font-variant-numeric: tabular-nums;
}

.mv .mvb__role {
  position: absolute;
  top: -9px;
  right: -8px;
  padding: 3px 7px;
  border-radius: 999px;
  background: #ffffff;
  color: #2346cf;
  font: 700 0.625rem / 1 var(--s-font-sans);
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.mv .mvb__role--to {
  background: #8ea2ff;
  color: #0c1938;
}

.mv .mvb__confirm {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: 30px;
  padding: 0 12px;
  border: 0;
  border-radius: 999px;
  background: #4ade80;
  color: #052e16;
  font: 700 0.75rem / 1 var(--s-font-sans);
  white-space: nowrap;
  cursor: pointer;
  box-shadow: 0 0 0 0 rgb(74 222 128 / 0.5);
  animation: mvb-call 1.8s ease-out infinite;
}

.mv .mvb__confirm:focus-visible {
  outline: 2px solid #ffffff;
  outline-offset: 2px;
}

@keyframes mvb-call {
  70% {
    box-shadow: 0 0 0 10px rgb(74 222 128 / 0);
  }
}

/* Compose bar */
.mv .mvb__compose {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin: 12px 18px 0;
  padding: 10px;
  border-radius: 16px;
  background: rgb(255 255 255 / 0.06);
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.1);
}

.mv .mvb__route-pick {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: rgb(255 255 255 / 0.6);
}

.mv .mvb__chip {
  padding: 7px 10px;
  border-radius: 8px;
  background: #3d63f2;
  color: #ffffff;
  font: 600 0.8125rem / 1 var(--s-font-sans);
  white-space: nowrap;
}

.mv .mvb__chip--to {
  background: rgb(142 162 255 / 0.2);
  box-shadow: inset 0 0 0 1px rgb(142 162 255 / 0.6);
}

.mv .mvb__items {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-left: auto;
}

.mv .mvb__item {
  min-height: 32px;
  padding: 0 10px;
  border: 0;
  border-radius: 8px;
  background: none;
  color: rgb(255 255 255 / 0.7);
  font: 500 0.8125rem / 1 var(--s-font-sans);
  white-space: nowrap;
  cursor: pointer;
}

.mv .mvb__item:hover {
  color: #ffffff;
}

.mv .mvb__item[aria-checked='true'] {
  background: rgb(255 255 255 / 0.14);
  color: #ffffff;
}

.mv .mvb__send {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 36px;
  padding: 0 16px;
  border: 0;
  border-radius: 10px;
  background: #ffffff;
  color: #2346cf;
  font: 700 0.875rem / 1 var(--s-font-sans);
  cursor: pointer;
  transition: transform 0.2s ease;
}

.mv .mvb__send:hover:not(:disabled) {
  transform: translateY(-1px);
}

.mv .mvb__send:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.mv :is(.mvb__item, .mvb__send, .mvb__reset):focus-visible {
  outline: 2px solid #8ea2ff;
  outline-offset: 2px;
}

.mv .mvb__hint {
  margin: 8px 18px 0;
  color: #fbbf24;
  font: 500 0.8125rem / 1.4 var(--s-font-sans);
}

/* Log */
.mv .mvb__log {
  margin: 12px 0 0;
  padding: 4px 18px 14px;
  list-style: none;
}

.mv .mvb__move {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr) auto;
  gap: 12px;
  align-items: center;
  padding: 10px 0;
  border-top: 1px solid rgb(255 255 255 / 0.08);
  font: 400 0.875rem / 1.3 var(--s-font-sans);
  animation: mvb-row 0.4s ease both;
}

@keyframes mvb-row {
  from {
    opacity: 0;
    transform: translateY(-6px);
  }
}

.mv .mvb__move-route {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-weight: 600;
}

.mv .mvb__move-route svg {
  color: rgb(255 255 255 / 0.5);
}

.mv .mvb__move-items {
  color: rgb(255 255 255 / 0.65);
}

.mv .mvb__status {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 9px;
  border-radius: 999px;
  font: 600 0.6875rem / 1 var(--s-font-sans);
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.mv .mvb__status::before {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
  content: '';
}

.mv .mvb__move.is-moving .mvb__status {
  background: rgb(142 162 255 / 0.16);
  color: #b4c2ff;
}

.mv .mvb__move.is-arrived .mvb__status {
  background: rgb(251 191 36 / 0.14);
  color: #fcd34d;
}

.mv .mvb__move.is-done .mvb__status {
  background: rgb(74 222 128 / 0.14);
  color: #86efac;
}

@media (prefers-reduced-motion: reduce) {
  .mv .mvb__route.is-active,
  .mv .mvb__confirm,
  .mv .mvb__node.is-bump .mvb__branch,
  .mv .mvb__move {
    animation: none;
  }
}

@media (max-width: 899px) {
  .mv .mvb__grid {
    grid-template-columns: 1fr;
  }
}

@media (max-width: 559px) {
  .mv .mvb__map {
    margin: 28px 8px 0;
  }

  .mv .mvb__branch {
    gap: 6px;
    padding: 7px 10px 7px 8px;
  }

  .mv .mvb__branch-icon {
    width: 18px;
    height: 18px;
  }

  .mv .mvb__branch-name {
    font-size: 0.8125rem;
  }

  .mv .mvb__items {
    margin-left: 0;
  }

  .mv .mvb__send {
    flex: 1 0 100%;
    justify-content: center;
  }

  .mv .mvb__move {
    grid-template-columns: minmax(0, 1fr) auto;
  }

  .mv .mvb__move-items {
    display: none;
  }
}
</style>
