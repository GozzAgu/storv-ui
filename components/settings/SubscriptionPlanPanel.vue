<template>
  <SCard id="settings-subscription" title="Plan & billing">
    <template #actions>
      <SBadge :tone="statusTone" dot>{{ statusLabel }}</SBadge>
    </template>

    <div class="s-plan">
      <div class="s-plan__current">
        <p class="s-plan__name">
          {{ trialSummary ? getPlanDisplayName(trialSummary.plan) : currentSubscriptionLabel }}
        </p>
        <p v-if="billingSummary" class="s-plan__meta">{{ billingSummary }}</p>
        <p v-if="subscriptionRenewalLabel" class="s-plan__meta">{{ subscriptionRenewalLabel }}</p>
        <p v-if="keepsFirstMediumTerms" class="s-plan__meta">
          You keep {{ firstMediumStores }} stores and transfers between them for as long as you stay
          on Medium.
        </p>
        <template v-if="trialSummary">
          <p class="s-plan__meta">{{ trialSummary.daysLeftLabel }}</p>
          <p class="s-plan__meta">{{ trialSummary.endsLabel }}</p>
          <button
            v-if="!planChoiceOpen && (manageOnWeb || changePlanOptions.length > 0)"
            type="button"
            class="s-link s-plan__choose"
            :disabled="disabled"
            @click="planChoiceOpen = true"
          >
            Choose a plan
          </button>
        </template>
      </div>

      <p v-if="trialSummary && planChoiceOpen" class="s-plan__meta">
        A plan starts as soon as you pay and replaces the trial.
      </p>

      <section
        v-if="!planChoiceHidden && manageOnWeb"
        class="s-plan__section"
        aria-labelledby="plan-web-heading"
      >
        <h3 id="plan-web-heading" class="s-plan__heading">Change plan</h3>
        <p class="s-plan__meta s-plan__lede">
          Plan changes and add-ons are handled on the Storvv website. Your plan updates here once
          you're done.
        </p>
        <div>
          <SButton variant="secondary" :disabled="disabled" @click="emit('manage-on-web')">
            <template #leading
              ><ExternalLink :size="16" :stroke-width="2" aria-hidden="true"
            /></template>
            Open Storvv website
          </SButton>
        </div>
      </section>

      <section
        v-else-if="!planChoiceHidden && changePlanOptions.length > 0"
        class="s-plan__section"
        aria-labelledby="plan-switch-heading"
      >
        <h3 id="plan-switch-heading" class="s-plan__heading">Switch plan</h3>
        <div class="s-plan__switch">
          <SSelect
            :model-value="selectedUpgradePlan"
            label="Plan"
            placeholder="Select a plan"
            :options="planSelectOptions"
            :disabled="disabled || isUpgrading"
            @update:model-value="(value) => emit('update:selectedUpgradePlan', (value ?? '') as SubscriptionPlan | '')"
          />
          <SSelect
            :model-value="selectedBillingCycle"
            label="Billing"
            :options="billingCycleOptions"
            :disabled="disabled || isUpgrading"
            @update:model-value="(value) => emit('update:selectedBillingCycle', value as SubscriptionBillingCycle)"
          />
          <SButton
            variant="primary"
            :disabled="disabled || !selectedUpgradePlan || isUpgrading"
            :loading="isUpgrading"
            @click="emit('upgrade')"
          >
            {{ isUpgrading ? 'Redirecting…' : changePlanButtonLabel }}
          </SButton>
        </div>
        <p v-if="upgradePricePreview" class="s-plan__price">{{ upgradePricePreview }}</p>
        <p v-else-if="pricingLoading" class="s-plan__meta">Loading price…</p>
        <p v-if="planChangeWarning" class="s-plan__meta" role="status">{{ planChangeWarning }}</p>
      </section>

      <section
        v-if="addOnsAvailable && (!manageOnWeb || addOnRows.length)"
        class="s-plan__section"
        aria-labelledby="plan-addons-heading"
      >
        <h3 id="plan-addons-heading" class="s-plan__heading">Add-ons</h3>
        <p v-if="!manageOnWeb" class="s-plan__meta s-plan__lede">
          Enterprise includes {{ enterpriseLimits.maxStores }} stores with
          {{ enterpriseLimits.maxStaffPerStore }} staff each. Grow past that anytime, billed
          monthly.
        </p>
        <div v-if="!manageOnWeb" class="s-plan__addons">
          <div class="s-plan__addon">
            <div>
              <p class="s-plan__addon-title">Extra store</p>
              <p class="s-plan__addon-price">{{ addOnPriceLabels.store }} / month</p>
              <p class="s-plan__meta">
                Comes with {{ enterpriseLimits.maxStaffPerStore }} staff seats.
              </p>
            </div>
            <div class="s-plan__addon-actions">
              <SButton
                variant="secondary"
                :disabled="disabled || addOnPending !== null"
                :loading="addOnPending === 'store'"
                @click="emit('buy-add-on', 'store')"
              >
                <template #leading
                  ><Store :size="16" :stroke-width="2" aria-hidden="true"
                /></template>
                Add a store
              </SButton>
            </div>
          </div>
          <div class="s-plan__addon">
            <div>
              <p class="s-plan__addon-title">Extra staff seat</p>
              <p class="s-plan__addon-price">{{ addOnPriceLabels.staff }} / month per seat</p>
              <p class="s-plan__meta">For a store that has used all its seats.</p>
            </div>
            <div class="s-plan__addon-actions">
              <SSelect
                v-model="seatStoreId"
                label="Store"
                placeholder="Select a store"
                :options="seatStoreOptions"
                :disabled="disabled || addOnPending !== null || seatStoreOptions.length === 0"
              />
              <SButton
                variant="secondary"
                :disabled="disabled || addOnPending !== null || !seatStoreId"
                :loading="addOnPending === 'staff'"
                @click="emit('buy-add-on', 'staff', seatStoreId)"
              >
                <template #leading
                  ><UserPlus :size="16" :stroke-width="2" aria-hidden="true"
                /></template>
                Add seat
              </SButton>
            </div>
          </div>
        </div>
        <ul v-if="addOnRows.length" class="s-list s-plan__addon-list">
          <li v-for="addOn in addOnRows" :key="addOn.id" class="s-list__item">
            <div class="s-list__main">
              <p class="s-list__primary">{{ addOn.label }}</p>
              <p class="s-list__secondary">{{ addOn.detail }}</p>
            </div>
            <div class="s-list__end">
              <SButton
                v-if="addOn.canCancel"
                variant="ghost"
                size="sm"
                :disabled="disabled || addOnPending !== null"
                :loading="addOnPending === addOn.id"
                @click="emit('cancel-add-on', addOn.id)"
              >
                Remove
              </SButton>
            </div>
          </li>
        </ul>
      </section>

      <details class="s-plan__compare">
        <summary>
          <ChevronRight :size="16" :stroke-width="2" aria-hidden="true" />
          Compare plans
        </summary>
        <ul class="s-plan__cards">
          <li
            v-for="plan in planCards"
            :key="plan.id"
            class="s-plan__card"
            :class="{ 'is-current': plan.current }"
          >
            <div class="s-plan__card-head">
              <span class="s-plan__card-name">{{ plan.name.replace('Storvv ', '') }}</span>
              <SBadge v-if="plan.current" size="sm" tone="success">Your plan</SBadge>
              <SBadge v-else-if="plan.onTrial" size="sm" tone="info">Free trial</SBadge>
            </div>
            <p class="s-plan__card-price">{{ plan.price }}</p>

            <div class="s-plan__card-limits">
              <span>
                <Store :size="14" :stroke-width="2" aria-hidden="true" />
                {{ plan.stores }}
              </span>
              <span>
                <Users :size="14" :stroke-width="2" aria-hidden="true" />
                {{ plan.staff }}
              </span>
            </div>

            <p v-if="plan.intro" class="s-plan__card-intro">{{ plan.intro }}</p>
            <ul class="s-plan__card-list">
              <li v-for="line in plan.lines" :key="line">
                <Check :size="14" :stroke-width="2.5" aria-hidden="true" />
                {{ line }}
              </li>
            </ul>
            <p v-if="plan.extra" class="s-plan__card-extra">{{ plan.extra }}</p>
          </li>
        </ul>
      </details>

      <section v-if="showQaPlanSwitcher" class="s-plan__qa" aria-labelledby="plan-qa-heading">
        <h3 id="plan-qa-heading" class="s-plan__heading">QA plan switcher</h3>
        <p class="s-plan__meta">Demo only. Jump between plans without Paystack.</p>
        <div class="s-plan__qa-actions">
          <SButton
            v-for="plan in SUBSCRIPTION_PLANS"
            :key="plan.id"
            variant="secondary"
            size="sm"
            :disabled="qaSwitching || plan.id === qaCurrentPlanId"
            @click="emit('qa-set-plan', plan.id)"
          >
            {{ plan.name }}
          </SButton>
        </div>
      </section>

      <section
        v-if="billingHistory.length"
        class="s-plan__section"
        aria-labelledby="plan-history-heading"
      >
        <h3 id="plan-history-heading" class="s-plan__heading">Billing history</h3>
        <ul class="s-list">
          <li v-for="entry in billingHistory" :key="entry.reference" class="s-list__item">
            <div class="s-list__main">
              <p class="s-list__primary">{{ entry.planLabel }}</p>
              <p class="s-list__secondary">
                {{ formatHistoryDate(entry.paidAt) }} · {{ entry.billingCycle }}
              </p>
            </div>
            <p class="s-list__end s-list__value">{{ formatHistoryAmount(entry.amountKobo) }}</p>
          </li>
        </ul>
      </section>

      <div v-if="canCancel" class="s-plan__cancel">
        <SButton
          variant="secondary"
          size="sm"
          :disabled="isCanceling || isUpgrading"
          :loading="isCanceling"
          @click="emit('cancel')"
        >
          {{ isCanceling ? 'Canceling…' : 'Cancel auto-renew' }}
        </SButton>
        <p class="s-plan__meta">Keep this plan until the period ends, then move to Micro.</p>
      </div>
    </div>

    <template #footer>
      <p class="s-plan__meta">Billing help? <GrowthSupportLink class="s-link" /></p>
    </template>
  </SCard>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { Check, ChevronRight, ExternalLink, Store, UserPlus, Users } from '~/icons'
import SBadge from '~/components/s/SBadge.vue'
import SButton from '~/components/s/SButton.vue'
import SCard from '~/components/s/SCard.vue'
import SSelect from '~/components/s/SSelect.vue'
import GrowthSupportLink from '~/components/growth/GrowthSupportLink.vue'
import {
  formatNairaWhole,
  getPlanDisplayName,
  getPlanLimits,
  SUBSCRIPTION_ADD_ON_PRICES_NGN,
  SUBSCRIPTION_PLANS,
  PLAN_HIGHLIGHTS,
  type SubscriptionAddOnKind,
  type SubscriptionPlan,
} from '~/types/subscription'
import {
  BILLING_CYCLE_LABELS,
  SUBSCRIPTION_BILLING_CYCLES,
  type SubscriptionBillingCycle,
} from '~/types/subscription-billing'
import type { BillingHistoryEntry } from '~/server/api/paystack/billing-history.get'
import type { TrialSummary } from '~/utils/subscription-billing-ui'

const props = defineProps<{
  currentSubscriptionLabel: string
  billingCycleLabel: string | null
  currentPriceLabel: string | null
  statusLabel: string
  statusTone?: 'neutral' | 'success' | 'warning' | 'error'
  subscriptionRenewalLabel: string | null
  selectedBillingCycle: SubscriptionBillingCycle
  selectedUpgradePlan: SubscriptionPlan | ''
  changePlanOptions: Array<{
    id: SubscriptionPlan
    name: string
    direction: 'upgrade' | 'downgrade' | 'same'
  }>
  upgradePricePreview: string | null
  pricingLoading: boolean
  canCancel: boolean
  disabled: boolean
  isUpgrading: boolean
  isCanceling: boolean
  billingHistory: BillingHistoryEntry[]
  showQaPlanSwitcher?: boolean
  qaCurrentPlanId?: SubscriptionPlan
  qaSwitching?: boolean
  addOnsAvailable?: boolean
  addOns?: Array<{ id: string; label: string; detail: string; canCancel: boolean }>
  addOnPrices?: Record<SubscriptionAddOnKind, string>
  /** Monthly price per plan from the server, e.g. "₦15,000 / month" ("Free" for Micro). */
  planPrices?: Partial<Record<SubscriptionPlan, string>>
  addOnStoreOptions?: Array<{ value: string; label: string }>
  /** 'store' | 'staff' while starting checkout, or an add-on id while removing it. */
  addOnBusy?: string | null
  /** iOS app: plan changes and add-on purchases happen on the website, not in the app. */
  manageOnWeb?: boolean
  /** On Medium since before it became one store: they keep two stores and transfers. */
  keepsFirstMediumTerms?: boolean
  /** What the owner gives up by moving to the selected plan. */
  planChangeWarning?: string | null
  /** Set while the free trial runs; plan choice stays folded behind one link. */
  trialSummary?: TrialSummary | null
}>()

const planChoiceOpen = ref(false)
const planChoiceHidden = computed(() => Boolean(props.trialSummary) && !planChoiceOpen.value)

const addOnRows = computed(() => props.addOns ?? [])
/*
 * One card per plan: price, how many stores and staff, and what it adds. Add-on prices are the
 * same ones the add-on cards and checkout use, so the cards can't disagree with them.
 */
const planCards = computed(() =>
  SUBSCRIPTION_PLANS.map((plan) => {
    const keepsFirstTerms = plan.id === 'storvv_medium' && props.keepsFirstMediumTerms === true
    const limits = getPlanLimits(plan.id, undefined, keepsFirstTerms ? 'first' : 'current')
    const stores = limits.maxStores
    return {
      id: plan.id,
      name: plan.name,
      price: props.planPrices?.[plan.id] ?? '',
      current: props.trialSummary
        ? plan.id === props.trialSummary.plan
        : [plan.name, plan.name.replace('Storvv ', '')].includes(props.currentSubscriptionLabel),
      onTrial: plan.id === props.trialSummary?.trialPlan,
      stores: `${stores} ${stores === 1 ? 'store' : 'stores'}`,
      staff: `${limits.maxStaffPerStore} staff${stores > 1 ? ' per store' : ''}`,
      intro: PLAN_HIGHLIGHTS[plan.id].intro,
      lines: keepsFirstTerms
        ? [...PLAN_HIGHLIGHTS[plan.id].lines, 'Transfers between your stores']
        : PLAN_HIGHLIGHTS[plan.id].lines,
      extra:
        plan.id === 'storvv_enterprise'
          ? `Need more room? Extra stores ${addOnPriceLabels.value.store}/mo, extra staff seats ${addOnPriceLabels.value.staff}/mo.`
          : null,
    }
  })
)
const addOnPriceLabels = computed(
  () =>
    props.addOnPrices ?? {
      store: formatNairaWhole(SUBSCRIPTION_ADD_ON_PRICES_NGN.store),
      staff: formatNairaWhole(SUBSCRIPTION_ADD_ON_PRICES_NGN.staff),
    }
)
const seatStoreOptions = computed(() => props.addOnStoreOptions ?? [])
const addOnPending = computed(() => props.addOnBusy ?? null)
const enterpriseLimits = getPlanLimits('storvv_enterprise')
const firstMediumStores = getPlanLimits('storvv_medium', undefined, 'first').maxStores

const seatStoreId = ref('')
watch(
  seatStoreOptions,
  (options) => {
    if (!options.some((option) => option.value === seatStoreId.value)) {
      seatStoreId.value = options[0]?.value ?? ''
    }
  },
  { immediate: true }
)

const emit = defineEmits<{
  upgrade: []
  cancel: []
  'buy-add-on': [kind: SubscriptionAddOnKind, storeId?: string]
  'cancel-add-on': [addOnId: string]
  'update:selectedBillingCycle': [SubscriptionBillingCycle]
  'update:selectedUpgradePlan': [SubscriptionPlan | '']
  'qa-set-plan': [SubscriptionPlan]
  'manage-on-web': []
}>()

const { formatCurrency } = usePreferences()

const planSelectOptions = computed(() =>
  props.changePlanOptions.map((plan) => ({ value: plan.id, label: planOptionLabel(plan) }))
)
const billingCycleOptions = SUBSCRIPTION_BILLING_CYCLES.map((cycle) => ({
  value: cycle,
  label: BILLING_CYCLE_LABELS[cycle],
}))

const billingSummary = computed(() => {
  const parts: string[] = []
  if (props.billingCycleLabel) parts.push(props.billingCycleLabel)
  if (props.currentPriceLabel) parts.push(props.currentPriceLabel)
  return parts.join(' · ')
})

const changePlanButtonLabel = computed(() => {
  const selected = props.changePlanOptions.find((p) => p.id === props.selectedUpgradePlan)
  if (selected?.direction === 'downgrade') return 'Downgrade'
  if (selected?.direction === 'upgrade') return 'Upgrade'
  return 'Continue'
})

function planOptionLabel(plan: { name: string; direction: 'upgrade' | 'downgrade' | 'same' }) {
  if (plan.direction === 'downgrade') return `${plan.name} · lower plan`
  if (plan.direction === 'upgrade') return `${plan.name} · higher plan`
  return plan.name
}

function formatHistoryDate(iso: string) {
  const date = new Date(iso)
  if (!Number.isFinite(date.getTime())) return iso
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

function formatHistoryAmount(kobo: number) {
  if (!kobo) return formatCurrency(0)
  return formatCurrency(kobo / 100)
}
</script>
