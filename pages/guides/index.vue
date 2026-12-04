<template>
  <div>
    <section class="mk-hero mk-hero--page" aria-labelledby="guides-title">
      <div class="mk-hero__backdrop" aria-hidden="true" />
      <div class="mk-container">
        <div class="mk-hero__copy">
          <p class="mk-eyebrow">Guides</p>
          <h1 id="guides-title" class="mk-h1">Run a tighter gadget shop.</h1>
          <p class="mk-lede">
            Practical guides for phone, laptop and gadget dealers. Free to read, no sign up.
          </p>
        </div>
      </div>
    </section>

    <section class="mk-section mk-section--alt" aria-label="All guides">
      <div class="mk-container">
        <ul class="gd-list">
          <li v-for="guide in GUIDES" :key="guide.slug">
            <NuxtLink :to="`/guides/${guide.slug}`" class="gd-card">
              <span class="gd-card__meta">
                {{ guide.minutes }} min read<template v-if="guide.download">
                  · Free download</template
                >
              </span>
              <span class="gd-card__title">{{ guide.title }}</span>
              <span class="gd-card__text">{{ guide.description }}</span>
              <span class="gd-card__more">
                Read the guide <ArrowRight :size="16" :stroke-width="2" aria-hidden="true" />
              </span>
            </NuxtLink>
          </li>
        </ul>
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
import { ArrowRight } from '~/icons'
import { useMarketingSeo } from '~/composables/useMarketingSeo'
import { GUIDES } from '~/utils/guides'
import { breadcrumbJsonLd, canonicalUrl } from '~/utils/marketing-seo'

definePageMeta({ layout: 'marketing' })

useMarketingSeo({
  title: 'Guides for phone and gadget shops · Storvv',
  description:
    'Free guides for phone, laptop and gadget dealers in Nigeria: tracking phones by IMEI, trade-ins, stock lists in Excel and choosing a POS.',
  path: '/guides',
  jsonLd: [
    breadcrumbJsonLd('Guides', '/guides'),
    {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      itemListElement: GUIDES.map((guide, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        url: canonicalUrl(`/guides/${guide.slug}`),
        name: guide.title,
      })),
    },
  ],
})
</script>

<style scoped>
.gd-list {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.gd-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  height: 100%;
  padding: 24px;
  border-radius: 14px;
  background: var(--s-surface);
  box-shadow: 0 0 0 1px var(--s-line);
  color: inherit;
  text-decoration: none;
  transition: box-shadow 0.15s ease;
}

.gd-card:hover {
  box-shadow: 0 0 0 1px var(--mk-logo-deep, #3d63f2);
}

.gd-card__meta {
  color: var(--s-text-muted);
  font: 500 0.8125rem / 1 var(--s-font-sans);
}

.gd-card__title {
  color: var(--s-text);
  font: 650 1.25rem / 1.25 var(--s-font-sans);
  letter-spacing: -0.015em;
}

.gd-card__text {
  color: var(--s-text-2);
  font: 400 0.9375rem / 1.5 var(--s-font-sans);
}

.gd-card__more {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-top: auto;
  padding-top: 6px;
  color: var(--mk-logo-deep, #3d63f2);
  font: 600 0.9375rem / 1 var(--s-font-sans);
}

:global(html.dark) .gd-card__more {
  color: var(--mk-logo-light, #8ea2ff);
}

@media (max-width: 719px) {
  .gd-list {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
