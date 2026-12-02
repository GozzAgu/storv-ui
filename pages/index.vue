<template>
  <div>
    <MkHero compact>
      <template #showcase>
        <MvShowcase />
      </template>
    </MkHero>

    <MvConnect />

    <MvCompare />

    <MvCapabilities />

    <MvSetup />

    <MkIntro />

    <MvBranches />

    <MvTrust />

    <!-- Hidden until real customer quotes are added (utils/testimonials.ts) -->
    <MkTestimonials />

    <MvPricing />

    <section id="faq" class="mv-section mvq" aria-labelledby="mvq-title">
      <div class="mk-container mvq__grid">
        <div>
          <p class="mv-eyebrow">FAQ</p>
          <h2 id="mvq-title" class="mv-h2">Questions, answered.</h2>
          <p id="contact" class="mv-lede">
            Still stuck? We reply the same day.
            <button type="button" class="mvq__contact" @click="contactOpen = true">
              Contact us
            </button>
            or email
            <a href="mailto:hello@storvv.com" class="mvq__contact">hello@storvv.com</a>.
          </p>
        </div>
        <MkFaq :items="HOME_FAQ" />
      </div>
    </section>

    <MkCta
      title="Your first store is"
      accent="on us."
      lede="Set up Micro in about ten minutes, in the browser on the phone or laptop you already have."
      :primary="{ label: 'Create your free store', to: signupUrl }"
      :secondary="{ label: 'Try the demo', to: '/demo' }"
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
import MkCta from '~/components/marketing/MkCta.vue'
import MkTestimonials from '~/components/marketing/MkTestimonials.vue'
import MvShowcase from '~/components/marketing/v2/MvShowcase.vue'
import MvCompare from '~/components/marketing/v2/MvCompare.vue'
import MvCapabilities from '~/components/marketing/v2/MvCapabilities.vue'
import MvTrust from '~/components/marketing/v2/MvTrust.vue'
import MvConnect from '~/components/marketing/v2/MvConnect.vue'
import MvSetup from '~/components/marketing/v2/MvSetup.vue'
import MvBranches from '~/components/marketing/v2/MvBranches.vue'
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
  title: 'Storvv · Point of sale and inventory for shops in every branch',
  description:
    'Point of sale and inventory software for gadget stores, supermarkets, pharmacies and dealers in Nigeria. Sell, track stock across branches and send receipts on WhatsApp. Free for one store.',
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
