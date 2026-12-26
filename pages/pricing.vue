<template>
  <div>
    <!-- Hero -->
    <section class="mk-hero mk-hero--page" aria-labelledby="pricing-title">
      <div class="mk-hero__backdrop" aria-hidden="true" />
      <div class="mk-container">
        <div class="mk-hero__copy">
          <p class="mk-eyebrow">Pricing</p>
          <h1 id="pricing-title" class="mk-h1 mv-mark-host">
            Free for your <MvMark class="mk-accent">first store.</MvMark>
          </h1>
        </div>
      </div>
    </section>

    <!-- Plans: the billing switch sits right above the prices it changes -->
    <section class="mk-section mvpl" aria-label="Plans and prices">
      <div class="mk-container">
        <div class="mvpl__bar">
          <MkTrialOffer />
          <STabs v-model="cycle" :tabs="cycleTabs" label="Billing cycle">
            <template #tab="{ tab }">
              {{ tab.label }}
              <span
                v-if="CYCLE_SAVINGS[tab.value as SubscriptionBillingCycle]"
                class="mk-tag mk-tag--accent"
              >
                {{ CYCLE_SAVINGS[tab.value as SubscriptionBillingCycle] }}
              </span>
            </template>
          </STabs>
          <p class="mk-hero__note mvpl__note">
            <span class="mk-hero__note-soon"><Globe :size="16" aria-hidden="true" /></span>
            Prices in naira (NGN)
          </p>
        </div>

        <div id="plans" class="mk-plans mk-pricing-plans">
          <article
            v-for="plan in MARKETING_PLANS"
            :key="plan.id"
            class="mk-plan"
            :class="{ 'mk-plan--featured': plan.featured }"
          >
            <span v-if="plan.featured" class="mk-plan__badge">Most popular</span>
            <div>
              <h2 class="mk-plan__name">{{ plan.name }}</h2>
              <p class="mk-plan__for">{{ plan.for }}</p>
            </div>
            <div>
              <p class="mk-plan__price">
                <template v-if="plan.id === 'micro'">
                  <span class="mk-plan__amount">Free</span>
                  <span class="mk-plan__period">forever</span>
                </template>
                <template v-else>
                  <span class="mk-plan__amount">{{ planPrice(plan.id) }}</span>
                  <span v-if="planListPrice(plan.id)" class="mk-plan__list">{{
                    planListPrice(plan.id)
                  }}</span>
                  <span class="mk-plan__period">{{ periodSuffix }}</span>
                </template>
              </p>
              <p class="mk-plan__renew">
                {{
                  plan.id === 'micro'
                    ? 'No card needed'
                    : `Auto-renews ${renewLabel}. Cancel any time.`
                }}
              </p>
            </div>
            <div class="mk-plan__actions">
              <SButton
                :variant="plan.featured ? 'primary' : 'secondary'"
                class="mk-btn"
                block
                :to="signupUrl"
                :data-mk-primary="plan.featured ? '' : undefined"
              >
                {{ plan.cta }}
              </SButton>
              <SButton
                v-if="plan.id === 'micro'"
                variant="ghost"
                class="mk-btn"
                block
                to="?walkthrough=1"
              >
                Book a walkthrough
              </SButton>
            </div>
            <ul class="mk-checks">
              <li v-for="line in PLAN_COPY[plan.id]?.lines" :key="line">
                <Check :size="16" aria-hidden="true" />
                <span>{{ line }}</span>
              </li>
            </ul>
          </article>
        </div>

        <section class="mk-addons" aria-labelledby="addons-title">
          <div class="mk-addons__intro">
            <p class="mk-eyebrow">Enterprise add-ons</p>
            <h2 id="addons-title" class="mk-addons__title">Outgrowing 3 stores or 10 staff?</h2>
          </div>
          <ul class="mk-addons__list">
            <li v-for="addOn in addOns" :key="addOn.kind" class="mk-addon">
              <span class="mk-feature__icon"
                ><component :is="addOn.icon" :size="16" aria-hidden="true"
              /></span>
              <div class="mk-addon__body">
                <p class="mk-addon__name">{{ addOn.name }}</p>
                <p class="mk-addon__note">{{ addOn.note }}</p>
              </div>
              <p class="mk-addon__price">
                <span class="mk-addon__amount">{{ addOnPrice(addOn.kind) }}</span>
                <span class="mk-plan__period">{{ addOn.unit }}</span>
              </p>
            </li>
          </ul>
        </section>

        <ul class="mk-facts" aria-label="Good to know">
          <li v-for="a in assurances" :key="a.label" class="mk-fact">
            <component :is="a.icon" :size="18" aria-hidden="true" />
            {{ a.label }}
          </li>
        </ul>
      </div>
    </section>

    <!-- Compare -->
    <section class="mk-section mk-section--alt" aria-labelledby="compare-title">
      <div class="mk-container">
        <MkSectionHead
          title-id="compare-title"
          eyebrow="Compare plans"
          title="Every plan,"
          accent="side by side."
        />
        <!-- Phones: one plan's column at a time, picked here -->
        <div class="mk-plan-switch" role="group" aria-label="Plan to compare">
          <button
            v-for="(plan, i) in MARKETING_PLANS"
            :key="plan.id"
            type="button"
            class="mk-plan-switch__btn"
            :aria-pressed="comparePlan === i"
            @click="comparePlan = i"
          >
            {{ plan.name }}
          </button>
        </div>
        <div class="mk-table-wrap">
          <table class="mk-table" :data-plan="comparePlan">
            <caption class="ds-sr-only">
              Features included in each plan
            </caption>
            <thead>
              <tr>
                <th scope="col">Feature</th>
                <th
                  v-for="plan in MARKETING_PLANS"
                  :key="plan.id"
                  scope="col"
                  :class="{ 'mk-table__featured': plan.featured }"
                >
                  {{ plan.name }}
                </th>
              </tr>
            </thead>
            <tbody v-for="group in compareGroups" :key="group.label">
              <tr class="mk-table__group">
                <th scope="colgroup" colspan="4">{{ group.label }}</th>
              </tr>
              <tr v-for="row in group.rows" :key="row.label">
                <th scope="row">{{ row.label }}</th>
                <td
                  v-for="(value, i) in row.values"
                  :key="i"
                  :class="{ 'mk-table__featured': i === 1 }"
                >
                  <Check
                    v-if="value === true"
                    :size="18"
                    class="mk-table__yes"
                    aria-label="Included"
                  />
                  <Minus
                    v-else-if="value === false"
                    :size="18"
                    class="mk-table__no"
                    aria-label="Not included"
                  />
                  <template v-else>{{ value }}</template>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
        <p class="mk-note">
          <span class="mk-tag">Coming soon</span>
          Storefront, payment links, and mobile apps. Not in any plan yet.
        </p>
      </div>
    </section>

    <!-- Workspace style -->
    <section class="mk-section" aria-labelledby="workspace-title">
      <div class="mk-container">
        <MkSectionHead
          title-id="workspace-title"
          eyebrow="Workspace style"
          title="Solo or Business?"
          accent="It's free either way."
        />
        <div class="mk-grid mk-grid--2 mk-narrow-grid">
          <article v-for="ws in workspaces" :key="ws.name" class="mk-card mk-reveal">
            <h3 class="mk-card__title">
              <span class="mk-feature__icon"
                ><component :is="ws.icon" :size="16" aria-hidden="true"
              /></span>
              {{ ws.name }}
              <span class="mk-tag">{{ ws.tag }}</span>
            </h3>
            <ul class="mk-navmock" :aria-label="`${ws.name} menu`">
              <li
                v-for="(item, i) in ws.menu"
                :key="item.label"
                class="mk-navmock__item"
                :class="{
                  'mk-navmock__item--active': i === 0,
                  'mk-navmock__item--extra': item.extra,
                }"
              >
                <component :is="item.icon" :size="16" aria-hidden="true" />
                <span class="mk-navmock__label">{{ item.label }}</span>
                <span v-if="item.extra" class="mk-mini__pill mk-mini__pill--accent">Business</span>
              </li>
            </ul>
          </article>
        </div>
      </div>
    </section>

    <!-- Billing FAQ -->
    <section class="mk-section mk-section--alt" aria-labelledby="billing-faq-title">
      <div class="mk-container mk-faq-layout">
        <div class="mk-faq-layout__aside">
          <MkSectionHead
            title-id="billing-faq-title"
            eyebrow="Billing questions"
            title="Straight answers about"
            accent="paying for Storvv."
            align="start"
          >
            <p class="mk-card__text">
              <NuxtLink to="/#faq" class="mk-link">Full FAQ</NuxtLink> ·
              <NuxtLink to="/security" class="mk-link">Security</NuxtLink>
            </p>
          </MkSectionHead>
        </div>
        <MkFaq :items="billingFaq" />
      </div>
    </section>

    <MkCta
      title="Your first store is"
      accent="on us."
      :primary="{ label: 'Create your free store', to: signupUrl }"
      hide-note
    />
  </div>
</template>

<script setup lang="ts">
import MvMark from '~/components/marketing/v2/MvMark.vue'
import { breadcrumbJsonLd, faqJsonLd, softwareJsonLd } from '~/utils/marketing-seo'
import { marketingSoftwareOffers } from '~/composables/useMarketingPricing'
import { useMarketingSeo } from '~/composables/useMarketingSeo'
import type { Component } from 'vue'
import { computed, ref } from 'vue'
import {
  Boxes,
  Building2,
  CalendarClock,
  Check,
  Gift,
  Globe,
  LayoutGrid,
  Minus,
  ReceiptText,
  Rocket,
  ShieldCheck,
  Store,
  UserCog,
  UserPlus,
  UserRound,
  Users,
  UsersRound,
} from '~/icons'
import { getPlanLimits, type SubscriptionAddOnKind } from '~/types/subscription'
import SButton from '~/components/s/SButton.vue'
import STabs from '~/components/s/STabs.vue'
import MkCta from '~/components/marketing/MkCta.vue'
import MkFaq, { type MkFaqItem } from '~/components/marketing/MkFaq.vue'
import MkSectionHead from '~/components/marketing/MkSectionHead.vue'
import MkTrialOffer from '~/components/marketing/MkTrialOffer.vue'
import { getTrialOffer } from '~/utils/trial-offer'
import {
  CYCLE_SAVINGS,
  MARKETING_PLANS,
  useMarketingPricing,
} from '~/composables/useMarketingPricing'
import { useMarketingSignupUrl } from '~/composables/useMarketingSite'
import {
  BILLING_CYCLE_LABELS,
  SUBSCRIPTION_BILLING_CYCLES,
  type SubscriptionBillingCycle,
} from '~/types/subscription-billing'

definePageMeta({ layout: 'marketing' })

const signupUrl = useMarketingSignupUrl()
const { cycle, planPrice, planListPrice, addOnPrice, periodSuffix, renewLabel } =
  useMarketingPricing()

const enterpriseLimits = getPlanLimits('storvv_enterprise')

const addOns: {
  kind: SubscriptionAddOnKind
  icon: Component
  name: string
  note: string
  unit: string
}[] = [
  {
    kind: 'store',
    icon: Store,
    name: 'Extra store',
    note: `A new branch with ${enterpriseLimits.maxStaffPerStore} staff seats included`,
    unit: '/ month',
  },
  {
    kind: 'staff',
    icon: UserPlus,
    name: 'Extra staff seat',
    note: 'One more team member on a store you already have',
    unit: '/ seat / month',
  },
]

const cycleTabs = SUBSCRIPTION_BILLING_CYCLES.map((value) => ({
  value,
  label: BILLING_CYCLE_LABELS[value],
}))

const trialOffer = getTrialOffer()

const assurances: { icon: Component; label: string }[] = [
  ...(trialOffer ? [{ icon: Rocket, label: `${trialOffer.headline} on new accounts` }] : []),
  { icon: Gift, label: 'Micro is free forever' },
  { icon: CalendarClock, label: 'Cancel any time in Settings' },
  { icon: ShieldCheck, label: 'Nothing deleted on downgrade' },
  { icon: Globe, label: 'Prices in your local currency' },
]

type CellValue = boolean | string

const compareGroups = computed<
  {
    label: string
    rows: { label: string; values: [CellValue, CellValue, CellValue] }[]
  }[]
>(() => [
  {
    label: 'Limits',
    rows: [
      { label: 'Stores', values: ['1', '1', 'Up to 3, then add more'] },
      { label: 'Departments', values: ['1', '10', 'Unlimited'] },
      { label: 'Staff', values: ['Up to 2', 'Up to 5', '10 per store, then add seats'] },
      {
        label: `Extra store (${enterpriseLimits.maxStaffPerStore} staff included)`,
        values: [false, false, `${addOnPrice('store')} / month`],
      },
      { label: 'Extra staff seat', values: [false, false, `${addOnPrice('staff')} / month`] },
    ],
  },
  {
    label: 'Everyday selling',
    rows: [
      { label: 'Inventory, categories, and subcategories', values: [true, true, true] },
      { label: 'Quick Sale and Create New Sale', values: [true, true, true] },
      { label: 'Receipts, returns, and customers', values: [true, true, true] },
      { label: 'Low-stock alerts', values: [true, true, true] },
      { label: 'Shareable price list', values: [true, true, true] },
      { label: 'Shop rules for staff', values: [true, true, true] },
    ],
  },
  {
    label: 'Returns & stock losses',
    rows: [
      { label: 'Hold customer returns for inspection', values: [true, true, true] },
      { label: 'Write off damaged or lost stock', values: [true, true, true] },
      { label: 'Reason recorded for every product removed', values: [true, true, true] },
      { label: 'Stock out log', values: ['Last 30 days', 'Full history', 'Full history'] },
      { label: 'Supplier returns and claims', values: [false, true, true] },
      { label: 'Restore a deleted product', values: [false, true, true] },
      { label: 'Stock losses report', values: [false, true, true] },
    ],
  },
  {
    label: 'Insights & control',
    rows: [
      { label: 'Analytics and exports', values: [false, true, true] },
      { label: 'Activity log', values: [false, true, true] },
      { label: 'Sales leads', values: [false, true, true] },
      { label: 'Customer balances', values: [false, true, true] },
      { label: 'Cash-up, stocktake and debtors', values: [false, true, true] },
      { label: 'Stock lent to other sellers', values: [false, true, true] },
      { label: 'Duplicate categories', values: [false, true, true] },
    ],
  },
  {
    label: 'Multi-branch',
    rows: [
      { label: 'Stock transfers', values: [false, false, true] },
      { label: 'Reports across branches', values: [false, false, true] },
      { label: 'Copy from branch', values: [false, false, true] },
      { label: 'Priority support', values: [false, false, true] },
    ],
  },
])

interface Workspace {
  icon: Component
  name: string
  tag: string
  menu: { icon: Component; label: string; extra?: boolean }[]
}

const coreMenu: Workspace['menu'] = [
  { icon: LayoutGrid, label: 'Overview' },
  { icon: Boxes, label: 'Inventory' },
  { icon: ReceiptText, label: 'Sales' },
  { icon: UsersRound, label: 'Customers' },
]

const workspaces: Workspace[] = [
  {
    icon: UserRound,
    name: 'Solo',
    tag: 'Just me',
    menu: coreMenu,
  },
  {
    icon: Users,
    name: 'Business',
    tag: 'Growing team',
    menu: [
      ...coreMenu,
      { icon: UserCog, label: 'Team', extra: true },
      { icon: Building2, label: 'Branches', extra: true },
    ],
  },
]

/** Plan shown in the comparison on phones; starts on the featured plan. */
const comparePlan = ref(
  Math.max(
    0,
    MARKETING_PLANS.findIndex((plan) => plan.featured)
  )
)

/* Each plan's features in gadget-store terms, one line each (limits match useMarketingPricing) */
const PLAN_COPY: Record<string, { lines: string[] }> = {
  micro: {
    lines: [
      '1 store, 2 staff',
      'IMEI and serial tracking',
      'Trade-ins and part payments',
      'Downloadable PDF receipts',
      'Low-stock alerts',
    ],
  },
  medium: {
    lines: [
      '1 store, 5 staff',
      'Reports, PDF and Excel',
      'Cash-up, stocktake and debtors',
      'Stock lent out, tracked back',
      'Customer balance ledger',
      'Activity log of every change',
    ],
  },
  enterprise: {
    lines: [
      '3 branches, 10 staff each',
      'Confirmed stock transfers',
      'Copy categories between branches',
      'Add branches or staff seats',
    ],
  },
}

const billingFaq = computed<MkFaqItem[]>(() => [
  ...(trialOffer
    ? [
        {
          q: 'Is there a free trial?',
          a: `Yes. Enterprise free for ${trialOffer.length}, no card. Then Micro, free forever, unless you pick a plan.`,
        },
      ]
    : []),
  {
    q: 'Is Micro really free?',
    a: 'Yes. Free forever for one store. No card needed.',
  },
  {
    q: 'How do I upgrade and pay?',
    a: 'In Settings, Billing. Pay with Paystack, monthly, quarterly or yearly.',
  },
  {
    q: 'What if I need more than 3 stores or 10 staff?',
    a: `On Enterprise, add a branch for ${addOnPrice('store')} a month (with ${
      enterpriseLimits.maxStaffPerStore
    } staff seats) or a staff seat for ${addOnPrice('staff')} a month.`,
  },
  {
    q: 'Can I cancel any time?',
    a: 'Yes. Turn off auto-renew in Settings. Access lasts until the period ends.',
  },
  {
    q: 'What happens to my data if I downgrade?',
    a: 'Nothing is deleted. You move to Micro limits and keep every record.',
  },
  {
    q: 'Which currency am I billed in?',
    a: 'Naira (NGN). A card in another currency is converted by your bank.',
  },
  {
    q: 'Does Solo or Business change my price?',
    a: 'No. It only changes which menus you see.',
  },
])

useMarketingSeo({
  title: 'Pricing · Storvv',
  description:
    (trialOffer ? `${trialOffer.headline} on every new account. ` : '') +
    'Storvv pricing for gadget stores and any shop with stock: Micro is free forever for one store with IMEI tracking and trade-ins. Medium adds reports, cash-up, debtors and up to 5 staff. Enterprise covers 3 branches with 10 staff each and stock transfers between them, plus extra branches and seats. Cancel anytime.',
  path: '/pricing',
  jsonLd: () => [
    breadcrumbJsonLd('Pricing', '/pricing'),
    softwareJsonLd(marketingSoftwareOffers()),
    faqJsonLd(billingFaq.value),
  ],
})
</script>
