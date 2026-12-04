<template>
  <section class="mv-band mvt" aria-labelledby="mvt-title">
    <div class="mk-container mvt__row">
      <h2 id="mvt-title" class="mvt__title">Your stock data stays yours.</h2>

      <ul class="mvt__facts">
        <li v-for="fact in facts" :key="fact.title" class="mvt__fact">
          <component :is="fact.icon" :size="18" :stroke-width="1.75" aria-hidden="true" />
          {{ fact.title }}
        </li>
      </ul>

      <NuxtLink to="/security" class="mv-link mvt__link">
        Security details
        <ArrowRight :size="16" :stroke-width="2" aria-hidden="true" />
      </NuxtLink>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ArrowRight, FileSpreadsheet, KeyRound, Lock, UserCog } from '~/icons'

// The same protections the security page lists (pages/security.vue) and the FAQ's export answer
const facts = [
  { icon: Lock, title: 'Encrypted sign-in' },
  { icon: KeyRound, title: 'Two-step for owners' },
  { icon: UserCog, title: 'Roles limit what staff see' },
  { icon: FileSpreadsheet, title: 'Export to Excel anytime' },
]
</script>

<style>
/* A slim navy band, one row on desktop; text set here too so it never lands white on light */
.mv .mvt {
  --mv-ink: var(--mv-band-ink);
  --mv-ink-2: var(--mv-band-ink-2);
  --mv-accent: var(--mv-accent-soft);
  padding-block: clamp(28px, 4vw, 44px);
  color: var(--mv-band-ink);
}

/* The Storvv tile repeats along the band and calms to plain navy behind the text.
   Doubled class so it beats the shared .mv-band rule, which sets flat navy and loads later. */
.mv .mv-band.mvt {
  background: radial-gradient(50% 160% at 50% 50%, rgb(11 26 58 / 0.92), rgb(11 26 58 / 0.15)),
    var(--mv-band) url('/marketing/bg/tile-navy.svg') center / 176px repeat;
}

.mv .mvt__row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 20px 40px;
}

.mv .mvt__title {
  margin: 0;
  color: var(--mv-band-ink);
  font: 700 clamp(1.25rem, 2vw, 1.5rem) / 1.2 var(--mv-font-display);
  letter-spacing: -0.02em;
}

/* The facts as quiet pills on hairlines, two by two so the rows never wrap raggedly */
.mv .mvt__facts {
  display: grid;
  grid-template-columns: repeat(2, max-content);
  justify-content: center;
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.mv .mvt__fact {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px 8px 12px;
  border-radius: 999px;
  background: rgb(255 255 255 / 0.06);
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.12);
  color: var(--mv-band-ink);
  font: 500 0.875rem / 1.2 var(--s-font-sans);
  -webkit-backdrop-filter: blur(6px);
  backdrop-filter: blur(6px);
}

.mv .mvt__fact svg {
  flex: none;
  color: var(--mv-accent-soft);
}

@media (max-width: 1099px) {
  .mv .mvt__row {
    grid-template-columns: minmax(0, 1fr) auto;
  }

  .mv .mvt__facts {
    grid-column: 1 / -1;
    grid-row: 2;
    justify-content: start;
  }
}

@media (max-width: 599px) {
  .mv .mvt__row {
    grid-template-columns: minmax(0, 1fr);
  }

  .mv .mvt__facts {
    grid-template-columns: minmax(0, 1fr);
    grid-row: auto;
  }
}
</style>
