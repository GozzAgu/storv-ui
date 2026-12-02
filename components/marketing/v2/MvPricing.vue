<template>
  <section id="pricing" class="mv-section mkp mvp" aria-labelledby="mvp-title">
    <div class="mk-container">
      <div class="mvp__head">
        <div>
          <p class="mv-eyebrow">Pricing</p>
          <h2 id="mvp-title" class="mv-h2">Start free. Every price is on this page.</h2>
          <p class="mv-lede">Prices in naira. Change or cancel your plan any time.</p>
        </div>
        <div class="mvp__aside">
          <MkTrialOffer />
          <!-- Billing term: prices below follow it -->
          <div class="mvp__cycle" role="radiogroup" aria-label="Billing term">
            <button
              v-for="option in cycles"
              :key="option.id"
              type="button"
              role="radio"
              class="mvp__cycle-btn"
              :aria-checked="cycle === option.id"
              @click="cycle = option.id"
            >
              {{ option.label }}
              <span v-if="CYCLE_SAVINGS[option.id]" class="mvp__save">{{
                CYCLE_SAVINGS[option.id]
              }}</span>
            </button>
          </div>
        </div>
      </div>

      <ol ref="plansEl" class="mkp__plans" @scroll.passive="onPlansScroll">
        <li
          v-for="(plan, i) in MARKETING_PLANS"
          :key="plan.id"
          class="mkp__plan"
          :class="{ 'is-featured': plan.featured }"
        >
          <p class="mkp__index">
            <span>{{ String(i + 1).padStart(2, '0') }}</span>
            <span v-if="plan.featured" class="mkp__tag">Most popular</span>
          </p>
          <h3 class="mkp__name">{{ plan.name }}</h3>
          <p class="mkp__for">{{ plan.for }}</p>
          <p class="mkp__price">
            <template v-if="plan.id === 'micro'">
              <span class="mkp__amount">Free</span>
              <span class="mkp__period">forever</span>
            </template>
            <template v-else>
              <span class="mkp__amount"
                ><span class="mkp__cur">{{ priceParts(planPrice(plan.id)).symbol }}</span
                >{{ priceParts(planPrice(plan.id)).value }}</span
              >
              <span class="mkp__period">{{ periodSuffix }}</span>
            </template>
          </p>
          <p class="mkp__terms">
            <template v-if="plan.id === 'micro'">No card needed</template>
            <template v-else>
              Billed {{ renewLabel }} · cancel any time
              <s v-if="planListPrice(plan.id)" class="mvp__list">{{ planListPrice(plan.id) }} </s>
            </template>
          </p>
          <ul class="mkp__list">
            <li v-for="line in plan.highlights" :key="line">
              <Check :size="16" :stroke-width="2" aria-hidden="true" />
              {{ line }}
            </li>
          </ul>
          <NuxtLink :to="signupUrl" class="mkp__btn">
            {{ plan.cta }}
            <ArrowRight :size="16" :stroke-width="2" aria-hidden="true" />
          </NuxtLink>
        </li>
      </ol>
      <div class="mkp__pager" aria-hidden="true">
        <span
          v-for="(plan, i) in MARKETING_PLANS"
          :key="plan.id"
          class="mkp__pager-dot"
          :class="{ 'is-on': planInView === i }"
        />
        <span class="mkp__pager-label">{{ MARKETING_PLANS[planInView]?.name }}</span>
      </div>

      <p class="mvp__addons">
        Growing past your plan? On Enterprise, add a store for
        <b class="mv-num">{{ addOnPrice('store') }}</b> or a staff seat for
        <b class="mv-num">{{ addOnPrice('staff') }}</b> a month.
        <NuxtLink to="/pricing" class="mv-link mvp__compare">
          Compare every plan
          <ArrowRight :size="16" :stroke-width="2" aria-hidden="true" />
        </NuxtLink>
      </p>
    </div>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { ArrowRight, Check } from '~/icons'
import MkTrialOffer from '~/components/marketing/MkTrialOffer.vue'
import {
  CYCLE_SAVINGS,
  MARKETING_PLANS,
  useMarketingPricing,
} from '~/composables/useMarketingPricing'
import { useMarketingSignupUrl } from '~/composables/useMarketingSite'
import type { SubscriptionBillingCycle } from '~/utils/subscription-billing'

const signupUrl = useMarketingSignupUrl()
const { cycle, planPrice, planListPrice, addOnPrice, periodSuffix, renewLabel } =
  useMarketingPricing()

const cycles: { id: SubscriptionBillingCycle; label: string }[] = [
  { id: 'monthly', label: 'Monthly' },
  { id: 'quarterly', label: 'Quarterly' },
  { id: 'yearly', label: 'Yearly' },
]

/** "₦15,000" → symbol "₦", value "15,000", so the symbol can sit small beside the figure */
function priceParts(price: string) {
  const match = price.match(/^(\D*)(.*)$/)
  return { symbol: match?.[1]?.trim() ?? '', value: match?.[2] ?? price }
}

// Phones: the plans sit in a swipeable row that opens on the featured plan
const plansEl = ref<HTMLElement | null>(null)
const planInView = ref(
  Math.max(
    0,
    MARKETING_PLANS.findIndex((plan) => plan.featured)
  )
)
function onPlansScroll() {
  const el = plansEl.value
  const first = el?.firstElementChild as HTMLElement | null
  if (!el || !first) return
  const step = first.offsetWidth + parseFloat(getComputedStyle(el).columnGap || '0')
  planInView.value = Math.min(MARKETING_PLANS.length - 1, Math.round(el.scrollLeft / step))
}
onMounted(() => {
  const el = plansEl.value
  if (!el || el.scrollWidth <= el.clientWidth) return
  const featured = el.children[planInView.value] as HTMLElement | undefined
  if (featured) el.scrollLeft = featured.offsetLeft - (el.clientWidth - featured.offsetWidth) / 2
})
</script>

<style>
.mv .mvp__head {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
  gap: 24px 48px;
  align-items: end;
  margin-bottom: clamp(32px, 4vw, 48px);
}

.mv .mvp__aside {
  display: grid;
  justify-items: end;
  gap: 14px;
}

.mv .mvp .mk-trial-offer {
  margin: 0;
  padding: 10px 14px;
  border-radius: var(--mv-radius-s);
  background: var(--mv-surface);
  box-shadow: inset 0 0 0 1px var(--mv-line);
}

/* Billing term switch */
.mv .mvp__cycle {
  display: inline-flex;
  gap: 2px;
  padding: 3px;
  border-radius: 10px;
  background: var(--mv-surface);
  box-shadow: inset 0 0 0 1px var(--mv-line);
}

.mv .mvp__cycle-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 14px;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: var(--mv-ink-2);
  font: 500 0.875rem / 1 var(--s-font-sans);
  cursor: pointer;
}

.mv .mvp__cycle-btn[aria-checked='true'] {
  background: var(--mv-navy);
  color: #ffffff;
}

.mv .mvp__save {
  padding: 3px 6px;
  border-radius: 4px;
  background: color-mix(in srgb, var(--mv-success) 14%, transparent);
  color: var(--mv-success);
  font: 600 0.6875rem / 1 var(--s-font-sans);
}

.mv .mvp__cycle-btn[aria-checked='true'] .mvp__save {
  background: rgb(255 255 255 / 0.16);
  color: #ffffff;
}

.mv .mvp__list {
  margin-left: 6px;
  opacity: 0.8;
}

.mv .mvp__addons {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 24px;
  margin: 28px 0 0;
  padding: 18px 22px;
  border-radius: var(--mv-radius-m);
  background: var(--mv-surface);
  box-shadow: inset 0 0 0 1px var(--mv-line);
  color: var(--mv-ink-2);
  font: 400 0.9375rem / 1.5 var(--s-font-sans);
}

.mv .mvp__addons b {
  color: var(--mv-ink);
}

html.dark .mv .mvp__cycle-btn[aria-checked='true'] {
  background: var(--mv-accent);
  color: #0b0c10;
}

@media (max-width: 899px) {
  .mv .mvp__head {
    grid-template-columns: minmax(0, 1fr);
    align-items: start;
  }

  .mv .mvp__aside {
    justify-items: start;
  }
}

/* Narrow phones: the billing switch fills the width, savings under each label */
@media (max-width: 479px) {
  .mv .mvp__aside {
    justify-items: stretch;
  }

  .mv .mvp__cycle {
    display: flex;
    width: 100%;
  }

  .mv .mvp__cycle-btn {
    flex: 1 1 0;
    flex-direction: column;
    justify-content: center;
    gap: 4px;
    height: auto;
    min-height: 44px;
    padding: 6px 4px;
  }
}
</style>
