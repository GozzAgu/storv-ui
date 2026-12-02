<template>
  <section class="mv-section mv-band mvt" aria-labelledby="mvt-title">
    <div class="mk-container mvt__grid">
      <div class="mvt__head">
        <p class="mv-eyebrow">Security</p>
        <h2 id="mvt-title" class="mv-h2">Your stock and sales stay yours.</h2>
        <p class="mv-lede">
          Every person signs in as themselves, sees only what their role allows, and your records
          are never sold or shared.
        </p>
        <NuxtLink to="/security" class="mv-link mvt__link">
          How we protect your store
          <ArrowRight :size="16" :stroke-width="2" aria-hidden="true" />
        </NuxtLink>
      </div>

      <ul class="mvt__facts">
        <li v-for="fact in facts" :key="fact.title" class="mvt__fact">
          <component :is="fact.icon" :size="24" :stroke-width="1.75" aria-hidden="true" />
          <span class="mvt__fact-title">{{ fact.title }}</span>
          <span class="mvt__fact-text">{{ fact.text }}</span>
        </li>
      </ul>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ArrowRight, Database, KeyRound, Lock, UserCog, UserRound, Handshake } from '~/icons'

// The same protections the security page lists (pages/security.vue)
const facts = [
  {
    icon: Lock,
    title: 'Encrypted connection',
    text: 'Everything between you and Storvv travels encrypted.',
  },
  {
    icon: KeyRound,
    title: 'Two-factor for owners',
    text: 'A code on top of the password for the owner account.',
  },
  {
    icon: UserRound,
    title: 'One login per person',
    text: 'No shared passwords, so every action has a name.',
  },
  {
    icon: UserCog,
    title: 'Roles you can adjust',
    text: 'Decide what each person can see and change.',
  },
  {
    icon: Handshake,
    title: 'Never sold or shared',
    text: 'Your customers and sales are not for sale.',
  },
  {
    icon: Database,
    title: 'Nothing lost on downgrade',
    text: 'Change plans and your records stay put.',
  },
]
</script>

<style>
.mv .mvt__grid {
  display: grid;
  grid-template-columns: repeat(12, minmax(0, 1fr));
  gap: 24px;
  align-items: start;
}

.mv .mvt__head {
  grid-column: 1 / span 5;
}

.mv .mvt__link {
  margin-top: 28px;
}

.mv .mvt__facts {
  display: grid;
  grid-column: 7 / span 6;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1px;
  margin: 0;
  padding: 0;
  overflow: hidden;
  border-radius: var(--mv-radius-l);
  background: var(--mv-band-line);
  box-shadow: 0 0 0 1px var(--mv-band-line);
  list-style: none;
}

.mv .mvt__fact {
  display: grid;
  align-content: start;
  gap: 6px;
  padding: 24px;
  background: var(--mv-band);
}

.mv .mvt__fact svg {
  margin-bottom: 8px;
  color: var(--mv-accent-soft);
}

.mv .mvt__fact-title {
  color: var(--mv-band-ink);
  font: 600 1rem / 1.3 var(--s-font-sans);
}

.mv .mvt__fact-text {
  color: var(--mv-band-ink-2);
  font: 400 0.875rem / 1.5 var(--s-font-sans);
}

@media (max-width: 899px) {
  .mv .mvt__head,
  .mv .mvt__facts {
    grid-column: 1 / -1;
  }
}

@media (max-width: 479px) {
  .mv .mvt__facts {
    grid-template-columns: 1fr;
  }

  .mv .mvt__fact {
    padding: 18px 20px;
  }
}
</style>
