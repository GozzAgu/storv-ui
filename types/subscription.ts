export type SubscriptionPlan = 'storvv_micro' | 'storvv_medium' | 'storvv_enterprise'

/** Normalize Firestore / legacy plan strings to canonical plan ids. */
export function normalizeSubscriptionPlan(raw: unknown): SubscriptionPlan {
  if (!raw || typeof raw !== 'string') return 'storvv_micro'
  const value = raw.trim().toLowerCase()
  if (value === 'storvv_enterprise' || value === 'enterprise') return 'storvv_enterprise'
  if (value === 'storvv_medium' || value === 'medium') return 'storvv_medium'
  if (value === 'storvv_micro' || value === 'micro') return 'storvv_micro'
  return 'storvv_micro'
}

/**
 * Free trial for new owner accounts: the full app for this many days from sign-up, then Micro
 * unless they pay. Set to 0 to stop giving new sign-ups a trial; trials already running finish.
 */
export const NEW_ACCOUNT_TRIAL_DAYS = 30

/** What a trial unlocks. */
export const TRIAL_PLAN: SubscriptionPlan = 'storvv_enterprise'

/**
 * `trialEndsAt` on the owner doc, as epoch ms. The server writes it (owners cannot); it arrives
 * as a Firestore Timestamp, a serialised one ({ seconds } / { _seconds }), an ISO string or ms.
 */
export function trialEndsAtMs(value: unknown): number | null {
  if (value == null) return null
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'string') {
    const ms = new Date(value).getTime()
    return Number.isFinite(ms) ? ms : null
  }
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.getTime() : null
  const ts = value as { toMillis?: () => number; seconds?: number; _seconds?: number }
  if (typeof ts.toMillis === 'function') return ts.toMillis()
  const seconds = typeof ts.seconds === 'number' ? ts.seconds : ts._seconds
  return typeof seconds === 'number' ? seconds * 1000 : null
}

/** How `trialEndsAt` is held in the app: a Firestore Timestamp, or an ISO string for staff. */
export type TrialEndsAt = string | { toMillis: () => number } | null

export interface TrialFields {
  subscription?: unknown
  trialEndsAt?: unknown
}

/** On a trial right now: free plan stored, trial end still ahead. Paid plans are never "trial". */
export function isTrialActive(userData: TrialFields | null | undefined, now = Date.now()): boolean {
  if (normalizeSubscriptionPlan(userData?.subscription) !== 'storvv_micro') return false
  const endMs = trialEndsAtMs(userData?.trialEndsAt)
  return endMs !== null && endMs > now
}

/** Whole days left on the trial, rounded up; 0 when there is no running trial. */
export function trialDaysLeft(userData: TrialFields | null | undefined, now = Date.now()): number {
  if (!isTrialActive(userData, now)) return 0
  const endMs = trialEndsAtMs(userData?.trialEndsAt)!
  return Math.max(1, Math.ceil((endMs - now) / 86_400_000))
}

/**
 * The plan the app, the server and the rules act on: a running trial unlocks TRIAL_PLAN, and a
 * canceled paid plan drops to Micro once its paid period is over.
 * Keep in step with `normalizedOwnerPlan` in firestore.rules.
 */
export function resolveEffectiveSubscriptionPlan(
  userData:
    | {
        subscription?: unknown
        subscriptionStatus?: string
        subscriptionCurrentPeriodEnd?: string
        trialEndsAt?: unknown
      }
    | null
    | undefined,
  now = Date.now()
): SubscriptionPlan {
  if (isTrialActive(userData, now)) return TRIAL_PLAN
  const stored = normalizeSubscriptionPlan(userData?.subscription)
  if (userData?.subscriptionStatus !== 'canceled') return stored
  const periodEnd = userData.subscriptionCurrentPeriodEnd
  if (!periodEnd) return stored
  const endMs = new Date(periodEnd).getTime()
  if (Number.isFinite(endMs) && now > endMs) {
    return 'storvv_micro'
  }
  return stored
}

/**
 * Medium changed: it is now one store, and branch transfers moved to Enterprise. Everyone who was
 * already on Medium keeps what they signed up for (two stores and transfers) for as long as they
 * stay on Medium. The billing server stamps `planTerms` on the owner doc when someone starts on
 * Medium (see planTermsPatch); a Medium account without the stamp was there before the change.
 * Keep in step with `ownerStoreRank` in firestore.rules.
 */
export type PlanTerms = 'first' | 'current'
export const CURRENT_PLAN_TERMS = 2

export function resolvePlanTerms(
  owner: { subscription?: unknown; planTerms?: unknown } | null | undefined
): PlanTerms {
  if (normalizeSubscriptionPlan(owner?.subscription) !== 'storvv_medium') return 'current'
  return typeof owner?.planTerms === 'number' && owner.planTerms >= CURRENT_PLAN_TERMS
    ? 'current'
    : 'first'
}

export const SUBSCRIPTION_PLANS: Array<{ id: SubscriptionPlan; name: string }> = [
  { id: 'storvv_micro', name: 'Storvv Micro' },
  { id: 'storvv_medium', name: 'Storvv Medium' },
  { id: 'storvv_enterprise', name: 'Storvv Enterprise' },
]

/** Feature flags by plan. Used for nav gating and upgrade prompts. */
export type SubscriptionFeature =
  | 'dashboard'
  | 'inventory'
  | 'receipts'
  | 'returns'
  | 'customers'
  | 'analytics'
  | 'activity_logs'
  /** Track units lent to external resellers until sold or returned (Medium+). */
  | 'seller_loans'
  | 'departments'
  /** Transfers between branches and branch reports. Enterprise, and first-terms Medium. */
  | 'multi_store_sync'
  | 'settings'
  | 'profile'
  | 'notifications'
  /** WhatsApp receipt share & payment nudges (Micro: monthly cap). */
  | 'whatsapp_messaging'
  /** Customer balance / credit ledger & payment reminders tied to balance. */
  | 'customer_balance'
  /** Shareable Paystack payment links for remote sales (all plans; platform fee applies). */
  | 'payment_links'
  /** Manual sales enquiry tracking and convert-to-sale (Medium+). */
  | 'sales_leads'
  /**
   * Log stock that came in defective and track the claim with the supplier (Medium+). Returns
   * already open stay manageable after a downgrade; only logging new ones needs the plan.
   */
  | 'supplier_returns'
  /**
   * The full stock out log, its search, and restoring deleted products (Medium+). Every plan
   * records every removal; Micro sees the last STOCK_OUT_LOG_FREE_DAYS days.
   */
  | 'stock_out_history'
  /** End-of-day & credit tools — Cash-up, Stocktake, Debtors (Medium+). */
  | 'operations_tools'

/** Max limits by plan (use -1 for unlimited where applicable). */
interface SubscriptionLimits {
  maxStores: number
  maxDepartmentsPerStore: number
  maxStaffPerStore: number
  /** WhatsApp sends per calendar month; -1 = unlimited. */
  maxWhatsAppMessagesPerMonth: number
}

export const FEATURES_BY_PLAN: Record<SubscriptionPlan, SubscriptionFeature[]> = {
  storvv_micro: [
    'dashboard',
    'inventory',
    'receipts',
    'returns',
    'customers',
    'departments',
    'settings',
    'profile',
    'notifications',
    'whatsapp_messaging',
    'payment_links',
  ],
  storvv_medium: [
    'dashboard',
    'inventory',
    'receipts',
    'returns',
    'customers',
    'analytics',
    'activity_logs',
    'departments',
    'settings',
    'profile',
    'notifications',
    'whatsapp_messaging',
    'customer_balance',
    'payment_links',
    'sales_leads',
    'supplier_returns',
    'stock_out_history',
    'seller_loans',
    'operations_tools',
  ],
  storvv_enterprise: [
    'dashboard',
    'inventory',
    'receipts',
    'returns',
    'customers',
    'analytics',
    'activity_logs',
    'seller_loans',
    'departments',
    'multi_store_sync',
    'settings',
    'profile',
    'notifications',
    'whatsapp_messaging',
    'customer_balance',
    'payment_links',
    'sales_leads',
    'supplier_returns',
    'stock_out_history',
    'operations_tools',
  ],
}

/** Days of the stock out log a plan without `stock_out_history` can see. */
export const STOCK_OUT_LOG_FREE_DAYS = 30

const LIMITS_BY_PLAN: Record<SubscriptionPlan, SubscriptionLimits> = {
  storvv_micro: {
    maxStores: 1,
    maxDepartmentsPerStore: 1,
    maxStaffPerStore: 2,
    maxWhatsAppMessagesPerMonth: 10,
  },
  storvv_medium: {
    maxStores: 1,
    maxDepartmentsPerStore: 10,
    maxStaffPerStore: 5,
    maxWhatsAppMessagesPerMonth: 50,
  },
  storvv_enterprise: {
    maxStores: 3,
    maxDepartmentsPerStore: -1,
    maxStaffPerStore: 10,
    maxWhatsAppMessagesPerMonth: -1,
  },
}

/** What Medium customers from before the change keep on top of today's Medium. */
const FIRST_MEDIUM_TERMS: { maxStores: number; features: SubscriptionFeature[] } = {
  maxStores: 2,
  features: ['multi_store_sync'],
}

/** Paid extras sold monthly on top of Enterprise. */
export type SubscriptionAddOnKind = 'store' | 'staff'

export const ADD_ON_ELIGIBLE_PLAN: SubscriptionPlan = 'storvv_enterprise'

/** Monthly add-on prices in naira. Must match the Paystack add-on plan amounts. */
export const SUBSCRIPTION_ADD_ON_PRICES_NGN: Record<SubscriptionAddOnKind, number> = {
  store: 5000,
  staff: 1000,
}

/** Whole-naira price for plan and add-on labels (no kobo). Full amounts use utils/naira. */
export function formatNairaWhole(amount: number): string {
  return `₦${amount.toLocaleString('en-NG')}`
}

export const SUBSCRIPTION_ADD_ON_LABELS: Record<SubscriptionAddOnKind, string> = {
  store: 'Extra store',
  staff: 'Extra staff seat',
}

/** Server-written summary row on the owner doc (`subscriptionAddOns`). */
export interface SubscriptionAddOnEntry {
  id: string
  kind: SubscriptionAddOnKind
  /** Staff seats belong to one store. */
  storeId?: string
  status: 'active' | 'past_due' | 'canceled'
  /** Canceled add-ons keep counting until this date. */
  endsAt?: string
}

export interface SubscriptionAddOnTotals {
  extraStores: number
  extraStaffByStore: Record<string, number>
}

const EMPTY_ADD_ON_TOTALS: SubscriptionAddOnTotals = { extraStores: 0, extraStaffByStore: {} }

/** Add-ons that still grant capacity right now (drops malformed and expired rows). */
export function getLiveSubscriptionAddOns(
  raw: unknown,
  now = Date.now()
): SubscriptionAddOnEntry[] {
  if (!Array.isArray(raw)) return []
  return raw.filter((entry): entry is SubscriptionAddOnEntry => {
    if (!entry || typeof entry !== 'object') return false
    const row = entry as Partial<SubscriptionAddOnEntry>
    if (typeof row.id !== 'string' || (row.kind !== 'store' && row.kind !== 'staff')) return false
    if (row.kind === 'staff' && typeof row.storeId !== 'string') return false
    if (row.status !== 'canceled') return row.status === 'active' || row.status === 'past_due'
    const endMs = row.endsAt ? new Date(row.endsAt).getTime() : NaN
    return Number.isFinite(endMs) && endMs > now
  })
}

export function summarizeSubscriptionAddOns(
  raw: unknown,
  now = Date.now()
): SubscriptionAddOnTotals {
  const totals: SubscriptionAddOnTotals = { extraStores: 0, extraStaffByStore: {} }
  for (const entry of getLiveSubscriptionAddOns(raw, now)) {
    if (entry.kind === 'store') {
      totals.extraStores += 1
    } else if (entry.storeId) {
      totals.extraStaffByStore[entry.storeId] = (totals.extraStaffByStore[entry.storeId] || 0) + 1
    }
  }
  return totals
}

/** Returns whether the plan includes the feature. */
export function planHasFeature(
  plan: SubscriptionPlan,
  feature: SubscriptionFeature,
  terms: PlanTerms = 'current'
): boolean {
  if (
    plan === 'storvv_medium' &&
    terms === 'first' &&
    FIRST_MEDIUM_TERMS.features.includes(feature)
  )
    return true
  return FEATURES_BY_PLAN[plan]?.includes(feature) ?? false
}

/** Lowest plan tier that includes the feature (for upgrade copy). */
export function getMinimumPlanForFeature(feature: SubscriptionFeature): SubscriptionPlan | null {
  const order: SubscriptionPlan[] = ['storvv_micro', 'storvv_medium', 'storvv_enterprise']
  return order.find((plan) => planHasFeature(plan, feature)) ?? null
}

export function getPlanDisplayName(plan: SubscriptionPlan): string {
  return SUBSCRIPTION_PLANS.find((entry) => entry.id === plan)?.name ?? plan
}

/** Returns limits for the plan, raised by purchased add-ons when the plan supports them. */
export function getPlanLimits(
  plan: SubscriptionPlan,
  addOns: SubscriptionAddOnTotals = EMPTY_ADD_ON_TOTALS,
  terms: PlanTerms = 'current'
): SubscriptionLimits {
  const base = LIMITS_BY_PLAN[plan] ?? LIMITS_BY_PLAN.storvv_micro
  if (plan === 'storvv_medium' && terms === 'first') {
    return { ...base, maxStores: FIRST_MEDIUM_TERMS.maxStores }
  }
  if (plan !== ADD_ON_ELIGIBLE_PLAN || base.maxStores < 0 || addOns.extraStores <= 0) return base
  return { ...base, maxStores: base.maxStores + addOns.extraStores }
}

/** Staff cap for one store: plan allowance plus any seats bought for that store. */
export function getStaffLimitForStore(
  plan: SubscriptionPlan,
  storeId: string | null | undefined,
  addOns: SubscriptionAddOnTotals = EMPTY_ADD_ON_TOTALS
): number {
  const base = getPlanLimits(plan).maxStaffPerStore
  if (base < 0 || plan !== ADD_ON_ELIGIBLE_PLAN || !storeId) return base
  return base + (addOns.extraStaffByStore[storeId] || 0)
}

export function storeLimitReachedMessage(
  plan: SubscriptionPlan,
  maxStores: number,
  onTrial = false
): string {
  if (onTrial) return `Your free trial includes up to ${maxStores} stores.`
  if (plan === 'storvv_micro') {
    return 'Storvv Micro allows 1 store. Upgrade to Enterprise to add more.'
  }
  if (plan === 'storvv_medium') {
    return `Storvv Medium allows ${
      maxStores === 1 ? '1 store' : `up to ${maxStores} stores`
    }. Upgrade to Enterprise for up to ${
      LIMITS_BY_PLAN.storvv_enterprise.maxStores
    }, and add more for ${formatNairaWhole(SUBSCRIPTION_ADD_ON_PRICES_NGN.store)}/month each.`
  }
  return `You're using all ${maxStores} stores on your plan. Add another store for ${formatNairaWhole(
    SUBSCRIPTION_ADD_ON_PRICES_NGN.store
  )}/month in Settings → Plan & billing.`
}

export function staffLimitReachedMessage(
  plan: SubscriptionPlan,
  maxStaff: number,
  onTrial = false
): string {
  if (onTrial) return `Your free trial includes up to ${maxStaff} staff per store.`
  if (plan === 'storvv_micro') {
    return `Storvv Micro allows up to ${maxStaff} staff per store. Upgrade to Medium or Enterprise for more.`
  }
  if (plan === 'storvv_medium') {
    return `Storvv Medium allows up to ${maxStaff} staff per store. Enterprise allows ${
      LIMITS_BY_PLAN.storvv_enterprise.maxStaffPerStore
    }, and you can add seats for ${formatNairaWhole(
      SUBSCRIPTION_ADD_ON_PRICES_NGN.staff
    )}/month each.`
  }
  return `This store is using all ${maxStaff} staff seats. Add a seat for ${formatNairaWhole(
    SUBSCRIPTION_ADD_ON_PRICES_NGN.staff
  )}/month in Settings → Plan & billing.`
}

/** Normalize Firestore Timestamp / Date / string for sorting. Missing dates sort last (newest), so limits trim undated stores first when over capacity. */
export function storeCreatedAtMillis(createdAt: unknown): number {
  if (createdAt == null) return Number.MAX_SAFE_INTEGER
  if (typeof createdAt === 'object' && createdAt !== null && 'toMillis' in createdAt) {
    const fn = (createdAt as { toMillis?: () => number }).toMillis
    if (typeof fn === 'function') return fn.call(createdAt)
  }
  if (createdAt instanceof Date) return createdAt.getTime()
  if (typeof createdAt === 'string' || typeof createdAt === 'number') {
    const t = new Date(createdAt).getTime()
    return Number.isFinite(t) ? t : Number.MAX_SAFE_INTEGER
  }
  return Number.MAX_SAFE_INTEGER
}

/**
 * Stores the plan allows the account to **view and switch to** (e.g. after downgrade).
 * Keeps the oldest stores by `createdAt` up to `maxStores`; unlimited plans return all.
 */
export function getEligibleStoresForPlan<T extends { id: string; createdAt?: unknown }>(
  stores: T[],
  plan: SubscriptionPlan,
  addOns: SubscriptionAddOnTotals = EMPTY_ADD_ON_TOTALS,
  terms: PlanTerms = 'current'
): T[] {
  const max = getPlanLimits(plan, addOns, terms).maxStores
  if (max < 0) return [...stores]
  const sorted = [...stores].sort((a, b) => {
    const da = storeCreatedAtMillis(a.createdAt)
    const db = storeCreatedAtMillis(b.createdAt)
    if (da !== db) return da - db
    return a.id.localeCompare(b.id)
  })
  return sorted.slice(0, max)
}

/** Human-readable feature summary per plan (Settings “Compare plans”, upgrade copy). */
/**
 * What each plan includes, as short lines. Pass the add-on prices the server charges so the
 * comparison never shows a different price from checkout; without them the published prices show.
 */
export function getPlanFeatureSummary(
  addOnPrices: Record<SubscriptionAddOnKind, string> = {
    store: formatNairaWhole(SUBSCRIPTION_ADD_ON_PRICES_NGN.store),
    staff: formatNairaWhole(SUBSCRIPTION_ADD_ON_PRICES_NGN.staff),
  }
): Record<SubscriptionPlan, string[]> {
  return {
    ...PLAN_FEATURE_LINES,
    storvv_enterprise: PLAN_FEATURE_LINES.storvv_enterprise.map((line) =>
      line === ADD_ON_LINE_TOKEN
        ? `Add stores (${addOnPrices.store}/mo, ${LIMITS_BY_PLAN.storvv_enterprise.maxStaffPerStore} staff each) or staff seats (${addOnPrices.staff}/mo) anytime`
        : line
    ),
  }
}

const ADD_ON_LINE_TOKEN = '__add_ons__'

const PLAN_FEATURE_LINES: Record<SubscriptionPlan, string[]> = {
  storvv_micro: [
    '1 store · 1 department · up to 2 staff',
    'Inventory (categories, subcategories, serial/bulk) & sales',
    'Receipts, returns, customers, Quick Sale & Create New Sale',
    'Hold customer returns for inspection, write off losses, 30-day stock out log',
    'Dashboard, notifications & help center',
    'Shareable price list (image or PDF)',
    'Shop rules your staff confirm they have read',
    'Downloadable PDF receipts',
    'Web dashboard & iOS app',
    'Solo workspace at signup (Just me) or full Business layout',
    'Upgrade to paid plans anytime in Settings',
  ],
  storvv_medium: [
    'Everything in Micro',
    '1 store · 10 departments · up to 5 staff',
    'Insights, Earnings, activity log & PDF/Excel exports',
    'Cash-up, stocktake and debtors',
    'Stock lent out: track stock with other sellers until it is sold or returned',
    'Sales leads (enquiry pipeline → receipt)',
    'Customer balance / credit ledger',
    'Supplier returns: log faulty stock and track each claim to refund, credit or replacement',
    'Full stock out log with search, and restoring deleted products',
    'Duplicate categories within the same branch',
    'Paystack auto-renew · billing history · cancel anytime in Settings',
  ],
  storvv_enterprise: [
    'Everything in Medium',
    'Up to 3 stores · 10 staff per store · unlimited departments',
    ADD_ON_LINE_TOKEN,
    'Stock transfers between your branches & branch reports',
    'Copy from branch (category templates across stores)',
    'Priority support',
    'Paystack auto-renew · billing history · cancel anytime in Settings',
  ],
}

/**
 * The few things that set each plan apart, for the plan cards in Settings. Short on purpose:
 * the full list lives in getPlanFeatureSummary. Each paid plan includes the one before it.
 */
export const PLAN_HIGHLIGHTS: Record<SubscriptionPlan, { intro: string | null; lines: string[] }> =
  {
    storvv_micro: {
      intro: null,
      lines: [
        'Inventory by serial number or count',
        'Sales, returns and customers',
        'PDF receipts and price lists',
        'Shop rules for staff',
      ],
    },
    storvv_medium: {
      intro: 'Everything in Micro, plus',
      lines: [
        'Insights, Earnings and activity log',
        'Cash-up, stocktake and debtors',
        'Enquiries and supplier claims',
        'Stock lent to other sellers',
      ],
    },
    storvv_enterprise: {
      intro: 'Everything in Medium, plus',
      lines: [
        'Transfers and reports across branches',
        'Copy categories between branches',
        'Unlimited departments',
        'Priority support',
      ],
    },
  }

export const SUBSCRIPTION_FEATURE_SUMMARY: Record<SubscriptionPlan, string[]> =
  getPlanFeatureSummary()

/** Short exclusion line for pricing cards (landing & upsell). */
export const SUBSCRIPTION_PLAN_NOT_INCLUDED: Partial<Record<SubscriptionPlan, string>> = {
  storvv_micro:
    'No insights, enquiries, activity log, customer balances, supplier claims, or stock lent out',
  storvv_medium: 'No extra branches, branch transfers, or copy from branch (Enterprise)',
}
