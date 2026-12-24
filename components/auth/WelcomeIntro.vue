<template>
  <Transition name="s-welcome">
    <div
      v-if="intro"
      :key="intro.id"
      class="s-welcome"
      :class="{ 's-welcome--leaving': leaving }"
      role="status"
      aria-live="polite"
    >
      <div class="s-welcome__stage">
        <span class="s-welcome__ring" aria-hidden="true" />
        <svg
          class="s-welcome__mark"
          :viewBox="STORVV_SYMBOL_VIEWBOX"
          width="88"
          height="88"
          aria-hidden="true"
        >
          <defs>
            <linearGradient
              :id="`${uid}-top`"
              gradientUnits="userSpaceOnUse"
              x1="213.22"
              y1="137.56"
              x2="326.58"
              y2="309.67"
            >
              <stop offset="0" stop-color="#5c7df5" />
              <stop offset="1" stop-color="#3a59e2" />
            </linearGradient>
            <linearGradient
              :id="`${uid}-bottom`"
              gradientUnits="userSpaceOnUse"
              x1="278.44"
              y1="300.51"
              x2="385.98"
              y2="463.77"
            >
              <stop offset="0" stop-color="#aebafb" />
              <stop offset="1" stop-color="#8293f4" />
            </linearGradient>
          </defs>
          <path
            class="s-welcome__half s-welcome__half--bottom"
            :fill="`url(#${uid}-bottom)`"
            :d="STORVV_SYMBOL_BOTTOM"
          />
          <path
            class="s-welcome__half s-welcome__half--top"
            :fill="`url(#${uid}-top)`"
            :d="STORVV_SYMBOL_TOP"
          />
        </svg>

        <p class="s-welcome__title">
          <span class="s-welcome__line">Welcome back</span
          ><template v-if="intro.name"
            ><span class="s-welcome__line">,&nbsp;</span
            ><span class="s-welcome__line s-welcome__name">{{ intro.name }}</span></template
          >
        </p>
        <p class="s-welcome__sub">Getting your store ready…</p>
        <span class="s-welcome__progress" aria-hidden="true" />
      </div>
    </div>
  </Transition>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, useId, watch } from 'vue'
import { useWelcomeIntro } from '~/composables/useWelcomeIntro'
import { playLoginChime } from '~/utils/chime'
import {
  STORVV_SYMBOL_BOTTOM,
  STORVV_SYMBOL_TOP,
  STORVV_SYMBOL_VIEWBOX,
} from '~/utils/storvv-symbol-paths'

/*
 * The halves meet at ~0.75s and the greeting is fully in by ~1.7s; it then stays up long
 * enough to read before lifting at 3.6s. If the dashboard still isn't on screen by then the
 * cover waits for it (up to 4s more), so the app never appears half-built.
 */
const HOLD_MS = 3600
const REDUCED_HOLD_MS = 1800
const READY_WAIT_MAX_MS = 4000
const LEAVE_MS = 820
/** How long the app's staggered entrance runs once the cover starts lifting */
const REVEAL_MS = 1700

const { intro, done } = useWelcomeIntro()
const uid = `s-welcome-${useId()}`
const leaving = ref(false)
let timers: ReturnType<typeof setTimeout>[] = []
let readyFrame = 0

function clearTimers() {
  timers.forEach(clearTimeout)
  timers = []
  cancelAnimationFrame(readyFrame)
}

/**
 * The signed-in app has rendered its first page's own content: not the sign-in screen, the boot
 * spinner, the empty page frame or the loading placeholder (aria-busy). Lifting the cover any
 * earlier showed the sidebar over a blank page while the page was still being built.
 */
function appReady() {
  if (document.querySelector('.s-boot')) return false
  return !!document.querySelector(
    ".s-shell__page :is(.s-page, .s-page-header):not([aria-busy='true'])"
  )
}

function whenAppReady(then: () => void) {
  const giveUpAt = performance.now() + READY_WAIT_MAX_MS
  const check = () => {
    if (appReady() || performance.now() > giveUpAt) {
      // One more frame so the page has painted before the entrance starts
      readyFrame = requestAnimationFrame(() => then())
    } else readyFrame = requestAnimationFrame(check)
  }
  check()
}

/** Lift the cover and let the app flow in underneath it */
function reveal() {
  const root = document.documentElement
  root.dataset.welcomeReveal = ''
  leaving.value = true
  // The loader has finished and the app is on screen: sound the "signed in" cue now.
  playLoginChime()
  timers.push(setTimeout(done, LEAVE_MS))
  timers.push(setTimeout(() => delete root.dataset.welcomeReveal, REVEAL_MS))
}

watch(
  () => intro.value?.id,
  (id) => {
    clearTimers()
    leaving.value = false
    if (!id) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const hold = reduced ? REDUCED_HOLD_MS : HOLD_MS
    timers.push(setTimeout(() => whenAppReady(reveal), hold))
  },
  { immediate: true }
)

onBeforeUnmount(() => {
  clearTimers()
  delete document.documentElement.dataset.welcomeReveal
})
</script>

<style>
.s-welcome {
  position: fixed;
  z-index: 10000;
  inset: 0;
  display: grid;
  place-items: center;
  background: radial-gradient(60% 70% at 85% 8%, rgb(142 162 255 / 0.22), transparent 70%),
    radial-gradient(55% 60% at 8% 96%, rgb(61 99 242 / 0.14), transparent 70%),
    linear-gradient(160deg, rgb(242 245 252 / 0.94), rgb(228 234 250 / 0.94));
  -webkit-backdrop-filter: blur(24px) saturate(1.4);
  backdrop-filter: blur(24px) saturate(1.4);
  color: #0b1220;
  transition: opacity 820ms cubic-bezier(0.4, 0, 0.2, 1), backdrop-filter 820ms ease,
    -webkit-backdrop-filter 820ms ease;
}

.s-welcome--leaving {
  opacity: 0;
  pointer-events: none;
  -webkit-backdrop-filter: blur(0);
  backdrop-filter: blur(0);
}

.s-welcome--leaving .s-welcome__stage {
  transform: translateY(-10px) scale(1.06);
  filter: blur(10px);
  transition: transform 820ms cubic-bezier(0.4, 0, 0.2, 1), filter 820ms ease;
}

.s-welcome__stage {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 18px;
  padding: 24px;
  text-align: center;
}

.s-welcome__mark {
  overflow: visible;
  animation: s-welcome-click 420ms cubic-bezier(0.3, 1.6, 0.5, 1) 720ms both;
}

.s-welcome__half {
  transform-box: view-box;
  transform-origin: 50% 50%;
}

/* The two halves fly in from opposite corners and lock together */
.s-welcome__half--top {
  animation: s-welcome-top 780ms cubic-bezier(0.2, 0.9, 0.25, 1.12) both;
}

.s-welcome__half--bottom {
  animation: s-welcome-bottom 780ms cubic-bezier(0.2, 0.9, 0.25, 1.12) 60ms both;
}

@keyframes s-welcome-top {
  from {
    opacity: 0;
    transform: translate(-46%, -38%) rotate(-28deg) scale(0.7);
  }
  45% {
    opacity: 1;
  }
  to {
    opacity: 1;
    transform: none;
  }
}

@keyframes s-welcome-bottom {
  from {
    opacity: 0;
    transform: translate(46%, 38%) rotate(28deg) scale(0.7);
  }
  45% {
    opacity: 1;
  }
  to {
    opacity: 1;
    transform: none;
  }
}

/* A small settle when they meet */
@keyframes s-welcome-click {
  0% {
    transform: scale(1);
  }
  40% {
    transform: scale(1.09);
  }
  100% {
    transform: scale(1);
  }
}

/* A soft ring spreads from the mark at the moment they join */
.s-welcome__ring {
  position: absolute;
  top: 24px;
  left: 50%;
  width: 88px;
  height: 88px;
  margin-left: -44px;
  border-radius: 50%;
  background: radial-gradient(circle, rgb(92 125 245 / 0.28), transparent 68%);
  opacity: 0;
  animation: s-welcome-ring 900ms cubic-bezier(0.2, 0.7, 0.3, 1) 740ms both;
  pointer-events: none;
}

@keyframes s-welcome-ring {
  from {
    opacity: 1;
    transform: scale(0.6);
  }
  to {
    opacity: 0;
    transform: scale(3.2);
  }
}

.s-welcome__title {
  margin: 0;
  font: 650 clamp(1.5rem, 1.2rem + 1.2vw, 2rem) / 1.15 var(--s-font-sans, system-ui, sans-serif);
  letter-spacing: -0.02em;
}

.s-welcome__line {
  display: inline-block;
  white-space: pre;
  animation: s-welcome-up 600ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

.s-welcome__line:nth-child(1) {
  animation-delay: 820ms;
}

.s-welcome__line:nth-child(2) {
  animation-delay: 900ms;
}

.s-welcome__line:nth-child(3) {
  animation-delay: 960ms;
}

.s-welcome__name {
  color: #3d63f2;
}

.s-welcome__sub {
  margin: -6px 0 0;
  color: #5a6478;
  font: 500 0.875rem/1.4 var(--s-font-sans, system-ui, sans-serif);
  animation: s-welcome-up 600ms cubic-bezier(0.22, 1, 0.36, 1) 1100ms both;
}

@keyframes s-welcome-up {
  from {
    opacity: 0;
    filter: blur(6px);
    transform: translateY(10px);
  }
  to {
    opacity: 1;
    filter: blur(0);
    transform: none;
  }
}

.s-welcome-enter-from {
  opacity: 0;
}

.s-welcome-enter-active {
  transition: opacity 240ms ease;
}

@media (prefers-reduced-motion: reduce) {
  .s-welcome__half,
  .s-welcome__mark,
  .s-welcome__ring,
  .s-welcome__line,
  .s-welcome__sub {
    animation: none;
  }

  .s-welcome__ring {
    display: none;
  }

  .s-welcome--leaving .s-welcome__stage {
    transform: none;
    filter: none;
  }
}

/* A hairline that fills while the greeting is up: something gently happening, never a spinner */
.s-welcome__progress {
  position: relative;
  width: 120px;
  height: 2px;
  margin-top: 4px;
  overflow: hidden;
  border-radius: 999px;
  background: rgb(61 99 242 / 0.12);
  animation: s-welcome-up 600ms cubic-bezier(0.22, 1, 0.36, 1) 1200ms both;
}

.s-welcome__progress::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: linear-gradient(90deg, #8ea2ff, #3d63f2);
  transform: scaleX(0);
  transform-origin: left center;
  animation: s-welcome-fill 2400ms cubic-bezier(0.4, 0, 0.2, 1) 1300ms forwards;
}

@keyframes s-welcome-fill {
  to {
    transform: scaleX(1);
  }
}

/* ── The app flows in as the cover lifts ───────────────────────────────────
   The sidebar and top bar (one frame) arrive together straight away, then the page's sections
   rise one after another. No delay on the frame: a delayed part stays invisible until its turn,
   and a busy first render could hold the top bar back, leaving only the sidebar on screen. */
html[data-welcome-reveal] .s-sidebar {
  animation: s-reveal-side 900ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

html[data-welcome-reveal] .s-topbar {
  animation: s-reveal-down 800ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

html[data-welcome-reveal] .s-bottomnav {
  animation: s-reveal-up 800ms cubic-bezier(0.22, 1, 0.36, 1) 300ms both;
}

html[data-welcome-reveal] .s-shell__page,
html[data-welcome-reveal] .s-shell__page .s-page > * {
  animation: s-reveal-up 900ms cubic-bezier(0.22, 1, 0.36, 1) 220ms both;
}

html[data-welcome-reveal] .s-shell__page .s-page > * {
  animation-delay: calc(240ms + var(--s-reveal-i, 0) * 90ms);
}

html[data-welcome-reveal] .s-shell__page .s-page > :nth-child(2) {
  --s-reveal-i: 1;
}

html[data-welcome-reveal] .s-shell__page .s-page > :nth-child(3) {
  --s-reveal-i: 2;
}

html[data-welcome-reveal] .s-shell__page .s-page > :nth-child(4) {
  --s-reveal-i: 3;
}

html[data-welcome-reveal] .s-shell__page .s-page > :nth-child(5) {
  --s-reveal-i: 4;
}

html[data-welcome-reveal] .s-shell__page .s-page > :nth-child(n + 6) {
  --s-reveal-i: 5;
}

html[data-welcome-reveal] .s-shell__page {
  animation-name: s-reveal-fade;
  animation-delay: 120ms;
}

@keyframes s-reveal-side {
  from {
    opacity: 0;
    transform: translateX(-18px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

@keyframes s-reveal-down {
  from {
    opacity: 0;
    transform: translateY(-10px);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

/* Opacity and transform only: a blur here was repainted for every section on every frame, which
   stalled the first render and left the page blank under the lifting cover. */
@keyframes s-reveal-up {
  from {
    opacity: 0;
    transform: translateY(22px) scale(0.985);
  }
  to {
    opacity: 1;
    transform: none;
  }
}

@keyframes s-reveal-fade {
  from {
    opacity: 0;
  }
  to {
    opacity: 1;
  }
}

@media (prefers-reduced-motion: reduce) {
  .s-welcome__progress,
  .s-welcome__progress::after {
    animation: none;
  }

  html[data-welcome-reveal] :is(.s-sidebar, .s-topbar, .s-bottomnav, .s-shell__page),
  html[data-welcome-reveal] .s-shell__page .s-page > * {
    animation: s-reveal-fade 400ms ease both;
  }
}
</style>
