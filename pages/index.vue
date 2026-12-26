<template>
  <div class="mv-scrolly">
    <MkHero compact>
      <template #showcase>
        <MvShowcase />
      </template>
    </MkHero>

    <!-- Is this for a shop like mine? -->
    <MvProof />

    <!-- What a day in the product looks like, then the one screen that holds it -->
    <MvCapabilities />
    <MvProductivity />
    <MvScrollBand />

    <!-- How each counter records stock, once the product is clear -->
    <MkIntro />

    <!-- The big scroll moment: fly through everything a shop tracks, into one place -->
    <MvWarp />

    <!-- What this replaces, and the questions owners ask before they switch -->
    <MvConnect />

    <!-- How fast it is to start, then whether the records are safe -->
    <MvSetup />
    <MvTrust />

    <!-- A real customer, the line that makes the price feel small, then the price -->
    <MkTestimonials />
    <MvGrowth />
    <MvPricing />

    <section id="faq" class="mv-section mvq" aria-labelledby="mvq-title">
      <div class="mk-container mvq__grid">
        <div>
          <h2 id="mvq-title" class="mv-h2">Questions, <MvMark>answered.</MvMark></h2>
          <p id="contact" class="mv-lede">
            Still stuck?
            <button type="button" class="mvq__contact" @click="contactOpen = true">
              Contact us
            </button>
          </p>
          <!-- A sample chat: the free WhatsApp help the setup section and FAQ describe -->
          <div class="mvq__chat" aria-hidden="true">
            <div class="mvq__chat-head">
              <span class="mvq__chat-avatar">S</span>
              <span>
                <b>Storvv support</b>
                <small>Replies the same day</small>
              </span>
            </div>
            <p class="mvq__bubble mvq__bubble--in">Can I bring in my stock from Excel?</p>
            <p class="mvq__bubble mvq__bubble--out">
              Yes. Send us the file here and we will import it for you.
            </p>
          </div>
          <a :href="whatsappUrl" class="mvq__wa" target="_blank" rel="noopener noreferrer">
            <MessageCircle :size="18" :stroke-width="2" aria-hidden="true" />
            Ask us on WhatsApp
            <span class="ds-sr-only"> (opens in a new tab)</span>
          </a>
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
import '~/assets/css/marketing-scroll.css'
import MvMark from '~/components/marketing/v2/MvMark.vue'
import { ref } from 'vue'
import SDialog from '~/components/s/SDialog.vue'
import MkHero from '~/components/marketing/MkHero.vue'
import MkIntro from '~/components/marketing/MkIntro.vue'
import MkFaq from '~/components/marketing/MkFaq.vue'
import MkCta from '~/components/marketing/MkCta.vue'
import MkTestimonials from '~/components/marketing/MkTestimonials.vue'
import MvShowcase from '~/components/marketing/v2/MvShowcase.vue'
import MvTrust from '~/components/marketing/v2/MvTrust.vue'
import MvProof from '~/components/marketing/v2/MvProof.vue'
import MvCapabilities from '~/components/marketing/v2/MvCapabilities.vue'
import MvConnect from '~/components/marketing/v2/MvConnect.vue'
import MvSetup from '~/components/marketing/v2/MvSetup.vue'
import MvPricing from '~/components/marketing/v2/MvPricing.vue'
import MvProductivity from '~/components/marketing/v2/MvProductivity.vue'
import MvScrollBand from '~/components/marketing/v2/MvScrollBand.vue'
import MvWarp from '~/components/marketing/v2/MvWarp.vue'
import MvGrowth from '~/components/marketing/v2/MvGrowth.vue'
import { HOME_FAQ } from '~/utils/home-faq'
import { MessageCircle } from '~/icons'
import { storvvWhatsappLink } from '~/utils/storvv-whatsapp'
import { whatsappChatMessage } from '~/utils/whatsapp-chat-message'
import { faqJsonLd, organizationJsonLd, softwareJsonLd, websiteJsonLd } from '~/utils/marketing-seo'
import { marketingSoftwareOffers } from '~/composables/useMarketingPricing'
import { useMarketingSeo } from '~/composables/useMarketingSeo'
import { useMarketingSignupUrl } from '~/composables/useMarketingSite'

definePageMeta({ layout: 'marketing' })

const signupUrl = useMarketingSignupUrl()
const contactOpen = ref(false)
const whatsappUrl = storvvWhatsappLink(whatsappChatMessage('question', '/'))

useMarketingSeo({
  title: 'Storvv · Point of sale and inventory for every kind of business',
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

/* The sample chat: a phone-like card, tilted a touch */
.mv .mvq__chat {
  display: grid;
  gap: 8px;
  max-width: 340px;
  margin-top: 32px;
  padding: 14px;
  border-radius: var(--mv-radius-l);
  background: #efeae2;
  box-shadow: 0 0 0 1px var(--mv-hair), 0 20px 44px -22px rgb(11 18 32 / 0.3);
  transform: rotate(-1.5deg);
}

.mv .mvq__chat-head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: -14px -14px 4px;
  padding: 10px 14px;
  border-radius: var(--mv-radius-l) var(--mv-radius-l) 0 0;
  background: #075e54;
  color: #ffffff;
  font: 400 0.8125rem / 1.25 var(--s-font-sans);
}

.mv .mvq__chat-head span:last-child {
  display: grid;
}

.mv .mvq__chat-head small {
  opacity: 0.8;
}

.mv .mvq__chat-avatar {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 999px;
  background: var(--mv-accent);
  font: 700 0.8125rem / 1 var(--s-font-sans);
}

.mv .mvq__bubble {
  max-width: 85%;
  margin: 0;
  padding: 8px 11px;
  border-radius: 10px;
  color: #0b1220;
  font: 400 0.875rem / 1.4 var(--s-font-sans);
  box-shadow: 0 1px 1px rgb(11 18 32 / 0.08);
}

.mv .mvq__bubble--in {
  justify-self: start;
  border-top-left-radius: 2px;
  background: #ffffff;
}

.mv .mvq__bubble--out {
  justify-self: end;
  border-top-right-radius: 2px;
  background: #d9fdd3;
}

.mv .mvq__wa {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin-top: 24px;
  color: var(--mv-success);
  font: 600 0.9375rem / 1 var(--s-font-sans);
  text-decoration: none;
}

.mv .mvq__wa:hover {
  text-decoration: underline;
  text-underline-offset: 4px;
}

@media (max-width: 899px) {
  .mv .mvq__chat {
    display: none;
  }

  .mv .mvq__grid {
    grid-template-columns: 1fr;
  }

  .mv .mvq__grid > :first-child {
    position: static;
  }
}
</style>
