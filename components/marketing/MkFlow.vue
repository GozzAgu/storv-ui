<template>
  <section id="how-it-works" class="mk-section mkf" aria-labelledby="mkf-title">
    <div class="mk-container">
      <MkSectionHead
        title-id="mkf-title"
        eyebrow="How it works"
        title="From delivery to daily report,"
        accent="in one system."
        lede="Follow your stock from the day it arrives to the report that shows it sold. Nothing is typed twice."
        align="start"
      />

      <div class="mkflow">
        <!-- The five steps as a timeline; the open one shows its screen on the right -->
        <ol class="mkflow__steps">
          <li
            v-for="(step, i) in steps"
            :id="`flow-${step.id}`"
            :key="step.id"
            class="mkflow__step"
            :class="{ 'is-open': active === i, 'is-done': i < active }"
          >
            <button
              :id="`flow-tab-${step.id}`"
              type="button"
              class="mkflow__head"
              :aria-expanded="active === i"
              :aria-controls="`flow-detail-${step.id}`"
              @click="active = i"
            >
              <span class="mkflow__num">{{ String(i + 1).padStart(2, '0') }}</span>
              <span class="mkflow__title">{{ step.title }}</span>
            </button>
            <div
              :id="`flow-detail-${step.id}`"
              class="mkflow__detail"
              role="region"
              :aria-labelledby="`flow-tab-${step.id}`"
              :hidden="active !== i"
            >
              <p class="mkflow__text">{{ step.text }}</p>
              <span v-if="step.plan" class="mkflow__plan">{{ step.plan }}</span>
            </div>
          </li>
        </ol>

        <figure class="mkflow__shot" :class="`mk-tint--${current.tint}`">
          <Transition name="mkw-photo">
            <img
              :key="current.id"
              class="mkflow__img"
              :src="current.src"
              :alt="current.alt"
              width="1440"
              height="900"
              loading="lazy"
              decoding="async"
            />
          </Transition>
        </figure>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import MkSectionHead from '~/components/marketing/MkSectionHead.vue'

const steps = [
  {
    id: 'stock',
    tint: 'sand',
    short: 'Add stock',
    title: 'Add and organise your stock',
    text: 'Type products in, scan barcodes with your phone camera, or import an Excel list. Group them by category for each branch and set a low-stock level.',
    src: '/marketing/app/inventory.webp',
    alt: 'Storvv inventory for the Lagos branch: categories with stock value, item counts and a low-stock flag',
  },
  {
    id: 'sell',
    tint: 'peach',
    short: 'Sell',
    title: 'Ring it up at the till',
    text: "Take cash, transfer, card or a split and send the receipt on WhatsApp. If the internet drops, keep selling: sales sync when you're back online.",
    src: '/marketing/app/sales.webp',
    alt: 'Storvv sales: receipts with customers, items, totals, profit and payment status',
  },
  {
    id: 'update',
    tint: 'rose',
    short: 'Everything updates',
    title: 'Everything updates at once',
    text: "Stock drops, the receipt goes out and the customer's balance changes the moment you finish a sale.",
    plan: 'Balances on Medium',
    src: '/marketing/app/customers.webp',
    alt: 'Storvv customers with orders, total spent and the balance each one owes',
  },
  {
    id: 'move',
    tint: 'sage',
    short: 'Transfer & reorder',
    title: 'Move stock where it sells',
    text: 'Send stock between branches with approvals, and export a reorder list of everything running low.',
    plan: 'Transfers on Medium',
    src: '/marketing/app/branches.webp',
    alt: 'Storvv transfers: stock moving between branches with approval status',
  },
  {
    id: 'report',
    tint: 'sky',
    short: 'Reports',
    title: 'See what is working',
    text: "Today's revenue, top products and low stock on every plan, with full reports by branch and staff on Medium.",
    src: '/marketing/app/overview.webp',
    alt: "Storvv overview with today's revenue, recent sales and items that need attention",
  },
]

const active = ref(0)
const current = computed(() => steps[active.value]!)

// Fetch every step's screen once the section is near, so switching shows it at once
let observer: IntersectionObserver | null = null
onMounted(() => {
  const section = document.getElementById('how-it-works')
  if (!section || !('IntersectionObserver' in window)) return
  observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      for (const step of steps) new Image().src = step.src
      observer?.disconnect()
    },
    { rootMargin: '400px 0px' }
  )
  observer.observe(section)
})
onUnmounted(() => observer?.disconnect())
</script>
