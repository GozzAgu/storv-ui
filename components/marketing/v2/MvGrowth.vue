<template>
  <section class="mv-section mvg" aria-labelledby="mvg-title">
    <div class="mk-container mvg__inner">
      <!-- Hand-drawn bursts either side of the headline -->
      <svg class="mvg__burst mvg__burst--left" viewBox="0 0 200 200" aria-hidden="true">
        <path d="M150 40 128 92" />
        <path d="M96 30 114 90" />
        <path d="M44 74 104 108" />
        <path d="M40 140 96 128" />
        <path d="M70 184 108 150" />
        <circle cx="168" cy="24" r="5" />
      </svg>
      <svg class="mvg__burst mvg__burst--right" viewBox="0 0 200 200" aria-hidden="true">
        <path d="M50 30 66 88" />
        <path d="M118 24 90 90" />
        <path d="M160 96 104 112" />
        <path d="M150 168 104 134" />
        <circle cx="34" cy="160" r="5" />
      </svg>

      <h2 id="mvg-title" class="mvg__title">
        <span class="mvg__line">Grow the shop,</span>
        <span class="mvg__line mvg__accent">
          not the paperwork.
          <svg viewBox="0 0 400 30" preserveAspectRatio="none" aria-hidden="true">
            <path d="M6 20C110 8 260 6 394 14" />
          </svg>
        </span>
      </h2>

      <p class="mvg__lede">
        Sales, stock, branches and resellers in one place, so the hours you used to spend on records
        go back into selling.
      </p>

      <NuxtLink :to="signupUrl" class="mvg__btn" data-mk-primary>
        Create your free store
        <ArrowRight :size="18" :stroke-width="2" aria-hidden="true" />
      </NuxtLink>

      <p class="mvg__note">
        <ArrowUp :size="16" :stroke-width="2.25" aria-hidden="true" />
        <span>No card needed · Cancel any time</span>
      </p>

      <NuxtLink to="/demo" class="mv-link mvg__demo">Or try the demo first</NuxtLink>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ArrowRight, ArrowUp } from '~/icons'
import { useMarketingSignupUrl } from '~/composables/useMarketingSite'

const signupUrl = useMarketingSignupUrl()
</script>

<style>
.mv .mvg {
  position: relative;
  overflow: hidden;
  padding-block: clamp(72px, 9vw, 128px);
}

.mv .mvg__inner {
  position: relative;
  display: grid;
  justify-items: center;
  max-width: 920px;
  text-align: center;
}

.mv .mvg__burst {
  position: absolute;
  width: clamp(96px, 14vw, 170px);
  height: auto;
  pointer-events: none;
}

.mv .mvg__burst path {
  fill: none;
  stroke: #f5b941;
  stroke-linecap: round;
  stroke-width: 7;
}

.mv .mvg__burst circle {
  fill: #f5b941;
}

.mv .mvg__burst--left {
  top: -18px;
  left: 2%;
}

.mv .mvg__burst--right {
  top: 34px;
  right: 2%;
}

.mv .mvg__title {
  display: grid;
  gap: 0.04em;
  margin: 0;
  color: var(--mv-ink);
  font: 800 clamp(2.5rem, 6.4vw, 5rem) / 1.02 var(--mv-font-display);
  letter-spacing: -0.04em;
  isolation: isolate;
}

.mv .mvg__accent {
  position: relative;
  justify-self: center;
  color: var(--mv-accent);
}

.mv .mvg__accent svg {
  position: absolute;
  left: 0;
  bottom: -0.16em;
  z-index: -1;
  width: 100%;
  height: 0.36em;
}

.mv .mvg__accent path {
  fill: none;
  stroke: #f5b941;
  stroke-linecap: round;
  stroke-width: 12;
  opacity: 0.7;
}

.mv .mvg__lede {
  max-width: 560px;
  margin: 28px 0 0;
  color: var(--mv-ink-2);
  font: 400 1.125rem / 1.6 var(--s-font-sans);
}

.mv .mvg__demo {
  margin-top: 20px;
}

.mv .mvg__btn {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  height: 56px;
  margin-top: 36px;
  padding: 0 28px;
  border-radius: 12px;
  background: var(--mv-accent);
  box-shadow: 0 1px 0 rgb(255 255 255 / 0.18) inset,
    0 12px 28px -10px color-mix(in srgb, var(--mv-accent) 70%, transparent);
  color: #ffffff;
  font: 600 1.0625rem / 1 var(--s-font-sans);
  text-decoration: none;
  transition: background-color 0.15s ease, transform 0.2s ease;
}

.mv .mvg__btn:hover {
  background: color-mix(in srgb, var(--mv-accent) 88%, #000000);
}

.mv .mvg__btn:focus-visible {
  outline: 3px solid color-mix(in srgb, var(--mv-accent) 40%, transparent);
  outline-offset: 3px;
}

.mv .mvg__btn svg {
  transition: transform 0.2s ease;
}

.mv .mvg__btn:hover svg {
  transform: translateX(3px);
}

.mv .mvg__note {
  display: grid;
  justify-items: center;
  gap: 8px;
  margin: 22px 0 0;
  color: var(--mv-ink-3);
  font: 500 0.9375rem / 1.4 var(--s-font-sans);
}

.mv .mvg__note svg {
  color: var(--mv-success);
}

@media (prefers-reduced-motion: no-preference) {
  .mv .mvg__btn:hover {
    transform: translateY(-1px);
  }
}

@media (max-width: 699px) {
  .mv .mvg__burst--left {
    top: -40px;
    left: -24px;
  }

  .mv .mvg__burst--right {
    top: auto;
    right: -24px;
    bottom: 40px;
  }
}
</style>
