<template>
  <section class="mv-section mvy" aria-labelledby="mvy-title">
    <!-- Marker strokes behind the head, drawn rather than imaged so they stay crisp -->
    <svg class="mvy__strokes" viewBox="0 0 1200 260" preserveAspectRatio="none" aria-hidden="true">
      <path d="M720 22c120-6 300-4 420 2" />
      <path d="M1068 46c40-1 82 0 120 2" />
      <path d="M0 200c70-2 160-1 250 2" />
      <path d="M1000 236c70-3 150-2 200 0" />
    </svg>

    <div class="mk-container">
      <div class="mvy__head">
        <p class="mv-eyebrow">Less admin, more selling</p>
        <h2 id="mvy-title" class="mv-h2 mvy__title">
          Run the whole shop from
          <span class="mvy__mark">
            one screen.
            <svg viewBox="0 0 300 24" preserveAspectRatio="none" aria-hidden="true">
              <path d="M4 16C70 8 170 5 296 10" />
            </svg>
          </span>
        </h2>
        <p class="mv-lede mvy__lede">
          What needs you today, what sold, and what is still out with resellers, all in one place.
          No spreadsheets to reconcile at closing time.
        </p>
      </div>

      <!-- A still of Storvv with made-up figures: the panels people open first every morning -->
      <div class="mvy__stage" role="img" aria-label="Storvv's Today panel, sales list and a report">
        <!-- Today: what needs attention, by how urgent -->
        <div class="mvy__card mvy__today" aria-hidden="true">
          <div class="mvy__today-bar">
            <span>Today</span>
            <span class="mvy__today-icons">
              <Search :size="15" :stroke-width="2" />
              <span class="mvy__bell">
                <Bell :size="15" :stroke-width="2" />
                <b>4</b>
              </span>
            </span>
          </div>
          <ul class="mvy__tasks">
            <li v-for="task in tasks" :key="task.label" class="mvy__task">
              <span class="mvy__task-icon" :style="{ '--tone': task.tone }">
                <component :is="task.icon" :size="16" :stroke-width="2" />
              </span>
              <span class="mvy__task-name">{{ task.label }}</span>
              <span class="mvy__task-counts">
                <span :class="{ 'is-late': task.late > 0 }">{{ task.late }} Late</span>
                <span>{{ task.today }} Today</span>
                <span class="mvy__task-later">{{ task.later }} Later</span>
              </span>
            </li>
          </ul>
        </div>

        <!-- Sales: the list owners check first -->
        <div class="mvy__card mvy__sales" aria-hidden="true">
          <div class="mvy__sales-head">
            <div>
              <p class="mvy__label">Sales today</p>
              <p class="mvy__big mv-num">₦3,482,500</p>
            </div>
            <span class="mvy__pill mvy__pill--up">
              <ArrowUp :size="13" :stroke-width="2.25" />
              18% on last Tuesday
            </span>
          </div>
          <div class="mvy__progress" role="presentation">
            <span style="width: 62%" />
            <span style="width: 24%" />
          </div>
          <ul class="mvy__rows">
            <li v-for="sale in sales" :key="sale.number" class="mvy__row">
              <span class="mvy__avatar" :style="{ '--tone': sale.tone }">{{ sale.initials }}</span>
              <span class="mvy__row-main">
                <b>{{ sale.item }}</b>
                <small>#{{ sale.number }} · {{ sale.customer }}</small>
              </span>
              <span class="mvy__row-total mv-num">{{ sale.total }}</span>
              <span class="mvy__status" :class="`is-${sale.status}`">{{ sale.statusLabel }}</span>
            </li>
          </ul>
        </div>

        <!-- Reports: one clear answer instead of a wall of numbers -->
        <div class="mvy__card mvy__report" aria-hidden="true">
          <div class="mvy__report-head">
            <span class="mvy__report-icon">
              <ChartColumn :size="16" :stroke-width="2" />
            </span>
            <span>Reports</span>
            <small>This month</small>
          </div>
          <p class="mvy__label">Best seller</p>
          <p class="mvy__report-name">iPhone 13 128GB</p>
          <div class="mvy__report-facts">
            <span>
              <b class="mv-num">42</b>
              sold
            </span>
            <span>
              <b class="mv-num">₦18.9M</b>
              revenue
            </span>
            <span>
              <b class="mv-num">14%</b>
              margin
            </span>
          </div>
          <div class="mvy__bars">
            <span
              v-for="(h, i) in bars"
              :key="i"
              :style="{ height: `${h}%` }"
              :class="{ 'is-now': i === bars.length - 1 }"
            />
          </div>
        </div>

        <!-- The search everything bar, as in the app's top bar -->
        <div class="mvy__card mvy__search" aria-hidden="true">
          <Search :size="16" :stroke-width="2" />
          <span>Search products, sales, customers</span>
          <kbd>⌘K</kbd>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import {
  ArrowLeftRight,
  ArrowUp,
  Banknote,
  Bell,
  ChartColumn,
  Handshake,
  PackageX,
  Repeat,
  Search,
  ShieldCheck,
} from '~/icons'

// Made-up figures for a sample shop; the rows mirror real Storvv features
const tasks = [
  { label: 'Balances due', icon: Banknote, tone: '#15803d', late: 2, today: 3, later: 5 },
  { label: 'Stock lent out', icon: Handshake, tone: '#b45309', late: 1, today: 2, later: 4 },
  { label: 'Branch transfers', icon: ArrowLeftRight, tone: '#3d63f2', late: 0, today: 2, later: 1 },
  { label: 'Trade-ins to check', icon: Repeat, tone: '#7c3aed', late: 0, today: 1, later: 0 },
  { label: 'Approvals', icon: ShieldCheck, tone: '#0e7490', late: 0, today: 4, later: 0 },
  { label: 'Low stock', icon: PackageX, tone: '#c2272d', late: 3, today: 0, later: 6 },
]

const sales = [
  {
    number: 'REC-7Q2MX9',
    item: 'Samsung A54 + case',
    customer: 'Chidi Eze',
    initials: 'CE',
    tone: '#3d63f2',
    total: '₦274,500',
    status: 'done',
    statusLabel: 'Completed',
  },
  {
    number: 'REC-K4TB81',
    item: 'iPhone 13 128GB',
    customer: 'Walk-in',
    initials: 'W',
    tone: '#636c82',
    total: '₦485,000',
    status: 'done',
    statusLabel: 'Completed',
  },
  {
    number: 'REC-P9ZD3A',
    item: 'Hisense 43" TV',
    customer: 'Amaka Obi',
    initials: 'AO',
    tone: '#b45309',
    total: '₦345,000',
    status: 'due',
    statusLabel: 'Balance due',
  },
]

const bars = [38, 52, 44, 66, 58, 74, 92]
</script>

<style>
.mv .mvy {
  position: relative;
  overflow: hidden;
}

/* Soft marker strokes, warm against the cool page */
.mv .mvy__strokes {
  position: absolute;
  inset: 0 0 auto;
  width: 100%;
  height: 260px;
  pointer-events: none;
}

.mv .mvy__strokes path,
.mv .mvy__mark path {
  fill: none;
  stroke: #f5b941;
  stroke-linecap: round;
  stroke-width: 9;
  opacity: 0.55;
}

.mv .mvy__head {
  position: relative;
  display: grid;
  justify-items: center;
  margin: 0 auto clamp(40px, 5vw, 64px);
  text-align: center;
}

.mv .mvy__head .mv-eyebrow {
  justify-content: center;
}

.mv .mvy__title {
  max-width: 820px;
  isolation: isolate;
}

/* The key words underlined by hand */
.mv .mvy__mark {
  position: relative;
  display: inline-block;
  white-space: nowrap;
}

.mv .mvy__mark svg {
  position: absolute;
  left: -2%;
  bottom: -0.12em;
  z-index: -1;
  width: 104%;
  height: 0.42em;
}

.mv .mvy__mark path {
  stroke-width: 10;
  opacity: 0.85;
}

.mv .mvy__lede {
  max-width: 600px;
}

/* ── The collage ─────────────────────────────────────────────────────────── */

.mv .mvy__stage {
  position: relative;
  max-width: 1080px;
  height: 468px;
  margin: 0 auto;
}

.mv .mvy__card {
  position: absolute;
  border-radius: var(--mv-radius-l);
  background: var(--mv-surface);
  box-shadow: 0 0 0 1px var(--mv-hair), 0 1px 2px rgb(11 18 32 / 0.04),
    0 18px 40px -12px rgb(11 18 32 / 0.16);
  color: var(--mv-ink);
  font: 400 0.875rem / 1.35 var(--s-font-sans);
  transition: transform 0.35s cubic-bezier(0.2, 0.7, 0.2, 1);
}

@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  .mv .mvy__card:hover {
    transform: translateY(-4px);
  }
}

.mv .mvy__label {
  margin: 0;
  color: var(--mv-ink-3);
  font: 500 0.75rem / 1.2 var(--s-font-sans);
  letter-spacing: 0.02em;
}

/* Today */
.mv .mvy__today {
  top: 0;
  left: 0;
  z-index: 3;
  width: 380px;
  overflow: hidden;
}

.mv .mvy__today-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 16px;
  background: color-mix(in srgb, var(--mv-accent) 10%, var(--mv-surface));
  font-weight: 600;
}

.mv .mvy__today-icons {
  display: inline-flex;
  align-items: center;
  gap: 14px;
  color: var(--mv-ink-2);
}

.mv .mvy__bell {
  position: relative;
  display: inline-flex;
}

.mv .mvy__bell b {
  position: absolute;
  top: -7px;
  right: -9px;
  display: grid;
  place-items: center;
  min-width: 16px;
  height: 16px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--mv-danger);
  color: #ffffff;
  font: 700 0.625rem / 1 var(--s-font-sans);
}

.mv .mvy__tasks {
  margin: 0;
  padding: 4px 0;
  list-style: none;
}

.mv .mvy__task {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: center;
  gap: 2px 12px;
  padding: 10px 16px;
}

.mv .mvy__task + .mvy__task {
  border-top: 1px solid var(--mv-line);
}

.mv .mvy__task-icon {
  display: grid;
  grid-row: span 2;
  place-items: center;
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: color-mix(in srgb, var(--tone) 12%, transparent);
  color: var(--tone);
}

.mv .mvy__task-name {
  font-weight: 600;
}

.mv .mvy__task-counts {
  display: flex;
  gap: 14px;
  color: var(--mv-ink-3);
  font-size: 0.8125rem;
  font-variant-numeric: tabular-nums;
}

.mv .mvy__task-counts .is-late {
  color: var(--mv-danger);
}

.mv .mvy__task-later {
  margin-left: auto;
}

/* Sales */
.mv .mvy__sales {
  top: 44px;
  left: 280px;
  z-index: 1;
  width: 560px;
  /* Room on the left for the Today panel and on the right for the report to overlap */
  padding: 22px 96px 8px 124px;
}

.mv .mvy__sales-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.mv .mvy__big {
  margin: 4px 0 0;
  font: 700 1.625rem / 1.1 var(--mv-font-display);
  letter-spacing: -0.02em;
}

.mv .mvy__pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px 9px;
  border-radius: 999px;
  font: 600 0.75rem / 1 var(--s-font-sans);
  white-space: nowrap;
}

.mv .mvy__pill--up {
  background: color-mix(in srgb, var(--mv-success) 12%, transparent);
  color: var(--mv-success);
}

.mv .mvy__progress {
  display: flex;
  gap: 3px;
  height: 6px;
  margin: 16px 0 6px;
  border-radius: 999px;
  background: var(--mv-line);
  overflow: hidden;
}

.mv .mvy__progress span:first-child {
  background: var(--mv-success);
}

.mv .mvy__progress span:last-child {
  background: #f5b941;
}

.mv .mvy__rows {
  margin: 0;
  padding: 0;
  list-style: none;
}

.mv .mvy__row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 4px 12px;
  padding: 12px 0;
}

.mv .mvy__row + .mvy__row {
  border-top: 1px solid var(--mv-line);
}

.mv .mvy__avatar {
  display: grid;
  grid-row: span 2;
  place-items: center;
  width: 32px;
  height: 32px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--tone) 14%, transparent);
  color: var(--tone);
  font: 700 0.6875rem / 1 var(--s-font-sans);
}

.mv .mvy__row-main {
  display: grid;
  grid-row: span 2;
  min-width: 0;
}

.mv .mvy__row-main b,
.mv .mvy__row-main small {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mv .mvy__row-main b {
  font-weight: 600;
}

.mv .mvy__row-main small {
  color: var(--mv-ink-3);
  font-size: 0.75rem;
}

.mv .mvy__row-total {
  justify-self: end;
  font-weight: 600;
}

.mv .mvy__status {
  justify-self: end;
  padding: 3px 8px;
  border-radius: 999px;
  font: 600 0.6875rem / 1.2 var(--s-font-sans);
}

.mv .mvy__status.is-done {
  background: color-mix(in srgb, var(--mv-success) 12%, transparent);
  color: var(--mv-success);
}

.mv .mvy__status.is-due {
  background: color-mix(in srgb, var(--mv-warning) 14%, transparent);
  color: var(--mv-warning);
}

/* Report */
.mv .mvy__report {
  top: 150px;
  right: 0;
  z-index: 2;
  width: 320px;
  padding: 18px 20px 20px;
}

.mv .mvy__report-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 16px;
  padding-bottom: 14px;
  border-bottom: 1px solid var(--mv-line);
  font-weight: 600;
}

.mv .mvy__report-head small {
  margin-left: auto;
  color: var(--mv-ink-3);
  font-weight: 500;
}

.mv .mvy__report-icon {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 9px;
  background: var(--mv-accent);
  color: #ffffff;
}

.mv .mvy__report-name {
  margin: 4px 0 14px;
  font: 700 1.125rem / 1.2 var(--mv-font-display);
}

.mv .mvy__report-facts {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.mv .mvy__report-facts span {
  display: grid;
  gap: 2px;
  padding: 10px;
  border-radius: 10px;
  background: var(--mv-inset);
  color: var(--mv-ink-3);
  font-size: 0.75rem;
}

.mv .mvy__report-facts b {
  color: var(--mv-ink);
  font-size: 0.9375rem;
}

.mv .mvy__bars {
  display: flex;
  align-items: flex-end;
  gap: 8px;
  height: 72px;
  margin-top: 16px;
}

.mv .mvy__bars span {
  flex: 1;
  border-radius: 5px 5px 2px 2px;
  background: color-mix(in srgb, var(--mv-accent) 18%, transparent);
}

.mv .mvy__bars .is-now {
  background: var(--mv-accent);
}

/* Search */
.mv .mvy__search {
  bottom: 0;
  left: 72px;
  z-index: 4;
  display: flex;
  align-items: center;
  gap: 12px;
  width: 460px;
  padding: 16px 18px;
  color: var(--mv-ink-3);
}

.mv .mvy__search span {
  flex: 1;
}

.mv .mvy__search kbd {
  padding: 3px 7px;
  border-radius: 6px;
  background: var(--mv-inset);
  box-shadow: inset 0 0 0 1px var(--mv-line);
  color: var(--mv-ink-2);
  font: 600 0.75rem / 1 var(--s-font-sans);
}

/* Narrower screens: the same cards, laid out without overlap */
@media (max-width: 1099px) {
  .mv .mvy__stage {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 16px;
    height: auto;
  }

  .mv .mvy__card {
    position: static;
    width: auto;
  }

  .mv .mvy__sales {
    padding-left: 22px;
  }

  .mv .mvy__search {
    grid-column: 1 / -1;
    order: -1;
  }

  /* Sales and the report share the right column, so neither is left with a gap */
  .mv .mvy__today {
    grid-row: span 2;
  }

  .mv .mvy__sales,
  .mv .mvy__report {
    grid-column: 2;
  }

  .mv .mvy__report .mvy__bars {
    display: none;
  }
}

@media (max-width: 699px) {
  .mv .mvy__stage {
    grid-template-columns: minmax(0, 1fr);
  }

  .mv .mvy__today {
    grid-row: auto;
  }

  .mv .mvy__sales,
  .mv .mvy__report {
    grid-column: auto;
  }

  .mv .mvy__strokes {
    display: none;
  }

  .mv .mvy__mark {
    white-space: normal;
  }
}
</style>
