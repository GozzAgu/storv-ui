<template>
  <!-- A quiet, text-only section: the customer's words, large, and who said them. Nothing else. -->
  <section v-if="items.length" class="mv-section mkt" aria-labelledby="mkt-title">
    <div class="mk-container">
      <!-- The Storvv divider: a pause before the customer's words -->
      <div class="mkt__divider" aria-hidden="true" />
      <h2 id="mkt-title" class="mv-eyebrow">From a customer</h2>
      <figure v-for="item in items" :key="item.business" class="mkt__item">
        <blockquote class="mkt__quote">
          <p>“{{ item.quote }}”</p>
        </blockquote>
        <figcaption class="mkt__who">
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
            v-if="item.url"
            :href="item.url"
            class="mkt__name mkt__link"
            target="_blank"
            rel="noopener noreferrer"
            >{{ item.business }}<span class="mkt__ext" aria-hidden="true">↗</span
            ><span class="ds-sr-only"> (opens in a new tab)</span></a
          >
          <span v-else-if="!item.name" class="mkt__name">{{ item.business }}</span>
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

.mv .mkt__item {
  max-width: 980px;
  margin: 0;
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
