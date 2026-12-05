<template>
  <article v-if="guide" class="gd" aria-labelledby="guide-title">
    <header class="mk-hero mk-hero--page">
      <div class="mk-hero__backdrop" aria-hidden="true" />
      <div class="mk-container">
        <div class="mk-hero__copy">
          <p class="mk-eyebrow">
            <NuxtLink to="/guides" class="gd__crumb">Guides</NuxtLink>
            · {{ guide.minutes }} min read
          </p>
          <h1 id="guide-title" class="mk-h1">{{ guide.title }}</h1>
          <p class="mk-lede">{{ guide.intro }}</p>
          <a v-if="guide.download" :href="guide.download.href" class="gd__download" download>
            <Download :size="18" :stroke-width="2" aria-hidden="true" />
            {{ guide.download.label }}
          </a>
          <p v-if="guide.download" class="gd__download-note">{{ guide.download.note }}</p>
        </div>
      </div>
    </header>

    <div class="mk-section">
      <div class="mk-container gd__body">
        <section v-for="section in guide.sections" :key="section.heading" class="gd__section">
          <h2 class="gd__h2">{{ section.heading }}</h2>
          <p v-for="(paragraph, i) in section.paragraphs ?? []" :key="i" class="gd__p">
            {{ paragraph }}
          </p>
          <ul v-if="section.list" class="gd__list">
            <li v-for="item in section.list" :key="item">{{ item }}</li>
          </ul>
        </section>

        <aside class="gd__cta" aria-label="Try Storvv">
          <p class="gd__cta-title">Free for your first store.</p>
          <p class="gd__p">
            Storvv tracks every device by IMEI, takes trade-ins and part payments, and gives you
            every receipt as a PDF.
          </p>
          <div class="gd__cta-actions">
            <NuxtLink :to="signupUrl" class="gd__btn">
              Start free
              <ArrowRight :size="16" :stroke-width="2" aria-hidden="true" />
            </NuxtLink>
            <a :href="whatsapp" class="gd__link" target="_blank" rel="noopener">
              Or ask us on WhatsApp
            </a>
          </div>
        </aside>

        <nav v-if="others.length" class="gd__more" aria-label="More guides">
          <p class="gd__more-title">More guides</p>
          <ul>
            <li v-for="other in others" :key="other.slug">
              <NuxtLink :to="`/guides/${other.slug}`">{{ other.title }}</NuxtLink>
            </li>
          </ul>
        </nav>
      </div>
    </div>
  </article>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ArrowRight, Download } from '~/icons'
import { useMarketingSeo } from '~/composables/useMarketingSeo'
import { useMarketingSignupUrl } from '~/composables/useMarketingSite'
import { GUIDES, findGuide } from '~/utils/guides'
import { SITE_NAME, SITE_URL, SHARE_IMAGE, canonicalUrl } from '~/utils/marketing-seo'
import { storvvWhatsappLink } from '~/utils/storvv-whatsapp'

definePageMeta({ layout: 'marketing' })

const route = useRoute()
const slug = String(route.params.slug ?? '')
const guide = findGuide(slug)
if (!guide) {
  throw createError({ statusCode: 404, statusMessage: 'Guide not found', fatal: true })
}

const signupUrl = useMarketingSignupUrl()
const whatsapp = storvvWhatsappLink(`Hi Storvv, I read your guide "${guide.title}".`)
const others = computed(() => GUIDES.filter((other) => other.slug !== slug))

const path = `/guides/${guide.slug}`
useMarketingSeo({
  title: `${guide.title} · Storvv`,
  description: guide.description,
  path,
  jsonLd: [
    {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: guide.title,
      description: guide.description,
      datePublished: guide.published,
      dateModified: guide.published,
      image: SHARE_IMAGE.url,
      mainEntityOfPage: canonicalUrl(path),
      author: { '@type': 'Organization', name: SITE_NAME, url: `${SITE_URL}/` },
      publisher: { '@type': 'Organization', name: SITE_NAME, url: `${SITE_URL}/` },
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/` },
        { '@type': 'ListItem', position: 2, name: 'Guides', item: canonicalUrl('/guides') },
        { '@type': 'ListItem', position: 3, name: guide.title, item: canonicalUrl(path) },
      ],
    },
  ],
})
</script>

<style scoped>
.gd__crumb {
  color: inherit;
}

.gd__download {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 48px;
  margin-top: 24px;
  padding: 0 20px;
  border-radius: 10px;
  background: var(--mk-logo-deep, #3d63f2);
  color: #ffffff;
  font: 600 0.9375rem / 1 var(--s-font-sans);
  text-decoration: none;
}

.gd__download:hover {
  opacity: 0.9;
}

.gd__download-note {
  margin: 10px 0 0;
  color: var(--s-text-muted);
  font: 400 0.875rem / 1.4 var(--s-font-sans);
}

.gd__body {
  max-width: 720px;
}

.gd__section + .gd__section {
  margin-top: 40px;
}

.gd__h2 {
  margin: 0 0 14px;
  color: var(--s-text);
  font: 700 1.5rem / 1.25 var(--s-font-sans);
  letter-spacing: -0.02em;
}

.gd__p {
  margin: 0 0 14px;
  color: var(--s-text-2);
  font: 400 1.0625rem / 1.65 var(--s-font-sans);
}

.gd__list {
  display: grid;
  gap: 10px;
  margin: 0 0 14px;
  padding-left: 22px;
  color: var(--s-text-2);
  font: 400 1.0625rem / 1.6 var(--s-font-sans);
}

.gd__cta {
  margin-top: 48px;
  padding: 24px;
  border-radius: 14px;
  background: var(--s-surface);
  box-shadow: 0 0 0 1px var(--s-line);
}

.gd__cta-title {
  margin: 0 0 8px;
  color: var(--s-text);
  font: 700 1.25rem / 1.25 var(--s-font-sans);
}

.gd__cta-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 20px;
  margin-top: 6px;
}

.gd__btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 44px;
  padding: 0 18px;
  border-radius: 10px;
  background: var(--s-text);
  color: var(--mk-page, #ffffff);
  font: 600 0.9375rem / 1 var(--s-font-sans);
  text-decoration: none;
}

.gd__link {
  color: #1f9d55;
  font: 600 0.9375rem / 1 var(--s-font-sans);
}

.gd__more {
  margin-top: 40px;
}

.gd__more-title {
  margin: 0 0 10px;
  color: var(--s-text-muted);
  font: 600 0.8125rem / 1 var(--s-font-sans);
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.gd__more ul {
  display: grid;
  gap: 10px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.gd__more a {
  color: var(--mk-logo-deep, #3d63f2);
  font: 500 1rem / 1.4 var(--s-font-sans);
}

:global(html.dark) .gd__more a {
  color: var(--mk-logo-light, #8ea2ff);
}
</style>
