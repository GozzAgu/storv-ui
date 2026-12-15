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
      </div>
    </div>
  </Transition>
</template>

<script setup lang="ts">
import { onBeforeUnmount, ref, useId, watch } from 'vue'
import { useWelcomeIntro } from '~/composables/useWelcomeIntro'
import {
  STORVV_SYMBOL_BOTTOM,
  STORVV_SYMBOL_TOP,
  STORVV_SYMBOL_VIEWBOX,
} from '~/utils/storvv-symbol-paths'

/* The halves meet at ~0.75s, the greeting lands by ~1.4s, and the cover lifts at 2.3s. */
const HOLD_MS = 2300
const REDUCED_HOLD_MS = 1100
const LEAVE_MS = 520

const { intro, done } = useWelcomeIntro()
const uid = `s-welcome-${useId()}`
const leaving = ref(false)
let timers: ReturnType<typeof setTimeout>[] = []

function clearTimers() {
  timers.forEach(clearTimeout)
  timers = []
}

watch(
  () => intro.value?.id,
  (id) => {
    clearTimers()
    leaving.value = false
    if (!id) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const hold = reduced ? REDUCED_HOLD_MS : HOLD_MS
    timers.push(setTimeout(() => (leaving.value = true), hold))
    timers.push(setTimeout(done, hold + LEAVE_MS))
  },
  { immediate: true }
)

onBeforeUnmount(clearTimers)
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
  transition: opacity 520ms ease, backdrop-filter 520ms ease, -webkit-backdrop-filter 520ms ease;
}

.s-welcome--leaving {
  opacity: 0;
  pointer-events: none;
  -webkit-backdrop-filter: blur(0);
  backdrop-filter: blur(0);
}

.s-welcome--leaving .s-welcome__stage {
  transform: scale(1.04);
  filter: blur(6px);
  transition: transform 520ms cubic-bezier(0.4, 0, 0.2, 1), filter 520ms ease;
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
</style>
