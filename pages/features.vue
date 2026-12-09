<template>
  <div>
    <!-- Hero -->
    <section class="mk-hero mk-hero--page" aria-labelledby="features-title">
      <div class="mk-hero__backdrop" aria-hidden="true" />
      <div class="mk-container">
        <div class="mk-hero__copy">
          <p class="mk-eyebrow">Features</p>
          <h1 id="features-title" class="mk-h1 mv-mark-host">
            Every tool your shop <MvMark class="mk-accent">runs on.</MvMark>
          </h1>
          <div class="mk-actions mk-actions--center">
            <NuxtLink :to="signupUrl" class="mk-cta-btn" data-mk-primary>
              Create your free store
            </NuxtLink>
            <NuxtLink to="?walkthrough=1" class="mk-pill-link">or book a walkthrough</NuxtLink>
          </div>
        </div>
      </div>
    </section>

    <MkFeatureCarousel class="mk-section--tight-top" />

    <!-- Explorer -->
    <section id="explore" class="mk-section mk-section--tight-top" aria-labelledby="explore-title">
      <div class="mk-container">
        <MkSectionHead title-id="explore-title" title="Pick an area." accent="See what it does." />

        <div class="mk-tabs-row">
          <STabs
            v-model="activeArea"
            :tabs="areaTabs"
            label="Feature areas"
            panel-id="features-panel"
          />
        </div>

        <Transition name="mk-fade" mode="out-in">
          <div
            id="features-panel"
            :key="currentArea.id"
            class="mk-panel mk-panel--center"
            role="tabpanel"
          >
            <div>
              <h3 class="mk-h2 mk-panel__title">{{ currentArea.title }}</h3>
              <ul class="mk-feature-list mk-feature-list--compact">
                <li v-for="item in currentArea.items" :key="item.title" class="mk-feature">
                  <span class="mk-feature__icon">
                    <component :is="item.icon" :size="16" aria-hidden="true" />
                  </span>
                  <div>
                    <p class="mk-feature__title">
                      {{ item.title }}
                      <span class="mk-tag" :class="{ 'mk-tag--accent': item.plan !== 'all' }">
                        {{ planLabels[item.plan] }}
                      </span>
                    </p>
                  </div>
                </li>
              </ul>
            </div>
            <MkFrame
              :src="currentArea.shot"
              :alt="currentArea.shotAlt"
              :url="`app.storvv.com/${currentArea.path}`"
            />
          </div>
        </Transition>
      </div>
    </section>

    <!-- Plan ladder -->
    <section class="mk-section mk-section--alt" aria-labelledby="ladder-title">
      <div class="mk-container">
        <MkSectionHead
          title-id="ladder-title"
          title="Start free."
          accent="Add branches as you grow."
        />
        <ol class="mk-grid mk-grid--3 mk-grid--center">
          <li
            v-for="(step, i) in ladder"
            :key="step.name"
            class="mk-card mk-reveal"
            :class="{ 'mk-card--featured': step.featured }"
          >
            <span class="mk-step__num">0{{ i + 1 }}</span>
            <h3 class="mk-h3">{{ step.name }}</h3>
            <p class="mk-card__text">{{ step.scope }}</p>
            <ul class="mk-checks mk-card__checks">
              <li v-for="u in step.unlocks" :key="u">
                <Check :size="16" aria-hidden="true" />
                <span>{{ u }}</span>
              </li>
            </ul>
          </li>
        </ol>
        <p class="mk-hero__note mk-pricing-more">
          <NuxtLink to="/pricing" class="mk-link">
            All prices
            <ArrowRight :size="16" aria-hidden="true" />
          </NuxtLink>
        </p>
      </div>
    </section>

    <!-- Coming soon -->
    <section id="soon" class="mk-section" aria-labelledby="soon-title">
      <div class="mk-container">
        <MkSectionHead title-id="soon-title" title="Coming soon to Storvv" />
        <ul class="mk-grid mk-grid--4 mk-grid--center">
          <li v-for="item in comingSoon" :key="item.title" class="mk-card mk-reveal">
            <span class="mk-card__icon"
              ><component :is="item.icon" :size="20" aria-hidden="true"
            /></span>
            <h3 class="mk-card__title">
              {{ item.title }}
              <span class="mk-tag">Soon</span>
            </h3>
          </li>
        </ul>
      </div>
    </section>

    <MkCta
      title="Run your shop"
      accent="from one place."
      :primary="{ label: 'Create your free store', to: signupUrl }"
      :secondary="{ label: 'See pricing', to: '/pricing' }"
      hide-note
    />
  </div>
</template>

<script setup lang="ts">
import MvMark from '~/components/marketing/v2/MvMark.vue'
import { appShot } from '~/utils/marketing-shots'
import { breadcrumbJsonLd } from '~/utils/marketing-seo'
import { useMarketingSeo } from '~/composables/useMarketingSeo'
import type { Component } from 'vue'
import { computed, ref, watch } from 'vue'
import {
  ArrowLeftRight,
  ArrowRight,
  BarChart3,
  BellRing,
  Building2,
  Check,
  ClipboardList,
  Copy,
  CreditCard,
  FileDown,
  FileSpreadsheet,
  FolderTree,
  Handshake,
  History,
  LayoutGrid,
  ListChecks,
  Repeat,
  Search,
  ShieldCheck,
  ShoppingCart,
  Smartphone,
  Store,
  TabletSmartphone,
  Truck,
  UserCog,
  Users,
  Wallet,
  Zap,
} from '~/icons'
import STabs from '~/components/s/STabs.vue'
import MkCta from '~/components/marketing/MkCta.vue'
import MkFeatureCarousel from '~/components/marketing/MkFeatureCarousel.vue'
import MkFrame from '~/components/marketing/MkFrame.vue'
import MkSectionHead from '~/components/marketing/MkSectionHead.vue'
import { useMarketingSignupUrl } from '~/composables/useMarketingSite'

definePageMeta({ layout: 'marketing' })

const signupUrl = useMarketingSignupUrl()

type Plan = 'all' | 'medium' | 'enterprise'

const planLabels: Record<Plan, string> = {
  all: 'All plans',
  medium: 'Medium+',
  enterprise: 'Enterprise',
}

interface Area {
  id: string
  label: string
  icon: Component
  title: string
  path: string
  shot: string
  shotAlt: string
  items: { icon: Component; title: string; plan: Plan }[]
}

const areas: Area[] = [
  {
    id: 'inventory',
    label: 'IMEI & stock',
    icon: Smartphone,
    title: 'Every unit, by IMEI or serial',
    path: 'inventory',
    shot: appShot('inventory'),
    shotAlt: 'Storvv inventory screen listing categories with item counts and stock value',
    items: [
      { icon: ListChecks, title: 'IMEI and serial per unit', plan: 'all' },
      { icon: ShieldCheck, title: 'Duplicate numbers refused', plan: 'all' },
      { icon: FolderTree, title: 'Spec fields per category', plan: 'all' },
      { icon: BellRing, title: 'Low-stock alerts', plan: 'all' },
      { icon: Truck, title: 'Supplier returns', plan: 'medium' },
    ],
  },
  {
    id: 'sales',
    label: 'Sales',
    icon: ShoppingCart,
    title: 'Sell in seconds',
    path: 'receipts',
    shot: appShot('sales'),
    shotAlt: 'Storvv sales screen showing recent receipts with totals, profit and payment status',
    items: [
      { icon: Zap, title: 'Quick Sale', plan: 'all' },
      { icon: FileDown, title: 'Downloadable PDF receipts', plan: 'all' },
      { icon: FileSpreadsheet, title: 'Warranty terms on receipts', plan: 'all' },
      { icon: Repeat, title: 'Returns and refunds', plan: 'all' },
      { icon: ClipboardList, title: 'Sales leads', plan: 'medium' },
    ],
  },
  {
    id: 'tradeins',
    label: 'Trade-ins',
    icon: Repeat,
    title: 'Swaps and part payments',
    path: 'buybacks',
    shot: appShot('tradeins'),
    shotAlt:
      'Storvv customer trade-ins: an iPhone and accessories taken in from customers, with what was paid and how',
    items: [
      { icon: Repeat, title: 'Customer trade-ins', plan: 'all' },
      { icon: CreditCard, title: 'Trade-in credit on the sale', plan: 'all' },
      { icon: Wallet, title: 'Deposits and part payments', plan: 'all' },
      { icon: Wallet, title: 'Customer balance ledger', plan: 'medium' },
    ],
  },
  {
    id: 'branches',
    label: 'Branches',
    icon: Building2,
    title: 'One stock count, every branch',
    path: 'multi-store-sync',
    shot: appShot('branches'),
    shotAlt: 'Storvv branch transfers screen with stock moving between branches and its status',
    items: [
      { icon: Building2, title: 'A second store', plan: 'medium' },
      { icon: ArrowLeftRight, title: 'Confirmed transfers', plan: 'medium' },
      { icon: Copy, title: 'Copy from branch', plan: 'enterprise' },
      { icon: Handshake, title: 'Stock loans', plan: 'enterprise' },
    ],
  },
  {
    id: 'team',
    label: 'Team',
    icon: Users,
    title: 'The right access for everyone',
    path: 'team',
    shot: appShot('team'),
    shotAlt: 'Storvv team screen showing departments, staff counts and managers',
    items: [
      { icon: UserCog, title: 'Roles', plan: 'all' },
      { icon: FolderTree, title: 'Departments', plan: 'all' },
      { icon: ShieldCheck, title: 'Two-factor sign-in', plan: 'all' },
      { icon: History, title: 'Activity log', plan: 'medium' },
    ],
  },
  {
    id: 'insights',
    label: 'Reports',
    icon: BarChart3,
    title: 'How the shop is doing',
    path: 'dashboard',
    shot: appShot('overview'),
    shotAlt:
      'Storvv overview with revenue, sales today, outstanding balances, low stock and a revenue chart',
    items: [
      { icon: LayoutGrid, title: 'Overview', plan: 'all' },
      { icon: Search, title: 'Global search', plan: 'all' },
      { icon: BarChart3, title: 'Reports', plan: 'medium' },
      { icon: FileSpreadsheet, title: 'PDF and Excel exports', plan: 'medium' },
    ],
  },
]

const areaTabs = areas.map((area) => ({ value: area.id, label: area.label, icon: area.icon }))
const route = useRoute()
/** `?area=sales` (from the header's Features menu) opens that tab */
const areaFromQuery = () => areas.find((area) => area.id === route.query.area)?.id
const activeArea = ref(areaFromQuery() ?? areas[0]!.id)
watch(
  () => route.query.area,
  () => {
    const area = areaFromQuery()
    if (area) activeArea.value = area
  }
)
const currentArea = computed(() => areas.find((area) => area.id === activeArea.value) ?? areas[0]!)

const ladder = [
  {
    name: 'Micro',
    scope: 'Free · 1 store · 2 staff',
    unlocks: ['IMEI, sales and receipts', 'Trade-ins and part payments'],
    featured: false,
  },
  {
    name: 'Medium',
    scope: '2 branches · 5 staff each',
    unlocks: ['Confirmed transfers', 'Reports and balances'],
    featured: true,
  },
  {
    name: 'Enterprise',
    scope: '3 branches · 5 staff each',
    unlocks: ['Stock loans', 'Copy categories between branches'],
    featured: false,
  },
]

const comingSoon: { icon: Component; title: string }[] = [
  {
    icon: Store,
    title: 'Storefront',
  },
  {
    icon: CreditCard,
    title: 'Payment links',
  },
  {
    icon: Smartphone,
    title: 'iOS app',
  },
  {
    icon: TabletSmartphone,
    title: 'Android app',
  },
]

useMarketingSeo({
  title: 'Features · Storvv',
  description:
    'Explore Storvv features: inventory, sales and receipts, analytics, team permissions, and multi-branch tools in one web dashboard. iOS and Android apps are coming soon.',
  path: '/features',
  jsonLd: [breadcrumbJsonLd('Features', '/features')],
})
</script>
