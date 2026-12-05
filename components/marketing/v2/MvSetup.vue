<template>
  <section class="mv-section mvsu" aria-labelledby="mvsu-title">
    <div class="mk-container">
      <div class="mv-head">
        <h2 id="mvsu-title" class="mv-h2">Selling by this afternoon.</h2>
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

      <!-- A dense, plain table: every step, what you do, what Storvv does, and a sample shop's
           numbers. Every line is something the app or the team does today. -->
      <div class="mvsu__wrap">
        <table class="mvsu__table">
          <caption class="ds-sr-only">
            Setting up Storvv, step by step
          </caption>
          <thead>
            <tr>
              <th scope="col" class="mvsu__col-num">Step</th>
              <th scope="col">What you do</th>
              <th scope="col">What Storvv does</th>
              <th scope="col" class="mvsu__col-sample">Sample shop</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(step, i) in steps" :key="step.id">
              <td class="mvsu__num">{{ String(i + 1).padStart(2, '0') }}</td>
              <th scope="row" class="mvsu__step">
                <span class="mvsu__area">{{ step.area }}</span>
                <span class="mvsu__do">{{ step.youDo }}</span>
              </th>
              <td class="mvsu__does">
                <ul>
                  <li v-for="line in step.storvv" :key="line">{{ line }}</li>
                </ul>
              </td>
              <td class="mvsu__sample">
                <span class="mvsu__figure">{{ step.figure }}</span>
                <span class="mvsu__figure-note">{{ step.figureNote }}</span>
              </td>
            </tr>
          </tbody>
        </table>
        <p class="mvsu__foot">Sample shop figures are made up to show the layout.</p>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ArrowRight } from '~/icons'
import { useMarketingSignupUrl } from '~/composables/useMarketingSite'

const signupUrl = useMarketingSignupUrl()

interface Step {
  id: string
  area: string
  youDo: string
  /** What the app or the team takes care of; each line is true today. */
  storvv: string[]
  figure: string
  figureNote: string
}

const steps: Step[] = [
  {
    id: 'stock',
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

/* ── The table: hairlines only, tight rows, numbers in mono ─────────────── */

.mv .mvsu__table {
  width: 100%;
  border-collapse: collapse;
  border-top: 2px solid var(--mv-ink);
  font: 400 0.9375rem / 1.5 var(--s-font-sans);
}

.mv .mvsu__table thead th {
  padding: 12px 16px 12px 0;
  border-bottom: 1px solid var(--mv-line);
  color: var(--mv-ink-3);
  font: 500 0.6875rem / 1.2 var(--mv-font-mono);
  letter-spacing: 0.06em;
  text-align: left;
  text-transform: uppercase;
  font-variant-numeric: tabular-nums;
}

.mv .mvsu__table tbody tr {
  border-bottom: 1px solid var(--mv-line);
}

.mv .mvsu__table tbody :is(td, th) {
  padding: 22px 24px 22px 0;
  text-align: left;
  vertical-align: top;
}

.mv .mvsu__col-num {
  width: 64px;
}

.mv .mvsu__col-sample {
  width: 200px;
}

.mv .mvsu__num {
  color: var(--mv-accent);
  font: 500 0.875rem / 1.6 var(--mv-font-mono);
  font-variant-numeric: tabular-nums;
}

.mv .mvsu__step {
  width: 28%;
  font-weight: 400;
}

.mv .mvsu__area {
  display: block;
  color: var(--mv-ink);
  font: 700 1.375rem / 1.2 var(--mv-font-display);
  letter-spacing: -0.02em;
}

.mv .mvsu__do {
  display: block;
  margin-top: 4px;
  color: var(--mv-ink-2);
}

.mv .mvsu__does ul {
  display: grid;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.mv .mvsu__does li {
  position: relative;
  padding-left: 16px;
  color: var(--mv-ink-2);
}

.mv .mvsu__does li::before {
  position: absolute;
  top: 0.7em;
  left: 0;
  width: 6px;
  height: 1px;
  background: var(--mv-ink-3);
  content: '';
}

.mv .mvsu__sample {
  padding-right: 0;
}

.mv .mvsu__figure {
  display: block;
  color: var(--mv-ink);
  font: 600 1.25rem / 1.2 var(--mv-font-mono);
  letter-spacing: -0.02em;
  font-variant-numeric: tabular-nums;
}

.mv .mvsu__figure-note {
  display: block;
  margin-top: 4px;
  color: var(--mv-ink-3);
  font-size: 0.8125rem;
}

.mv .mvsu__foot {
  margin: 14px 0 0;
  color: var(--mv-ink-3);
  font: 400 0.75rem / 1.4 var(--mv-font-mono);
  font-variant-numeric: tabular-nums;
}

/* Phones and small tablets: each step becomes a block of label and value lines */
@media (max-width: 899px) {
  .mv .mvsu__table thead {
    display: none;
  }

  .mv .mvsu__table,
  .mv .mvsu__table tbody,
  .mv .mvsu__table tr,
  .mv .mvsu__table tbody :is(td, th) {
    display: block;
    width: auto;
  }

  .mv .mvsu__table tbody tr {
    display: grid;
    grid-template-columns: 40px minmax(0, 1fr);
    column-gap: 8px;
    padding: 20px 0;
  }

  .mv .mvsu__table tbody :is(td, th) {
    padding: 0;
  }

  .mv .mvsu__num {
    grid-row: span 3;
  }

  .mv .mvsu__does,
  .mv .mvsu__sample {
    margin-top: 12px;
  }
}
</style>
