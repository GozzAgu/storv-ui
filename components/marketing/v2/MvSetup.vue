<template>
  <section class="mv-section mvsu" aria-labelledby="mvsu-title">
    <div class="mk-container">
      <div class="mv-head">
        <h2 id="mvsu-title" class="mv-h2">Selling by <MvMark>this afternoon.</MvMark></h2>
        <div class="mv-head__aside">
          <p class="mv-lede">
            Four steps from your notebook to your first receipt, with free setup help on WhatsApp.
          </p>
          <NuxtLink :to="signupUrl" class="mvsu__cta">
            Start free
            <ArrowRight :size="16" :stroke-width="2" aria-hidden="true" />
          </NuxtLink>
        </div>
      </div>

      <!-- The first day as a timeline: four stops on a hand-drawn path, each with a small
           still of that step in Storvv. Every line is something the app or the team does today. -->
      <div class="mvsu__day">
        <svg class="mvsu__path" viewBox="0 0 1000 40" preserveAspectRatio="none" aria-hidden="true">
          <path d="M10 22C140 6 260 34 380 20S620 6 740 22 900 30 990 16" />
        </svg>

        <ol class="mvsu__stops">
          <li v-for="(step, i) in steps" :key="step.id" class="mvsu__stop">
            <p class="mvsu__time">
              <span class="mvsu__dot" aria-hidden="true">{{ i + 1 }}</span>
              <span>{{ step.time }}</span>
            </p>

            <div class="mvsu__card">
              <!-- A small, made-up still of the step -->
              <div class="mvsu__still" aria-hidden="true">
                <template v-if="step.id === 'stock'">
                  <div class="mvsu__file">
                    <FileSpreadsheet :size="18" :stroke-width="2" />
                    <span>stock-list.xlsx</span>
                    <b>100%</b>
                  </div>
                  <div class="mvsu__meter"><span style="width: 100%" /></div>
                </template>
                <template v-else-if="step.id === 'team'">
                  <div class="mvsu__people">
                    <span
                      v-for="p in team"
                      :key="p.initials"
                      class="mvsu__person"
                      :style="{ '--tone': p.tone }"
                      >{{ p.initials }}</span
                    >
                  </div>
                  <div class="mvsu__roles">
                    <span>Manager</span>
                    <span>Cashier</span>
                    <span>Sales</span>
                  </div>
                </template>
                <template v-else-if="step.id === 'selling'">
                  <div class="mvsu__receipt">
                    <Receipt :size="18" :stroke-width="2" />
                    <span>REC-4H7Q2K</span>
                    <b>Paid</b>
                  </div>
                  <div class="mvsu__receipt-line">
                    <span>iPhone 13 128GB</span>
                    <span class="mv-num">₦485,000</span>
                  </div>
                </template>
                <template v-else>
                  <div class="mvsu__chat">
                    <span class="mvsu__bubble mvsu__bubble--in">How do I add a branch?</span>
                    <span class="mvsu__bubble mvsu__bubble--out"
                      >Open Branches in the menu. Sending a short video now.</span
                    >
                  </div>
                </template>
              </div>

              <h3 class="mvsu__area">{{ step.area }}</h3>
              <p class="mvsu__do">{{ step.youDo }}</p>
              <ul class="mvsu__does">
                <li v-for="line in step.storvv" :key="line">
                  <Check :size="14" :stroke-width="2.5" aria-hidden="true" />
                  {{ line }}
                </li>
              </ul>
              <p class="mvsu__figure">
                <b class="mv-num">{{ step.figure }}</b>
                {{ step.figureNote }}
              </p>
            </div>
          </li>
        </ol>
        <p class="mvsu__foot">Times and sample figures are made up to show a typical first day.</p>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import MvMark from '~/components/marketing/v2/MvMark.vue'
import { ArrowRight, Check, FileSpreadsheet, Receipt } from '~/icons'
import { useMarketingSignupUrl } from '~/composables/useMarketingSite'

const signupUrl = useMarketingSignupUrl()

interface Step {
  id: string
  /** When it might happen on a first day; illustrative only. */
  time: string
  area: string
  youDo: string
  /** What the app or the team takes care of; each line is true today. */
  storvv: string[]
  figure: string
  figureNote: string
}

const team = [
  { initials: 'AO', tone: '#3d63f2' },
  { initials: 'CE', tone: '#15803d' },
  { initials: 'TB', tone: '#b45309' },
  { initials: 'NK', tone: '#7c3aed' },
]

const steps: Step[] = [
  {
    id: 'stock',
    time: '9:00 am',
    area: 'Stock',
    youDo: 'Import your Excel list',
    storvv: [
      'Phones saved by IMEI, laptops by serial, accessories by quantity',
      'Duplicates skipped, not counted twice',
      "Stuck? Send the file on WhatsApp and we'll bring it in",
    ],
    figure: '266 items',
    figureNote: '3 duplicates skipped',
  },
  {
    id: 'team',
    time: '10:30 am',
    area: 'Team',
    youDo: 'Add staff and give each a role',
    storvv: [
      'Each person sees only their own work',
      'Sales tracked by staff and branch',
      'On Medium, an activity log of who did what',
    ],
    figure: '₦539,000',
    figureNote: 'sold by 5 staff in a day',
  },
  {
    id: 'selling',
    time: '12:00 pm',
    area: 'Selling',
    youDo: 'Sell from the phone or laptop you have',
    storvv: [
      'Works in any browser: phone, laptop, tablet or desktop',
      'Sales save on your device for up to 3 days offline, then sync',
      'Receipts ready to download',
    ],
    figure: '48%',
    figureNote: 'of sales rung up on a phone',
  },
  {
    id: 'support',
    time: 'Any time',
    area: 'Help',
    youDo: 'Message us when you are stuck',
    storvv: [
      'Same-day replies on WhatsApp and email',
      'Free setup help and walkthroughs you can book',
      'A searchable help centre, any time',
    ],
    figure: 'Same day',
    figureNote: 'replies on WhatsApp',
  },
]
</script>

<style>
.mv .mvsu__cta {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-height: 46px;
  padding: 0 20px;
  border-radius: 10px;
  background: var(--mv-ink);
  color: var(--mv-page);
  font: 600 0.9375rem / 1 var(--s-font-sans);
  text-decoration: none;
  transition: transform 0.2s ease;
}

.mv .mvsu__cta svg {
  transition: transform 0.2s ease;
}

.mv .mvsu__cta:hover {
  transform: translateY(-1px);
}

.mv .mvsu__cta:hover svg {
  transform: translateX(3px);
}

/* ── The day: four stops on a hand-drawn path ───────────────────────────── */

.mv .mvsu__day {
  position: relative;
}

.mv .mvsu__path {
  position: absolute;
  top: 2px;
  left: 0;
  width: 100%;
  height: 40px;
  pointer-events: none;
}

.mv .mvsu__path path {
  fill: none;
  stroke: var(--mv-marker);
  stroke-dasharray: 2 12;
  stroke-linecap: round;
  stroke-width: 4;
}

.mv .mvsu__stops {
  position: relative;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 20px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.mv .mvsu__time {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0 0 20px;
  color: var(--mv-ink);
  font: 600 0.9375rem / 1 var(--s-font-sans);
  font-variant-numeric: tabular-nums;
}

.mv .mvsu__time > span:last-child {
  padding: 4px 10px;
  border-radius: 999px;
  background: var(--mv-page);
}

.mv .mvsu__dot {
  display: grid;
  place-items: center;
  width: 36px;
  height: 36px;
  border-radius: 999px;
  background: var(--mv-ink);
  box-shadow: 0 0 0 6px var(--mv-page);
  color: var(--mv-page);
  font: 700 0.875rem / 1 var(--s-font-sans);
}

.mv .mvsu__stop:last-child .mvsu__dot {
  background: var(--mv-accent);
  color: #ffffff;
}

.mv .mvsu__card {
  display: flex;
  flex-direction: column;
  height: calc(100% - 56px);
  padding: 16px 18px 18px;
  border-radius: var(--mv-radius-l);
  background: var(--mv-surface);
  box-shadow: 0 0 0 1px var(--mv-hair), 0 1px 2px rgb(11 18 32 / 0.04),
    0 14px 32px -16px rgb(11 18 32 / 0.16);
  font: 400 0.875rem / 1.45 var(--s-font-sans);
  transition: transform 0.35s cubic-bezier(0.2, 0.7, 0.2, 1);
}

@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .mv .mvsu__card:hover {
    transform: translateY(-4px);
  }
}

/* The still: a recessed panel with a sliver of the app */
.mv .mvsu__still {
  display: grid;
  align-content: center;
  gap: 10px;
  min-height: 96px;
  margin-bottom: 16px;
  padding: 14px;
  border-radius: var(--mv-radius-m);
  background: var(--mv-inset);
  box-shadow: inset 0 0 0 1px var(--mv-line);
}

.mv .mvsu__file,
.mv .mvsu__receipt {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--mv-ink-2);
  font-weight: 500;
}

.mv .mvsu__file svg {
  color: var(--mv-success);
}

.mv .mvsu__receipt svg {
  color: var(--mv-accent);
}

.mv .mvsu__file b,
.mv .mvsu__receipt b {
  margin-left: auto;
  color: var(--mv-success);
  font-size: 0.75rem;
}

.mv .mvsu__meter {
  height: 6px;
  border-radius: 999px;
  background: var(--mv-line);
  overflow: hidden;
}

.mv .mvsu__meter span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--mv-success);
}

.mv .mvsu__people {
  display: flex;
}

.mv .mvsu__person {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  margin-right: -8px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--tone) 16%, var(--mv-surface));
  box-shadow: 0 0 0 2px var(--mv-inset);
  color: var(--tone);
  font: 700 0.6875rem / 1 var(--s-font-sans);
}

.mv .mvsu__roles {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.mv .mvsu__roles span {
  padding: 3px 8px;
  border-radius: 999px;
  background: var(--mv-surface);
  box-shadow: inset 0 0 0 1px var(--mv-line);
  color: var(--mv-ink-2);
  font: 600 0.6875rem / 1.2 var(--s-font-sans);
}

.mv .mvsu__receipt-line {
  display: flex;
  justify-content: space-between;
  padding-top: 8px;
  border-top: 1px dashed var(--mv-line);
  color: var(--mv-ink);
  font-weight: 600;
}

.mv .mvsu__chat {
  display: grid;
  gap: 6px;
}

.mv .mvsu__bubble {
  max-width: 88%;
  padding: 7px 10px;
  border-radius: 12px;
  font-size: 0.75rem;
  line-height: 1.35;
}

.mv .mvsu__bubble--in {
  justify-self: start;
  border-bottom-left-radius: 4px;
  background: var(--mv-surface);
  box-shadow: inset 0 0 0 1px var(--mv-line);
}

.mv .mvsu__bubble--out {
  justify-self: end;
  border-bottom-right-radius: 4px;
  background: #dcf8c6;
  color: #0b1220;
}

.mv .mvsu__area {
  margin: 0;
  color: var(--mv-ink);
  font: 700 1.125rem / 1.2 var(--mv-font-display);
  letter-spacing: -0.01em;
}

.mv .mvsu__do {
  margin: 4px 0 12px;
  color: var(--mv-ink-2);
}

.mv .mvsu__does {
  display: grid;
  gap: 8px;
  margin: 0 0 16px;
  padding: 0;
  list-style: none;
  color: var(--mv-ink-2);
  font-size: 0.8125rem;
}

.mv .mvsu__does li {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  gap: 8px;
}

.mv .mvsu__does svg {
  margin-top: 2px;
  color: var(--mv-success);
}

.mv .mvsu__figure {
  margin: auto 0 0;
  padding-top: 12px;
  border-top: 1px solid var(--mv-line);
  color: var(--mv-ink-3);
  font-size: 0.8125rem;
}

.mv .mvsu__figure b {
  display: block;
  color: var(--mv-ink);
  font: 700 1.25rem / 1.2 var(--mv-font-display);
}

.mv .mvsu__foot {
  margin: 20px 0 0;
  color: var(--mv-ink-3);
  font-size: 0.8125rem;
}

@media (max-width: 1099px) {
  .mv .mvsu__stops {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    row-gap: 32px;
  }

  .mv .mvsu__path {
    display: none;
  }
}

@media (max-width: 599px) {
  .mv .mvsu__stops {
    grid-template-columns: minmax(0, 1fr);
  }

  .mv .mvsu__card {
    height: auto;
  }
}
</style>
