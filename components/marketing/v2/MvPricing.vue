<template>
  <section id="pricing" class="mv-section mvp" aria-labelledby="mvp-title">
    <div class="mk-container">
      <div class="mv-head">
        <div>
          <h2 id="mvp-title" class="mv-h2">
            <MvMark variant="circle">Free</MvMark> for your first store.
          </h2>
        </div>
        <div class="mv-head__aside">
          <!-- The sum a dealer does in their head: a used iPhone 13 (₦485,000) vs 24 months of Medium -->
          <p class="mv-lede">One missing iPhone costs more than two years of Medium.</p>
        </div>
      </div>

      <!-- Every card reads the same way, top to bottom: who it's for, price, what you get, button -->
      <ol class="mvp__plans">
        <li
          v-for="plan in MARKETING_PLANS"
          :key="plan.id"
          class="mvp__plan"
          :class="{ 'is-featured': plan.featured }"
        >
          <div class="mvp__top">
            <h3 class="mvp__name">{{ plan.name }}</h3>
            <span v-if="plan.featured" class="mvp__tag">Most popular</span>
          </div>
          <p class="mvp__for">{{ plan.for }}</p>

          <p class="mvp__price">
            <template v-if="plan.id === 'micro'">
              <span class="mvp__amount">Free</span>
              <span class="mvp__period">forever</span>
            </template>
            <template v-else>
              <span class="mvp__amount">{{ planPrice(plan.id) }}</span>
              <span class="mvp__period">{{ periodSuffix }}</span>
            </template>
          </p>

          <ul class="mvp__gets">
            <li v-for="line in HOME_LINES[plan.id]" :key="line">
              <Check :size="16" :stroke-width="2.25" aria-hidden="true" />
              {{ line }}
            </li>
          </ul>

          <NuxtLink :to="signupUrl" class="mvp__btn">
            {{ plan.cta }}
            <ArrowRight :size="16" :stroke-width="2" aria-hidden="true" />
          </NuxtLink>
        </li>
      </ol>

      <div class="mvp__foot">
        <p class="mvp__extras">
          Pay yearly and save {{ yearlySaving }}. Need more? Extra branch
          <b>{{ addOnPrice('store') }}</b
          >, extra staff seat <b>{{ addOnPrice('staff') }}</b> a month.
        </p>
        <NuxtLink to="/pricing" class="mv-link mvp__compare">
          Compare all features
          <ArrowRight :size="16" :stroke-width="2" aria-hidden="true" />
        </NuxtLink>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import MvMark from '~/components/marketing/v2/MvMark.vue'
import { ArrowRight, Check } from '~/icons'
import {
  CYCLE_SAVINGS,
  MARKETING_PLANS,
  useMarketingPricing,
} from '~/composables/useMarketingPricing'
import { useMarketingSignupUrl } from '~/composables/useMarketingSite'

const signupUrl = useMarketingSignupUrl()
// Monthly prices only here; the billing terms and full feature lists are on /pricing
const { planPrice, addOnPrice, periodSuffix } = useMarketingPricing()
const yearlySaving = (CYCLE_SAVINGS.yearly ?? '').replace(/^Save\s+/i, '')

/* Three short ticks per plan, in gadget-store terms; limits from MARKETING_PLANS */
const HOME_LINES: Record<string, string[]> = {
  micro: ['1 store, 2 staff', 'IMEI tracking and receipts', 'No card needed'],
  medium: [
    '2 branches, 5 staff each',
    'Move stock between branches',
    'Reports and customer balances',
  ],
  enterprise: [
    '3 branches, 5 staff each',
    'Add branches and seats anytime',
    'Everything in Medium',
  ],
}
</script>

<style>
/* Brand background: the light mark as a soft glow rising behind the cards, faded at the
   edges so its shapes never compete with the prices; navy in dark mode */
.mv .mvp {
  position: relative;
  isolation: isolate;
  background: var(--mv-page);
}

.mv .mvp::before {
  position: absolute;
  z-index: -1;
  inset: 0;
  background: url('/marketing/bg/mark-light.svg') center / cover no-repeat;
  pointer-events: none;
  content: '';
  -webkit-mask-image: radial-gradient(75% 70% at 50% 75%, #000 25%, transparent 80%);
  mask-image: radial-gradient(75% 70% at 50% 75%, #000 25%, transparent 80%);
}

html.dark .mv .mvp::before {
  background-image: url('/marketing/bg/mark-navy-clear.svg');
  opacity: 0.8;
}

/* Three separate, equal cards; the rows inside line up across them */
.mv .mvp__plans {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.mv .mvp__plan {
  display: flex;
  flex-direction: column;
  padding: 28px clamp(20px, 2.2vw, 30px);
  border-radius: var(--mv-radius-xl);
  /* White cards lifted by a small, soft shadow */
  background: #ffffff;
  box-shadow: var(--mv-shadow-2);
}

html.dark .mv .mvp__plan:not(.is-featured) {
  background: var(--mv-surface);
  box-shadow: inset 0 0 0 1px var(--mv-line);
}

.mv .mvp__plan.is-featured {
  background: #11141c;
  box-shadow: inset 0 0 0 1px rgb(142 162 255 / 0.28), inset 0 1px 0 rgb(255 255 255 / 0.12),
    0 32px 64px -32px rgb(20 63 141 / 0.6);
  color: #ffffff;
}

.mv .mvp__top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 26px;
}

.mv .mvp__name {
  margin: 0;
  color: var(--mv-ink);
  font: 650 1.1875rem / 1.2 var(--mv-font-display);
  letter-spacing: -0.015em;
}

.mv .mvp__tag {
  padding: 5px 9px;
  border-radius: 999px;
  background: rgb(142 162 255 / 0.16);
  color: #c3cdff;
  font: 600 0.6875rem / 1 var(--s-font-sans);
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.mv .mvp__for {
  margin: 6px 0 0;
  color: var(--mv-ink-3);
  font: 400 0.9375rem / 1.4 var(--s-font-sans);
}

.mv .mvp__price {
  display: flex;
  align-items: baseline;
  gap: 8px;
  margin: 22px 0 0;
  padding-bottom: 20px;
  border-bottom: 1px solid var(--mv-line);
}

.mv .mvp__amount {
  color: var(--mv-ink);
  font: 700 clamp(2rem, 3vw, 2.5rem) / 1 var(--mv-font-display);
  letter-spacing: -0.035em;
  font-variant-numeric: tabular-nums;
}

.mv .mvp__period {
  color: var(--mv-ink-3);
  font: 400 0.9375rem / 1 var(--s-font-sans);
}

.mv .mvp__gets {
  display: grid;
  gap: 10px;
  margin: 20px 0 24px;
  padding: 0;
  list-style: none;
}

.mv .mvp__gets li {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  color: var(--mv-ink-2);
  font: 400 0.9375rem / 1.4 var(--s-font-sans);
}

.mv .mvp__gets svg {
  flex: none;
  margin-top: 2px;
  color: #3d63f2;
}

.mv .mvp__btn {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  height: 46px;
  margin-top: auto;
  padding: 0 18px;
  border-radius: 10px;
  background: var(--mv-page);
  box-shadow: inset 0 0 0 1px var(--mv-line);
  color: var(--mv-ink);
  font: 600 0.9375rem / 1 var(--s-font-sans);
  text-decoration: none;
  transition: background-color 0.15s ease;
}

.mv .mvp__btn:hover {
  background: color-mix(in srgb, var(--mv-ink) 6%, var(--mv-page));
}

.mv .mvp__btn svg {
  transition: transform 0.2s ease;
}

.mv .mvp__btn:hover svg {
  transform: translateX(3px);
}

/* The featured card's text on ink */
.mv .mvp__plan.is-featured .mvp__name,
.mv .mvp__plan.is-featured .mvp__amount {
  color: #ffffff;
}

.mv .mvp__plan.is-featured .mvp__for,
.mv .mvp__plan.is-featured .mvp__period {
  color: rgb(255 255 255 / 0.6);
}

.mv .mvp__plan.is-featured .mvp__gets li {
  color: rgb(255 255 255 / 0.82);
}

.mv .mvp__plan.is-featured .mvp__gets svg {
  color: #8ea2ff;
}

.mv .mvp__plan.is-featured .mvp__price {
  border-bottom-color: rgb(255 255 255 / 0.12);
}

.mv .mvp__plan.is-featured .mvp__btn {
  background: #3d63f2;
  box-shadow: none;
  color: #ffffff;
}

.mv .mvp__plan.is-featured .mvp__btn:hover {
  background: #3456d8;
}

.mv .mvp__foot {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 24px;
  margin-top: 20px;
}

.mv .mvp__extras {
  margin: 0;
  color: var(--mv-ink-2);
  font: 400 0.9375rem / 1.5 var(--s-font-sans);
}

.mv .mvp__extras b {
  color: var(--mv-ink);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

html.dark .mv .mvp__gets svg {
  color: #8ea2ff;
}

/* Tablets and phones: the cards stack, so each plan reads top to bottom with nothing hidden */
@media (max-width: 899px) {
  .mv .mvp__plans {
    grid-template-columns: minmax(0, 1fr);
    gap: 12px;
  }
}
</style>
