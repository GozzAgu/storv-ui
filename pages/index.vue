<template>
  <div>
    <MkHero compact>
      <template #showcase>
        <MvShowcase />
      </template>
    </MkHero>

    <MvProof />

    <MvConnect />

    <MvCapabilities />

    <MvTryIt />

    <MkIntro />

    <MvSetup />

    <MvTrust />

    <!-- Real customer quotes from utils/testimonials.ts; hidden when the list is empty -->
    <MkTestimonials />

    <!-- The brand film, full screen on a loop: a pause that sums up the page before the price -->
    <MkAboutFilm />

    <MvPricing />

    <section id="faq" class="mv-section mvq" aria-labelledby="mvq-title">
      <div class="mk-container mvq__grid">
        <div>
          <h2 id="mvq-title" class="mv-h2">Questions, answered.</h2>
          <p id="contact" class="mv-lede">
            Still stuck?
            <button type="button" class="mvq__contact" @click="contactOpen = true">
              Contact us
            </button>
          </p>
        </div>
        <MkFaq :items="HOME_FAQ" />
      </div>
    </section>

    <MkCta
      title="Your first store is"
      accent="on us."
      :primary="{ label: 'Create your free store', to: signupUrl }"
      :secondary="{ label: 'Try the demo', to: '/demo' }"
      hide-note
    />

    <SDialog v-model:open="contactOpen" title="Contact us" size="lg">
      <iframe
        v-if="contactOpen"
        src="https://forms.fillout.com/t/89G44ZqC6Zus"
        title="Contact form"
        class="mk-contact-frame"
      />
    </SDialog>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import SDialog from '~/components/s/SDialog.vue'
import MkHero from '~/components/marketing/MkHero.vue'
import MkIntro from '~/components/marketing/MkIntro.vue'
import MkFaq from '~/components/marketing/MkFaq.vue'
import MkAboutFilm from '~/components/marketing/MkAboutFilm.vue'
import MkCta from '~/components/marketing/MkCta.vue'
import MkTestimonials from '~/components/marketing/MkTestimonials.vue'
import MvShowcase from '~/components/marketing/v2/MvShowcase.vue'
import MvCapabilities from '~/components/marketing/v2/MvCapabilities.vue'
import MvTrust from '~/components/marketing/v2/MvTrust.vue'
import MvProof from '~/components/marketing/v2/MvProof.vue'
import MvConnect from '~/components/marketing/v2/MvConnect.vue'
import MvSetup from '~/components/marketing/v2/MvSetup.vue'
import MvTryIt from '~/components/marketing/v2/MvTryIt.vue'
import MvPricing from '~/components/marketing/v2/MvPricing.vue'
import { HOME_FAQ } from '~/utils/home-faq'
import { faqJsonLd, organizationJsonLd, softwareJsonLd, websiteJsonLd } from '~/utils/marketing-seo'
import { marketingSoftwareOffers } from '~/composables/useMarketingPricing'
import { useMarketingSeo } from '~/composables/useMarketingSeo'
import { useMarketingSignupUrl } from '~/composables/useMarketingSite'

definePageMeta({ layout: 'marketing' })

const signupUrl = useMarketingSignupUrl()
const contactOpen = ref(false)

useMarketingSeo({
  title: 'Storvv · Point of sale and inventory for gadget stores and every retail shop',
  description:
    'Point of sale and inventory software built for phone, laptop and gadget stores in Nigeria, and ready for any shop with stock. Track every item by IMEI, serial or count, take trade-ins and part payments, run every branch and download every receipt as a PDF. Free for one store.',
  path: '/',
  jsonLd: [
    organizationJsonLd(),
    websiteJsonLd(),
    softwareJsonLd(marketingSoftwareOffers()),
    faqJsonLd(HOME_FAQ),
  ],
})
</script>

<style>
.mv .mvq__grid {
  display: grid;
  grid-template-columns: minmax(0, 0.8fr) minmax(0, 1.2fr);
  gap: clamp(32px, 6vw, 96px);
  align-items: start;
}

/* The heading stays in view beside the long list of questions */
.mv .mvq__grid > :first-child {
  position: sticky;
  top: 96px;
}

.mv .mvq__contact {
  padding: 0;
  border: 0;
  background: none;
  color: var(--mv-accent);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}

@media (max-width: 899px) {
  .mv .mvq__grid {
    grid-template-columns: 1fr;
  }

  .mv .mvq__grid > :first-child {
    position: static;
  }
}
</style>
