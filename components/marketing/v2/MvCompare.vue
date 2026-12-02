<template>
  <section class="mv-section mvc" aria-labelledby="mvc-title">
    <div class="mk-container">
      <p class="mv-eyebrow">The old way vs Storvv</p>
      <h2 id="mvc-title" class="mv-h2">Stop chasing stock across notebooks and tills.</h2>
      <p class="mv-lede">
        Most shops run on handwritten books, a till that only knows itself and phone calls between
        branches. Storvv puts all of it in one place, live.
      </p>

      <div class="mvc__table" role="table" aria-label="The old way compared with Storvv">
        <div class="mvc__row mvc__row--head" role="row">
          <span role="columnheader" class="mvc__topic">&nbsp;</span>
          <span role="columnheader" class="mvc__old">Notebooks and old tills</span>
          <span role="columnheader" class="mvc__new">
            <img :src="logoSrc" alt="Storvv" width="78" height="21" class="mvc__logo" />
          </span>
        </div>
        <div v-for="row in rows" :key="row.topic" class="mvc__row" role="row">
          <span role="rowheader" class="mvc__topic">{{ row.topic }}</span>
          <span role="cell" class="mvc__old">
            <X :size="16" :stroke-width="2" class="mvc__mark" aria-hidden="true" />
            {{ row.old }}
          </span>
          <span role="cell" class="mvc__new">
            <Check :size="16" :stroke-width="2.25" class="mvc__mark" aria-hidden="true" />
            {{ row.storvv }}
          </span>
        </div>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Check, X } from '~/icons'

/** The navy column always uses the white logo. */
const logoSrc = computed(() => '/brand/storvv-logo-reversed.png')

// Only contrasts that hold up: each Storvv line is something the app does today
const rows = [
  { topic: 'Stock levels', old: 'Counted by hand', storvv: 'Live in every branch' },
  {
    topic: 'Several branches',
    old: 'A phone call to each shop',
    storvv: 'Every branch on one screen',
  },
  { topic: 'Receipts', old: 'Handwritten or printed', storvv: 'On WhatsApp or as a PDF' },
  { topic: 'Who owes you', old: 'A separate list', storvv: 'A balance on every customer' },
  {
    topic: 'Item numbers',
    old: 'Copied into a book by hand',
    storvv: 'IMEI, serial, engine, batch or product numbers on every item',
  },
  {
    topic: 'Getting started',
    old: 'Installation, licence and training',
    storvv: 'Free for one store, about 10 minutes',
  },
]
</script>

<style>
.mv .mvc__table {
  margin-top: clamp(32px, 4vw, 48px);
  overflow: hidden;
  border-radius: var(--mv-radius-l);
  background: var(--mv-surface);
  box-shadow: 0 0 0 1px var(--mv-line);
}

.mv .mvc__row {
  display: grid;
  grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr) minmax(0, 1.2fr);
}

.mv .mvc__row + .mvc__row > * {
  border-top: 1px solid var(--mv-line);
}

.mv .mvc__row > * {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 60px;
  padding: 14px 24px;
}

.mv .mvc__topic {
  color: var(--mv-ink-3);
  font: 500 0.8125rem / 1.3 var(--s-font-sans);
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.mv .mvc__old {
  color: var(--mv-ink-2);
  font: 400 0.9375rem / 1.4 var(--s-font-sans);
}

.mv .mvc__old .mvc__mark {
  flex: none;
  color: var(--mv-danger);
}

/* The Storvv column: a navy strip running the full height of the table */
.mv .mvc__new {
  background: var(--mv-band);
  color: var(--mv-band-ink);
  font: 600 0.9375rem / 1.4 var(--s-font-sans);
}

.mv .mvc__row + .mvc__row > .mvc__new {
  border-top-color: var(--mv-band-line);
}

.mv .mvc__new .mvc__mark {
  flex: none;
  color: #6ee7a0;
}

.mv .mvc__row--head > * {
  min-height: 56px;
  color: var(--mv-ink-3);
  font: 600 0.8125rem / 1 var(--s-font-sans);
}

.mv .mvc__row--head .mvc__new {
  background: var(--mv-navy);
}

.mv .mvc__logo {
  width: auto;
  height: 21px;
}

/* Phones: each topic becomes a small card, old line above the Storvv line */
@media (max-width: 719px) {
  .mv .mvc__row {
    grid-template-columns: 1fr;
  }

  .mv .mvc__row--head {
    display: none;
  }

  .mv .mvc__row > * {
    min-height: 0;
    padding: 10px 18px;
  }

  .mv .mvc__row + .mvc__row > * {
    border-top: 0;
  }

  .mv .mvc__row + .mvc__row {
    border-top: 1px solid var(--mv-line);
  }

  .mv .mvc__topic {
    padding-top: 16px;
    padding-bottom: 4px;
  }

  .mv .mvc__new {
    margin: 4px 12px 14px;
    border-radius: var(--mv-radius-s);
  }
}
</style>
