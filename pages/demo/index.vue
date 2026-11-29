<template>
  <div class="ds-root s-c dmc">
    <header class="dmc__top">
      <a :href="homeHref" class="dmc__brand" aria-label="Storvv home">
        <img src="/brand/storvv-logo.png" alt="" width="96" height="26" class="dmc__logo" />
        <img
          src="/brand/storvv-logo-reversed.png"
          alt=""
          width="96"
          height="26"
          class="dmc__logo dmc__logo--dark"
        />
      </a>
    </header>

    <main class="dmc__main">
      <p class="dmc__eyebrow">Try Storvv</p>
      <h1 class="dmc__title">
        Look around a real shop.
        <span>No sign-up needed.</span>
      </h1>
      <p class="dmc__lede">
        Pick how you'd like to explore. Everything is sample data, saved only in this browser.
      </p>

      <p v-if="lockedNote" class="dmc__note" role="status">
        The full tour opens on a walkthrough call. Try the quick look now, or book a time with us.
      </p>

      <ol class="dmc__doors">
        <li class="dmc__door">
          <p class="dmc__index">
            <span>01</span>
            <span>Open to everyone</span>
          </p>
          <Store class="dmc__icon" :size="30" :stroke-width="1.6" aria-hidden="true" />
          <h2 class="dmc__name">Quick look</h2>
          <p class="dmc__text">
            One phone and gadget shop in Lagos, on the free plan. Ring up a sale, add stock and send
            a receipt in a couple of minutes.
          </p>
          <ul class="dmc__list">
            <li>
              <Check :size="16" :stroke-width="2" aria-hidden="true" />One shop, ready to sell
            </li>
            <li>
              <Check :size="16" :stroke-width="2" aria-hidden="true" />Inventory, sales and receipts
            </li>
            <li>
              <Check :size="16" :stroke-width="2" aria-hidden="true" />Your changes stay until you
              reset
            </li>
          </ul>
          <button type="button" class="dmc__btn dmc__btn--primary" @click="open('quick')">
            Open the quick look
            <ArrowRight :size="18" :stroke-width="2" aria-hidden="true" />
          </button>
        </li>

        <li class="dmc__door dmc__door--full">
          <p class="dmc__index">
            <span>02</span>
            <span>{{ hasAccess ? 'Guided' : 'On a walkthrough call' }}</span>
          </p>
          <Building2 class="dmc__icon" :size="30" :stroke-width="1.6" aria-hidden="true" />
          <h2 class="dmc__name">Full tour</h2>
          <p class="dmc__text">
            Three branches, transfers between them, reports, staff roles and every feature, with a
            step-by-step guide through the app.
          </p>
          <ul class="dmc__list">
            <li>
              <Check :size="16" :stroke-width="2" aria-hidden="true" />Lagos, Abuja and Port
              Harcourt
            </li>
            <li>
              <Check :size="16" :stroke-width="2" aria-hidden="true" />Every Enterprise feature
            </li>
            <li>
              <Check :size="16" :stroke-width="2" aria-hidden="true" />A guided tour of the app
            </li>
          </ul>
          <button v-if="hasAccess" type="button" class="dmc__btn" @click="open('full')">
            Start the full tour
            <ArrowRight :size="18" :stroke-width="2" aria-hidden="true" />
          </button>
          <template v-else>
            <a :href="walkthroughHref" class="dmc__btn">
              Book a walkthrough
              <ArrowRight :size="18" :stroke-width="2" aria-hidden="true" />
            </a>
            <p class="dmc__hint">
              <Lock :size="14" :stroke-width="2" aria-hidden="true" />
              Have an access link from the Storvv team? Open it to unlock the tour.
            </p>
          </template>
        </li>
      </ol>
    </main>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { ArrowRight, Building2, Check, Lock, Store } from '~/icons'
import { canOpenDemo } from '~/utils/demo-access'
import { type DemoVariant } from '~/utils/demo-mode'
import { SITE_URL } from '~/utils/marketing-seo'

definePageMeta({ layout: false })
useHead({
  title: 'Try the demo - Storvv',
  meta: [
    {
      name: 'description',
      content:
        'Try Storvv with no sign-up: a quick look at one shop, or the full guided tour of every branch.',
    },
  ],
})

const route = useRoute()
const demoAccessKey = String(useRuntimeConfig().public.demoAccessKey || '')

/** Read in the browser, where the remembered access key lives. */
const hasAccess = ref(false)
const onAppHost = ref(false)
onMounted(() => {
  hasAccess.value = canOpenDemo(route.query, demoAccessKey, import.meta.dev)
  onAppHost.value = window.location.hostname.startsWith('app.')
})

const lockedNote = computed(() => route.query.locked === '1' && !hasAccess.value)

// On the app subdomain `/` opens the dashboard, so home and the walkthrough form live on www
const homeHref = computed(() => (onAppHost.value ? `${SITE_URL}/` : '/'))
const walkthroughHref = computed(() =>
  onAppHost.value ? `${SITE_URL}/?walkthrough=demo` : '/?walkthrough=demo'
)

async function open(variant: DemoVariant) {
  const { enterDemoVariant } = await import('~/utils/demo-bridge')
  enterDemoVariant(variant)
  // The full tour starts the guided walkthrough on the overview
  await navigateTo(
    variant === 'full'
      ? { path: '/demo/dashboard', query: { tutorial: 'replay' } }
      : '/demo/dashboard'
  )
}
</script>

<style scoped>
.dmc {
  min-height: 100vh;
  min-height: 100svh;
  background: radial-gradient(
      80% 50% at 50% 0%,
      color-mix(in srgb, #3d63f2 9%, transparent),
      transparent 70%
    ),
    var(--s-bg);
  color: var(--s-text);
}

.dmc__top {
  display: flex;
  justify-content: center;
  padding: 24px 16px 0;
}

.dmc__brand {
  display: inline-flex;
}

.dmc__logo {
  width: auto;
  height: 26px;
}

.dmc__logo--dark {
  display: none;
}

:global(html.dark) .dmc__logo {
  display: none;
}

:global(html.dark) .dmc__logo--dark {
  display: block;
}

.dmc__main {
  max-width: 980px;
  margin: 0 auto;
  padding: clamp(40px, 8vw, 88px) 16px 64px;
  text-align: center;
}

.dmc__eyebrow {
  margin: 0 0 16px;
  color: #3d63f2;
  font: 500 0.75rem / 1 ui-monospace, 'SF Mono', Menlo, monospace;
  letter-spacing: 0.1em;
  text-transform: uppercase;
}

.dmc__title {
  margin: 0;
  font: 800 clamp(2rem, 5vw, 3.25rem) / 1.08 var(--s-font-sans);
  letter-spacing: -0.035em;
  text-wrap: balance;
}

.dmc__title span {
  display: block;
  color: #3d63f2;
}

.dmc__lede {
  max-width: 520px;
  margin: 16px auto 0;
  color: var(--s-text-2);
  font: 400 1.0625rem / 1.6 var(--s-font-sans);
}

.dmc__note {
  max-width: 560px;
  margin: 24px auto 0;
  padding: 12px 16px;
  border-radius: 10px;
  background: color-mix(in srgb, #3d63f2 8%, var(--s-surface));
  box-shadow: inset 0 0 0 1px color-mix(in srgb, #3d63f2 24%, transparent);
  color: var(--s-text);
  font: 500 0.875rem / 1.5 var(--s-font-sans);
}

.dmc__doors {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  margin: clamp(32px, 5vw, 48px) 0 0;
  padding: 0;
  list-style: none;
  text-align: left;
}

.dmc__door {
  display: flex;
  flex-direction: column;
  padding: 28px;
  border-radius: 20px;
  background: var(--s-surface);
  box-shadow: 0 0 0 1px var(--s-line), 0 24px 48px -32px rgb(10 12 20 / 0.25);
}

/* The full tour: the ink panel, lit along its top edge like the featured price plan */
.dmc__door--full {
  position: relative;
  overflow: hidden;
  background: radial-gradient(120% 60% at 50% 0%, rgb(61 99 242 / 0.28), transparent 60%),
    linear-gradient(180deg, #16181f, #0c0d12);
  color: #ffffff;
  box-shadow: 0 0 0 1px rgb(255 255 255 / 0.06), 0 30px 60px -28px rgb(31 50 140 / 0.5);
}

.dmc__door--full::before {
  content: '';
  position: absolute;
  top: 0;
  left: 24px;
  right: 24px;
  height: 1px;
  background: linear-gradient(90deg, transparent, #8ea2ff, #3d63f2, #8ea2ff, transparent);
}

.dmc__index {
  display: flex;
  justify-content: space-between;
  margin: 0 0 24px;
  color: var(--s-text-muted);
  font: 500 0.75rem / 1 ui-monospace, 'SF Mono', Menlo, monospace;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.dmc__door--full .dmc__index {
  color: rgb(255 255 255 / 0.5);
}

.dmc__icon {
  color: #3d63f2;
}

.dmc__door--full .dmc__icon {
  color: #8ea2ff;
}

.dmc__name {
  margin: 14px 0 8px;
  font: 600 1.5rem / 1.2 var(--s-font-sans);
  letter-spacing: -0.02em;
}

.dmc__text {
  margin: 0;
  color: var(--s-text-2);
  font: 400 0.9375rem / 1.6 var(--s-font-sans);
}

.dmc__door--full .dmc__text {
  color: rgb(255 255 255 / 0.74);
}

.dmc__list {
  display: grid;
  gap: 10px;
  margin: 20px 0 28px;
  padding: 20px 0 0;
  border-top: 1px solid var(--s-line);
  list-style: none;
}

.dmc__door--full .dmc__list {
  border-top-color: rgb(255 255 255 / 0.1);
}

.dmc__list li {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  color: var(--s-text-2);
  font: 400 0.9375rem / 1.45 var(--s-font-sans);
}

.dmc__door--full .dmc__list li {
  color: rgb(255 255 255 / 0.8);
}

.dmc__list svg {
  flex: none;
  margin-top: 3px;
  color: #3d63f2;
}

.dmc__door--full .dmc__list svg {
  color: #8ea2ff;
}

.dmc__btn {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  height: 52px;
  margin-top: auto;
  padding: 0 20px;
  border: 0;
  border-radius: 12px;
  background: #ffffff;
  color: #0b0c10;
  font: 600 1rem / 1 var(--s-font-sans);
  text-decoration: none;
  cursor: pointer;
  transition: opacity 0.15s ease;
}

.dmc__btn--primary {
  background: #3d63f2;
  color: #ffffff;
}

.dmc__btn:hover {
  opacity: 0.88;
}

.dmc__btn svg {
  transition: transform 0.2s ease;
}

.dmc__btn:hover svg {
  transform: translateX(3px);
}

.dmc__btn:focus-visible {
  outline: 2px solid #8ea2ff;
  outline-offset: 3px;
}

.dmc__hint {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 14px 0 0;
  color: rgb(255 255 255 / 0.55);
  font: 400 0.8125rem / 1.45 var(--s-font-sans);
}

.dmc__hint svg {
  flex: none;
}

@media (max-width: 719px) {
  .dmc__doors {
    grid-template-columns: 1fr;
  }

  .dmc__door {
    padding: 24px 20px;
  }
}
</style>
