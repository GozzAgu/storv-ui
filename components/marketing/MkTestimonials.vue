<template>
  <!-- A quiet, text-only section: the customer's words, large, and who said them. Nothing else. -->
  <section v-if="items.length" class="mv-section mkt" aria-labelledby="mkt-title">
    <div class="mk-container">
      <!-- The Storvv divider: a pause before the customer's words -->
      <div class="mkt__divider" aria-hidden="true" />
      <h2 id="mkt-title" class="mv-eyebrow">From a customer</h2>
      <figure v-for="item in items" :key="item.business" class="mkt__item">
        <!-- A hand-drawn opening quote in the marker colour, behind the words -->
        <svg class="mkt__mark" viewBox="0 0 120 96" aria-hidden="true" focusable="false">
          <path d="M50 14C26 22 12 40 14 62c2 14 12 22 24 20 12-2 18-12 16-22-2-12-14-18-26-14" />
          <path d="M106 14C82 22 68 40 70 62c2 14 12 22 24 20 12-2 18-12 16-22-2-12-14-18-26-14" />
        </svg>
        <blockquote class="mkt__quote">
          <p>{{ item.quote }}</p>
        </blockquote>
        <figcaption class="mkt__who">
          <!-- With a logo, the logo is the credit and the link -->
          <component
            :is="item.url ? 'a' : 'span'"
            v-if="item.logo"
            class="mkt__logo-link"
            v-bind="
              item.url ? { href: item.url, target: '_blank', rel: 'noopener noreferrer' } : {}
            "
          >
            <img
              :src="item.logo.src"
              :alt="item.business"
              class="mkt__logo"
              :width="item.logo.width"
              :height="item.logo.height"
              loading="lazy"
            />
            <span v-if="item.url" class="ds-sr-only"> (opens in a new tab)</span>
          </component>
          <img
            v-if="item.photo"
            :src="item.photo"
            alt=""
            class="mkt__photo"
            width="44"
            height="44"
            loading="lazy"
          />
          <span v-if="item.name" class="mkt__name">{{ item.name }}</span>
          <a
            v-if="item.url && !item.logo"
            :href="item.url"
            class="mkt__name mkt__link"
            target="_blank"
            rel="noopener noreferrer"
            >{{ item.business }}<span class="mkt__ext" aria-hidden="true">↗</span
            ><span class="ds-sr-only"> (opens in a new tab)</span></a
          >
          <span v-else-if="!item.name && !item.logo" class="mkt__name">{{ item.business }}</span>
          <span v-if="item.name" class="mkt__role"
            >{{ item.role ? `${item.role}, ` : '' }}{{ item.business }}</span
          >
        </figcaption>
      </figure>
    </div>
  </section>
</template>

<script setup lang="ts">
import { TESTIMONIALS, type Testimonial } from '~/utils/testimonials'

const props = withDefaults(defineProps<{ items?: Testimonial[] }>(), { items: () => TESTIMONIALS })
const items = props.items
</script>

<style>
.mv .mkt__link {
  text-decoration: underline;
  text-decoration-color: var(--mv-hair, currentColor);
  text-underline-offset: 4px;
}

.mv .mkt__link:hover {
  text-decoration-color: currentColor;
}

.mv .mkt__ext {
  margin-left: 4px;
  font-size: 0.85em;
}

.mv .mkt {
  padding-block: clamp(72px, 9vw, 128px);
  background: var(--mv-page);
}

.mv .mkt__divider {
  /* 3840 x 240 artwork: a hairline either side of the mark */
  aspect-ratio: 16 / 1;
  max-height: 64px;
  margin: 0 auto clamp(40px, 5vw, 64px);
  background: url('/marketing/bg/divider-light.svg') center / contain no-repeat;
}

html.dark .mv .mkt__divider {
  background-image: url('/marketing/bg/divider-dark.svg');
}

/* The quote on a soft card, with marker strokes either side */
.mv .mkt__item {
  position: relative;
  max-width: 1040px;
  margin: 0;
  margin-top: 8px;
  padding: clamp(44px, 6vw, 72px) clamp(28px, 5vw, 72px) clamp(36px, 5vw, 56px)
    clamp(64px, 11vw, 168px);
  border-radius: var(--mv-radius-xl);
  background: var(--mv-surface);
  box-shadow: 0 0 0 1px var(--mv-hair), 0 1px 2px rgb(11 18 32 / 0.04),
    0 24px 56px -28px rgb(11 18 32 / 0.2);
  isolation: isolate;
}

.mv .mkt__mark {
  position: absolute;
  top: clamp(28px, 4vw, 48px);
  left: clamp(16px, 3vw, 44px);
  z-index: -1;
  width: clamp(40px, 6vw, 84px);
  opacity: 0.7;
  height: auto;
}

.mv .mkt__mark path {
  fill: none;
  stroke: var(--mv-marker);
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 9;
}

.mv .mkt__item + .mkt__item {
  margin-top: clamp(48px, 6vw, 80px);
}

.mv .mkt__quote {
  margin: 0;
}

.mv .mkt__quote p {
  margin: 0;
  color: var(--mv-ink);
  font: 600 clamp(1.75rem, 4vw, 3.25rem) / 1.12 var(--mv-font-display);
  letter-spacing: -0.03em;
  text-wrap: balance;
}

.mv .mkt__who {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 14px;
  margin-top: clamp(24px, 3vw, 36px);
}

.mv .mkt__logo-link {
  display: inline-flex;
  flex: none;
  border-radius: 14px;
  transition: opacity 0.2s ease;
}

.mv a.mkt__logo-link:hover {
  opacity: 0.8;
}

.mv a.mkt__logo-link:focus-visible {
  outline: 2px solid var(--mv-accent);
  outline-offset: 6px;
}

.mv .mkt__logo {
  display: block;
  width: auto;
  height: 56px;
}

/* Wide screens: the logo signs the card from its top-right corner, level with the quote mark,
   and the quote keeps clear of it */
@media (min-width: 720px) {
  .mv .mkt__logo-link {
    position: absolute;
    top: clamp(28px, 4vw, 48px);
    right: clamp(28px, 4vw, 48px);
  }

  .mv .mkt__logo {
    height: 64px;
  }

  .mv .mkt__item:has(.mkt__logo-link) .mkt__quote {
    padding-right: 120px;
  }

  /* Nothing else in the credit: drop its empty row */
  .mv .mkt__who:not(:has(> :not(.mkt__logo-link))) {
    margin-top: 0;
  }
}

.mv .mkt__photo {
  flex: none;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  object-fit: cover;
}

.mv .mkt__name {
  color: var(--mv-ink);
  font: 600 1rem / 1.3 var(--s-font-sans);
}

.mv .mkt__role {
  color: var(--mv-ink-3);
  font: 500 0.8125rem / 1.3 var(--mv-font-mono);
  letter-spacing: 0.02em;
  font-variant-numeric: tabular-nums;
}
</style>
