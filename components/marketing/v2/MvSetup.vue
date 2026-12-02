<template>
  <section class="mv-section mvsu" aria-labelledby="mvsu-title">
    <div class="mk-container">
      <div class="mvsu__head">
        <div>
          <p class="mv-eyebrow">Getting started</p>
          <h2 id="mvsu-title" class="mvsu__h2">
            Set up in an afternoon,
            <span class="mvsu__h2-accent">with help when you need it.</span>
          </h2>
        </div>
        <p class="mvsu__lede">
          Bring the stock list you already have, add your team and start selling. If you get stuck,
          we reply the same day.
        </p>
      </div>

      <!-- One row per step, each in its own colour -->
      <ul class="mvsu__rows">
        <li
          v-for="step in steps"
          :key="step.id"
          class="mvsu__panel"
          :style="{ '--step-base': step.colour }"
          :data-step="step.id"
        >
          <!-- The colour block: the step, one line, and what it works with -->
          <div class="mvsu__hero">
            <div>
              <p class="mvsu__hero-area">{{ step.area }}</p>
              <p class="mvsu__hero-blurb">{{ step.blurb }}</p>
            </div>
            <div class="mvsu__hero-with">
              <span class="mvsu__hero-label">{{ step.withLabel }}</span>
              <span class="mvsu__hero-value">
                <component :is="step.withIcon" :size="22" :stroke-width="1.6" aria-hidden="true" />
                {{ step.withValue }}
              </span>
            </div>
          </div>

          <div class="mvsu__copy">
            <h3 class="mvsu__title">{{ step.title }}</h3>
            <p class="mvsu__text">{{ step.text }}</p>
            <div class="mvsu__actions">
              <template v-for="link in step.links" :key="link.label">
                <a
                  v-if="link.href"
                  :href="link.href"
                  target="_blank"
                  rel="noopener"
                  class="mvsu__btn"
                  :class="{ 'mvsu__btn--primary': link.primary }"
                  >{{ link.label }}</a
                >
                <NuxtLink
                  v-else
                  :to="link.to"
                  class="mvsu__btn"
                  :class="{ 'mvsu__btn--primary': link.primary }"
                  >{{ link.label }}</NuxtLink
                >
              </template>
            </div>
          </div>

          <!-- A small readout from a sample shop, in the step's colour -->
          <div class="mvsu__board">
            <p class="mvsu__board-label">
              <span>{{ step.boardLabel }}</span>
              <span class="mvsu__board-tag">Sample</span>
            </p>
            <ol class="mvsu__list">
              <li v-for="item in step.board" :key="item.name" class="mvsu__item">
                <span class="mvsu__item-line">
                  <component
                    :is="item.icon"
                    :size="18"
                    :stroke-width="1.75"
                    class="mvsu__item-icon"
                    aria-hidden="true"
                  />
                  <span class="mvsu__item-name">{{ item.name }}</span>
                  <span v-if="item.meta" class="mvsu__item-meta">{{ item.meta }}</span>
                  <span class="mvsu__item-value">{{ item.value }}</span>
                </span>
                <span v-if="item.share !== undefined" class="mvsu__bar" aria-hidden="true">
                  <span :style="{ '--share': `${item.share}%` }" />
                </span>
              </li>
            </ol>
          </div>
        </li>
      </ul>
    </div>
  </section>
</template>

<script setup lang="ts">
import type { Component } from 'vue'
import {
  CalendarDays,
  CircleUserRound,
  CircleX,
  FileSpreadsheet,
  Headset,
  Laptop,
  LifeBuoy,
  Mail,
  MessageCircle,
  Monitor,
  Shirt,
  ShoppingBasket,
  Smartphone,
  Tablet,
  TabletSmartphone,
  Users,
} from '~/icons'
import { useMarketingSignupUrl } from '~/composables/useMarketingSite'
import { storvvWhatsappLink } from '~/utils/storvv-whatsapp'

const signupUrl = useMarketingSignupUrl()
const whatsappUrl = storvvWhatsappLink('Hi Storvv, I need help setting up.')

interface BoardItem {
  icon: Component
  name: string
  meta?: string
  value: string
  /** Bar length, 0 to 100. Left out for rows that aren't a measure. */
  share?: number
}

interface Step {
  id: string
  area: string
  /** The step's own colour: its tab, panel, button and bars. */
  colour: string
  blurb: string
  withLabel: string
  withIcon: Component
  withValue: string
  title: string
  text: string
  links: { label: string; to?: string; href?: string; primary?: boolean }[]
  boardLabel: string
  board: BoardItem[]
}

const steps: Step[] = [
  {
    id: 'stock',
    area: 'Stock',
    colour: '#16171d',
    blurb: 'Bring the list you already keep. Every item lands in the right category.',
    withLabel: 'Works with',
    withIcon: FileSpreadsheet,
    withValue: 'Excel and CSV',
    title: 'Bring your stock list',
    text: 'Import an Excel file into any category, from phones and laptops to provisions and fashion. Storvv shows what was added and what was skipped, so nothing goes missing.',
    links: [
      { label: 'Start free', to: signupUrl.value, primary: true },
      { label: 'Import guide', to: '/help#help-inventory' },
    ],
    boardLabel: 'Import · items added by category',
    board: [
      { icon: Smartphone, name: 'Phones', meta: 'Serial · IMEI', value: '112', share: 100 },
      { icon: Laptop, name: 'Laptops', meta: 'Serial', value: '69', share: 62 },
      { icon: ShoppingBasket, name: 'Provisions', meta: 'Quantity', value: '54', share: 48 },
      { icon: Shirt, name: 'Fashion', meta: 'Quantity', value: '31', share: 28 },
      { icon: CircleX, name: 'Skipped', meta: 'Duplicates', value: '3', share: 3 },
    ],
  },
  {
    id: 'team',
    area: 'Team',
    colour: '#3149d8',
    blurb: 'Every branch, every person, with the access their job needs and no more.',
    withLabel: 'Roles across',
    withIcon: Users,
    withValue: 'Every branch',
    title: 'Add your branches and team',
    text: 'Give each person a role, so cashiers sell, managers approve and only you see the profit. Every action is logged with a name.',
    links: [
      { label: 'Start free', to: signupUrl.value, primary: true },
      { label: 'Roles explained', to: '/help#help-team' },
    ],
    boardLabel: 'One day · sales by staff',
    board: [
      {
        icon: CircleUserRound,
        name: 'Amaka',
        meta: 'Cashier · Ikeja',
        value: '₦184,000',
        share: 100,
      },
      {
        icon: CircleUserRound,
        name: 'Tunde',
        meta: 'Manager · Lekki',
        value: '₦152,500',
        share: 83,
      },
      {
        icon: CircleUserRound,
        name: 'Chidi',
        meta: 'Cashier · Abuja',
        value: '₦97,000',
        share: 53,
      },
      {
        icon: CircleUserRound,
        name: 'Ifeoma',
        meta: 'Cashier · Lekki',
        value: '₦64,000',
        share: 35,
      },
      { icon: CircleUserRound, name: 'Musa', meta: 'Sales · Ikeja', value: '₦41,500', share: 23 },
    ],
  },
  {
    id: 'selling',
    area: 'Selling',
    colour: '#0c6b3e',
    blurb: 'No till to buy and nothing to install. Open Storvv and ring up the sale.',
    withLabel: 'Runs on',
    withIcon: TabletSmartphone,
    withValue: 'Any device',
    title: 'Sell from the devices you have',
    text: 'Storvv runs in the browser on any phone, tablet or laptop. Staff sign in on their own device and pick up where the counter left off.',
    links: [
      { label: 'Start free', to: signupUrl.value, primary: true },
      { label: 'Try the demo', to: '/demo' },
    ],
    boardLabel: 'One week · share of sales by device',
    board: [
      { icon: Smartphone, name: 'Phone', meta: 'Android, iPhone', value: '48%', share: 100 },
      { icon: Laptop, name: 'Laptop', meta: 'Any browser', value: '29%', share: 60 },
      { icon: Tablet, name: 'Tablet', meta: 'Counter stand', value: '15%', share: 31 },
      { icon: Monitor, name: 'Desktop', meta: 'Back office', value: '8%', share: 17 },
    ],
  },
  {
    id: 'support',
    area: 'Support',
    colour: '#5b34c7',
    blurb: 'Real people who know shops. Ask in your own words and get a straight answer.',
    withLabel: 'Reach us on',
    withIcon: MessageCircle,
    withValue: 'WhatsApp',
    title: 'Answers the same day',
    text: 'Ask us anything on WhatsApp or by email, book a walkthrough, or follow step-by-step guides in the help centre.',
    links: [
      { label: 'WhatsApp us', href: whatsappUrl, primary: true },
      { label: 'Help centre', to: '/help' },
    ],
    boardLabel: 'Ways to get help',
    board: [
      { icon: MessageCircle, name: 'WhatsApp', value: 'Same day' },
      { icon: Mail, name: 'Email', value: 'Same day' },
      { icon: CalendarDays, name: 'Walkthrough', value: 'Book a time' },
      { icon: LifeBuoy, name: 'Help centre', value: 'Any time' },
      { icon: Headset, name: 'Setup help', value: 'Free' },
    ],
  },
]
</script>

<style>
/* ── Head ──────────────────────────────────────────────────────────────── */

.mv .mvsu__head {
  display: grid;
  grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
  gap: 24px 64px;
  align-items: end;
}

.mv .mvsu__h2 {
  margin: 0;
  color: var(--mv-ink);
  font: 700 clamp(2rem, 4vw, 3.25rem) / 1.06 var(--s-font-sans);
  letter-spacing: -0.035em;
  text-wrap: balance;
}

.mv .mvsu__h2-accent {
  display: block;
  color: var(--mv-accent);
}

.mv .mvsu__lede {
  max-width: 440px;
  margin: 0;
  color: var(--mv-ink-2);
  font: 400 1.0625rem / 1.6 var(--s-font-sans);
}

/* Each step's colour comes in from its data; dark mode can lighten one below */
.mv .mvsu__panel {
  --step: var(--step-base);
}

.mv .mvsu__rows {
  display: grid;
  gap: clamp(20px, 2.5vw, 32px);
  margin: clamp(32px, 4vw, 48px) 0 0;
  padding: 0;
  list-style: none;
}

/* ── Panel: colour block, details, readout ─────────────────────────────── */

.mv .mvsu__panel {
  display: grid;
  grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.15fr) minmax(0, 1fr);
  overflow: hidden;
  border-radius: 24px;
  background: var(--mv-surface);
  /* A very light lift so each row reads as a card */
  box-shadow: 0 0 0 1px var(--mv-line), 0 1px 2px rgb(11 18 32 / 0.04),
    0 6px 16px -10px rgb(11 18 32 / 0.12);
}

/* The colour block, lit softly from one corner */
.mv .mvsu__hero {
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 24px;
  padding: clamp(22px, 2.2vw, 30px);
  background: radial-gradient(120% 80% at 100% 0%, rgb(255 255 255 / 0.18), transparent 55%),
    linear-gradient(160deg, var(--step), color-mix(in srgb, var(--step) 72%, #000000));
  color: #ffffff;
}

.mv .mvsu__hero-area {
  margin: 0;
  font: 700 clamp(1.75rem, 2.6vw, 2.25rem) / 1 var(--s-font-sans);
  letter-spacing: -0.035em;
}

.mv .mvsu__hero-blurb {
  margin: 10px 0 0;
  color: rgb(255 255 255 / 0.82);
  font: 400 0.9375rem / 1.5 var(--s-font-sans);
}

.mv .mvsu__hero-with {
  display: grid;
  gap: 8px;
}

.mv .mvsu__hero-label {
  color: rgb(255 255 255 / 0.62);
  font: 500 0.875rem / 1 var(--s-font-sans);
}

.mv .mvsu__hero-value {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  font: 600 1.125rem / 1.2 var(--s-font-sans);
  letter-spacing: -0.015em;
}

.mv .mvsu__copy {
  display: flex;
  flex-direction: column;
  padding: clamp(22px, 2.2vw, 30px);
}

.mv .mvsu__title {
  margin: 0;
  color: var(--mv-ink);
  font: 700 clamp(1.25rem, 1.9vw, 1.625rem) / 1.15 var(--s-font-sans);
  letter-spacing: -0.03em;
}

.mv .mvsu__text {
  margin: 10px 0 0;
  color: var(--mv-ink-2);
  font: 400 0.9375rem / 1.6 var(--s-font-sans);
}

.mv .mvsu__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: auto;
  padding-top: 20px;
}

.mv .mvsu__btn {
  display: inline-flex;
  align-items: center;
  min-height: 44px;
  padding: 0 18px;
  border-radius: 10px;
  background: color-mix(in srgb, var(--mv-ink) 5%, transparent);
  color: var(--mv-ink);
  font: 600 0.9375rem / 1 var(--s-font-sans);
  text-decoration: none;
  transition: background-color 0.2s ease, transform 0.2s ease;
}

.mv .mvsu__btn:hover {
  background: color-mix(in srgb, var(--mv-ink) 9%, transparent);
}

.mv .mvsu__btn--primary {
  background: var(--step);
  color: #ffffff;
}

.mv .mvsu__btn--primary:hover {
  background: color-mix(in srgb, var(--step) 85%, #ffffff);
  transform: translateY(-1px);
}

.mv .mvsu__btn:focus-visible {
  outline: 2px solid var(--step);
  outline-offset: 3px;
}

/* The readout */
.mv .mvsu__board {
  padding: clamp(22px, 2.2vw, 30px);
  border-left: 1px solid var(--mv-line);
}

.mv .mvsu__board-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin: 0 0 6px;
  color: var(--mv-ink-3);
  font: 500 0.8125rem / 1.3 var(--s-font-sans);
}

.mv .mvsu__board-tag {
  flex: none;
  padding: 3px 8px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--step) 12%, transparent);
  color: var(--step);
  font: 600 0.6875rem / 1.3 var(--s-font-sans);
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.mv .mvsu__list {
  display: grid;
  margin: 0;
  padding: 0;
  list-style: none;
}

.mv .mvsu__item {
  display: grid;
  gap: 6px;
  padding: 8px 0;
  border-top: 1px solid var(--mv-line);
}

.mv .mvsu__item-line {
  display: flex;
  align-items: center;
  gap: 10px;
  min-width: 0;
}

.mv .mvsu__item-icon {
  flex: none;
  color: var(--step);
}

.mv .mvsu__item-name {
  color: var(--mv-ink);
  font: 500 0.9375rem / 1.3 var(--s-font-sans);
}

.mv .mvsu__item-meta {
  overflow: hidden;
  color: var(--mv-ink-3);
  font: 400 0.8125rem / 1.3 var(--s-font-sans);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mv .mvsu__item-value {
  margin-left: auto;
  color: var(--mv-ink);
  font: 600 0.9375rem / 1 var(--s-font-sans);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.mv .mvsu__bar {
  display: block;
  height: 3px;
  overflow: hidden;
  border-radius: 4px;
  background: color-mix(in srgb, var(--step) 10%, var(--mv-line));
}

.mv .mvsu__bar > span {
  display: block;
  width: var(--share);
  height: 100%;
  border-radius: inherit;
  background: linear-gradient(90deg, var(--step), color-mix(in srgb, var(--step) 55%, #ffffff));
  transform-origin: left;
  animation: mvsu-bar 0.8s cubic-bezier(0.2, 0.7, 0.2, 1) both;
}

.mv .mvsu__item:nth-child(2) .mvsu__bar > span {
  animation-delay: 0.06s;
}

.mv .mvsu__item:nth-child(3) .mvsu__bar > span {
  animation-delay: 0.12s;
}

.mv .mvsu__item:nth-child(4) .mvsu__bar > span {
  animation-delay: 0.18s;
}

.mv .mvsu__item:nth-child(5) .mvsu__bar > span {
  animation-delay: 0.24s;
}

@keyframes mvsu-bar {
  from {
    transform: scaleX(0);
  }
}

/* Dark mode: the ink step lightens so it still reads against the page */
html.dark .mv .mvsu__panel {
  box-shadow: 0 0 0 1px var(--mv-line), 0 6px 16px -10px rgb(0 0 0 / 0.5);
}

html.dark .mv .mvsu__panel[data-step='stock'] {
  --step: #5a6487;
}

html.dark .mv .mvsu__board-tag,
html.dark .mv .mvsu__item-icon {
  color: color-mix(in srgb, var(--step) 50%, #ffffff);
}

@media (prefers-reduced-motion: reduce) {
  .mv .mvsu__bar > span {
    animation: none;
  }
}

@media (max-width: 1099px) {
  .mv .mvsu__panel {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }

  .mv .mvsu__hero {
    grid-column: 1 / -1;
    min-height: 0;
    gap: 24px;
  }

  .mv .mvsu__board {
    border-left: 1px solid var(--mv-line);
  }
}

@media (max-width: 767px) {
  .mv .mvsu__head {
    grid-template-columns: 1fr;
  }

  .mv .mvsu__panel {
    grid-template-columns: 1fr;
  }

  .mv .mvsu__board {
    border-top: 1px solid var(--mv-line);
    border-left: 0;
  }
}
</style>
