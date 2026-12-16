<template>
  <div class="s-xd">
    <!-- Summary: the few facts people look for first -->
    <dl class="s-xd__summary">
      <div class="s-xd__kv">
        <dt>Status</dt>
        <dd>
          <SBadge :tone="statusTone" size="sm">{{ statusLabel }}</SBadge>
        </dd>
      </div>
      <div v-if="decision" class="s-xd__kv">
        <dt>{{ decisionLabel }}</dt>
        <dd>{{ decisionName }}</dd>
      </div>
      <div class="s-xd__kv">
        <dt>Moving</dt>
        <dd>{{ unitsLabel }}</dd>
      </div>
    </dl>

    <!-- Route: read top to bottom, From then To -->
    <section class="s-xd__section" aria-labelledby="s-xd-route">
      <h3 id="s-xd-route" class="s-xd__title">Route</h3>
      <ol class="s-xd__route">
        <li v-for="end in ends" :key="end.key" class="s-xd__end">
          <span class="s-xd__end-icon" aria-hidden="true">
            <Store :size="14" :stroke-width="1.75" />
          </span>
          <span class="s-xd__end-text">
            <span class="s-xd__end-label">{{ end.label }}</span>
            <span class="s-xd__end-branch">{{ end.branch || 'Unknown branch' }}</span>
            <span class="s-xd__end-path">{{
              end.path.length ? end.path.join(' › ') : 'Category not recorded'
            }}</span>
          </span>
        </li>
      </ol>
    </section>

    <!-- Timeline: one line per step, date on the right -->
    <section v-if="steps.length" class="s-xd__section" aria-labelledby="s-xd-timeline">
      <h3 id="s-xd-timeline" class="s-xd__title">Timeline</h3>
      <ol class="s-xd__steps">
        <li
          v-for="step in steps"
          :key="step.label"
          class="s-xd__step"
          :class="`s-xd__step--${step.state}`"
        >
          <span class="s-xd__dot" aria-hidden="true">
            <Check v-if="step.state === 'done'" :size="10" :stroke-width="3" />
            <X v-else-if="step.state === 'failed'" :size="10" :stroke-width="3" />
          </span>
          <span class="s-xd__step-main">
            <span class="s-xd__step-label">{{ step.label }}</span>
            <span v-if="step.by" class="s-xd__step-by">by {{ step.by }}</span>
          </span>
          <span class="s-xd__step-at">{{ step.at || stepPending(step) }}</span>
        </li>
      </ol>
    </section>

    <!-- Notes, tracking, reasons: only what was recorded -->
    <section v-if="facts.length" class="s-xd__section" aria-labelledby="s-xd-details">
      <h3 id="s-xd-details" class="s-xd__title">Details</h3>
      <dl class="s-xd__facts">
        <div v-for="fact in facts" :key="fact.label" class="s-xd__kv">
          <dt>{{ fact.label }}</dt>
          <dd>{{ fact.value }}</dd>
        </div>
      </dl>
    </section>

    <!-- Items: name and quantity on one line, details quietly underneath -->
    <section class="s-xd__section" :aria-label="label">
      <h3 class="s-xd__title">
        Items <span class="s-xd__count">{{ rows.length }}</span>
      </h3>
      <ul v-if="rows.length" class="s-xd__items">
        <li v-for="(row, index) in rows" :key="row.key ?? index" class="s-xd__item">
          <span class="s-xd__item-top">
            <span class="s-xd__item-name">{{ row.name || 'Unnamed item' }}</span>
            <span class="s-xd__item-qty">× {{ row.quantity ?? 1 }}</span>
          </span>
          <span v-if="chipsFor(row).length" class="s-xd__item-details">
            <span v-for="chip in chipsFor(row)" :key="chip.key" class="s-xd__detail">
              <span class="s-xd__detail-label">{{ chip.label }}</span>
              {{ chip.value }}
            </span>
          </span>
          <span v-else-if="row.loading" class="s-xd__item-details">Loading details…</span>
        </li>
      </ul>
      <p v-else class="s-xd__empty">No items recorded on this transfer.</p>
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Check, Store, X } from '~/icons'
import SBadge from '~/components/s/SBadge.vue'
import { stockItemDetailChips, type StockItemRow } from '~/utils/stock-item-details'

export interface TransferStep {
  label: string
  /** Formatted date; absent for steps not reached yet. */
  at?: string
  by?: string
  state: 'done' | 'current' | 'upcoming' | 'failed'
}

interface RouteEnd {
  branch: string
  path: string[]
}

const props = withDefaults(
  defineProps<{
    rows: StockItemRow[]
    route: { from: RouteEnd; to: RouteEnd }
    steps?: TransferStep[]
    facts?: Array<{ label: string; value: string }>
    statusLabel: string
    statusTone: 'neutral' | 'accent' | 'info' | 'success' | 'warning' | 'error'
    /** "Approved by Isaac Palt", "Rejected by you"; empty while undecided. */
    decision?: string | null
    unitsLabel: string
    label?: string
  }>(),
  { steps: () => [], facts: () => [], decision: null, label: 'Items in transfer' }
)

const ends = computed(() => [
  { key: 'from', label: 'From', ...props.route.from },
  { key: 'to', label: 'To', ...props.route.to },
])

/** "Approved by Isaac Palt" → label "Approved by", name "Isaac Palt". */
const decisionLabel = computed(() => {
  const m = props.decision?.match(/^(.*?\bby)\s+(.+)$/)
  return m ? m[1] : 'Decision'
})
const decisionName = computed(() => {
  const m = props.decision?.match(/^(.*?\bby)\s+(.+)$/)
  return m ? m[2] : props.decision
})

function chipsFor(row: StockItemRow) {
  return stockItemDetailChips(row.details)
}

function stepPending(step: TransferStep) {
  if (step.state === 'done') return 'Done'
  return step.state === 'current' ? 'Waiting' : '-'
}
</script>

<style scoped>
.s-xd {
  display: flex;
  flex-direction: column;
  gap: var(--s-space-3);
}

/* ── Shared pieces ─────────────────────────────────────── */
.s-xd__section {
  display: flex;
  flex-direction: column;
  gap: var(--s-space-1);
}

.s-xd__title {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  color: var(--s-text-muted);
  font: var(--s-text-caption);
  font-weight: 600;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.s-xd__count {
  padding: 0 6px;
  border-radius: var(--s-radius-full);
  background: var(--s-surface-2);
  color: var(--s-text-2);
  letter-spacing: 0;
}

.s-xd__kv {
  display: grid;
  grid-template-columns: 120px 1fr;
  align-items: center;
  gap: var(--s-space-2);
  min-height: 28px;
  font: var(--s-text-small);
}

.s-xd__kv dt {
  color: var(--s-text-muted);
}

.s-xd__kv dd {
  margin: 0;
  color: var(--s-text);
  overflow-wrap: anywhere;
}

/* ── Summary ───────────────────────────────────────────── */
.s-xd__summary,
.s-xd__facts {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 0;
  padding: var(--s-space-1) var(--s-space-1-5);
  border-radius: var(--s-radius-lg);
  background: var(--s-surface-2);
}

/* ── Route ─────────────────────────────────────────────── */
.s-xd__route {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: var(--s-space-1-5);
  margin: 0;
  padding: var(--s-space-1-5);
  border-radius: var(--s-radius-lg);
  background: var(--s-surface-2);
  list-style: none;
}

/* The line joining From to To */
.s-xd__end:first-child::after {
  content: '';
  position: absolute;
  top: 32px;
  bottom: calc(-1 * var(--s-space-1-5) + 4px);
  left: 13.25px;
  width: 1.5px;
  border-radius: 1px;
  background: color-mix(in srgb, var(--s-accent) 45%, transparent);
}

.s-xd__end {
  position: relative;
  display: grid;
  grid-template-columns: 28px 1fr;
  gap: var(--s-space-1-5);
  align-items: start;
}

.s-xd__end-icon {
  position: relative;
  display: grid;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: var(--s-radius-full);
  background: var(--s-accent-soft);
  color: var(--s-accent-soft-text);
}

.s-xd__end-text {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.s-xd__end-label {
  color: var(--s-text-muted);
  font: var(--s-text-caption);
}

.s-xd__end-branch {
  color: var(--s-text);
  font: var(--s-text-small);
  font-size: 0.875rem;
  font-weight: 600;
}

.s-xd__end-path {
  color: var(--s-text-2);
  font: var(--s-text-small);
}

/* ── Timeline ──────────────────────────────────────────── */
.s-xd__steps {
  display: flex;
  flex-direction: column;
  margin: 0;
  padding: 0;
  list-style: none;
}

.s-xd__step {
  position: relative;
  display: grid;
  grid-template-columns: 18px 1fr auto;
  gap: var(--s-space-1-5);
  align-items: start;
  padding-bottom: var(--s-space-2);
  font: var(--s-text-small);
}

.s-xd__step:last-child {
  padding-bottom: 0;
}

.s-xd__step:not(:last-child)::after {
  content: '';
  position: absolute;
  top: 20px;
  bottom: 2px;
  left: 8.25px;
  width: 1.5px;
  background: var(--s-divider);
}

.s-xd__step--done:not(:last-child)::after {
  background: var(--s-accent);
  opacity: 0.5;
}

.s-xd__dot {
  display: grid;
  place-items: center;
  width: 18px;
  height: 18px;
  border: 1.5px solid var(--s-divider);
  border-radius: var(--s-radius-full);
  background: var(--s-surface);
  color: #fff;
}

.s-xd__step--done .s-xd__dot {
  border-color: var(--s-accent);
  background: var(--s-accent);
}

.s-xd__step--failed .s-xd__dot {
  border-color: var(--s-error);
  background: var(--s-error);
}

.s-xd__step--current .s-xd__dot {
  border-color: var(--s-warning);
  box-shadow: inset 0 0 0 3px var(--s-surface), inset 0 0 0 9px var(--s-warning);
}

.s-xd__step-main {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;
}

.s-xd__step-label {
  color: var(--s-text);
  font-weight: 600;
}

.s-xd__step--upcoming .s-xd__step-label {
  color: var(--s-text-muted);
  font-weight: 500;
}

.s-xd__step--failed .s-xd__step-label {
  color: var(--s-error);
}

.s-xd__step-by {
  color: var(--s-text-muted);
}

.s-xd__step-at {
  color: var(--s-text-2);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.s-xd__step--upcoming .s-xd__step-at,
.s-xd__step--current .s-xd__step-at {
  color: var(--s-text-muted);
}

/* ── Items ─────────────────────────────────────────────── */
.s-xd__items {
  margin: 0;
  padding: 0 var(--s-space-1-5);
  border-radius: var(--s-radius-lg);
  background: var(--s-surface-2);
  list-style: none;
}

.s-xd__item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: var(--s-space-1-5) 0;
}

.s-xd__item + .s-xd__item {
  border-top: 1px solid var(--s-divider);
}

.s-xd__item-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--s-space-1-5);
}

.s-xd__item-name {
  min-width: 0;
  color: var(--s-text);
  font: var(--s-text-small);
  font-weight: 600;
  overflow-wrap: anywhere;
}

.s-xd__item-qty {
  flex: none;
  color: var(--s-text-2);
  font: var(--s-text-small);
  font-variant-numeric: tabular-nums;
}

/* Details on one wrapping line: "SN 4 · Brand Hisense 204 · Inverter Yes" */
.s-xd__item-details {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 0;
  color: var(--s-text);
  font: var(--s-text-small);
}

.s-xd__detail:not(:last-child)::after {
  content: '·';
  margin: 0 8px;
  color: var(--s-text-muted);
}

.s-xd__detail-label {
  margin-right: 4px;
  color: var(--s-text-muted);
}

.s-xd__empty {
  margin: 0;
  color: var(--s-text-muted);
  font: var(--s-text-small);
}
</style>
