import {
  getEligibleStoresForPlan,
  getPlanLimits,
  storeCreatedAtMillis,
  type PlanTerms,
  type SubscriptionAddOnTotals,
  type SubscriptionPlan,
} from '~/types/subscription'

/**
 * Over the plan's limits (a trial ended, or a paid plan was downgraded or canceled) nothing is
 * deleted: the extra stores, and the extra staff in a store, become view only.
 * 'store': this whole store is past the plan's store count.
 * 'staff': this staff member is past the store's staff count and not one the owner picked.
 */
export type PlanViewOnlyReason = 'store' | 'staff'

/** Stores past the plan's store count, newest first to go (the oldest stay fully usable). */
export function isStoreViewOnlyOnPlan<T extends { id: string; createdAt?: unknown }>(
  stores: T[],
  storeId: string,
  plan: SubscriptionPlan,
  addOns?: SubscriptionAddOnTotals,
  terms?: PlanTerms
): boolean {
  if (!stores.some((store) => store.id === storeId)) return false
  return !getEligibleStoresForPlan(stores, plan, addOns, terms).some(
    (store) => store.id === storeId
  )
}

export interface PlanAccessStaff {
  id: string
  createdAt?: unknown
}

/** Everyone in a store, in the order they keep full access: the owner's picks, then by age. */
export function fullAccessOrder(staff: PlanAccessStaff[], picked: unknown): string[] {
  const known = new Set(staff.map((member) => member.id))
  const order: string[] = []
  if (Array.isArray(picked)) {
    for (const id of picked) {
      if (typeof id === 'string' && known.has(id) && !order.includes(id)) order.push(id)
    }
  }
  const byAge = [...staff].sort(
    (a, b) =>
      storeCreatedAtMillis(a.createdAt) - storeCreatedAtMillis(b.createdAt) ||
      a.id.localeCompare(b.id)
  )
  for (const member of byAge) {
    if (!order.includes(member.id)) order.push(member.id)
  }
  return order
}

/**
 * Staff ids that keep full access in a store, or null when the store is within its staff count
 * (everyone keeps full access). The owner's picks come first; open places go to the
 * longest-serving staff, so a store is never left with fewer full-access staff than it may have.
 */
export function pickFullAccessStaff(
  staff: PlanAccessStaff[],
  maxStaff: number,
  picked: unknown
): string[] | null {
  if (maxStaff < 0 || staff.length <= maxStaff) return null
  return fullAccessOrder(staff, picked).slice(0, maxStaff)
}

const PLANS_BY_RANK: SubscriptionPlan[] = ['storvv_micro', 'storvv_medium', 'storvv_enterprise']

/**
 * Plan tier (0 Micro, 1 Medium, 2 Enterprise) a store or staff member needs to stay fully usable,
 * from its place in line (0 = oldest store, or first in fullAccessOrder). The server saves it as
 * `planTier` on the store doc and on each member doc; Firestore rules compare it with the owner's
 * plan, so upgrades, downgrades and trial ends apply at once. Add-ons are not counted here, so the
 * rules are a little looser than the app past Enterprise's base limits.
 *
 * Store tiers use the first Medium terms (two stores), so a second store's tier is still 1. Whether
 * a Medium owner reaches tier 1 is decided by planStoreRank.
 */
export function planTierForPosition(position: number, kind: 'store' | 'staff'): number {
  for (let rank = 0; rank < PLANS_BY_RANK.length; rank++) {
    const limits = getPlanLimits(PLANS_BY_RANK[rank]!, undefined, 'first')
    const max = kind === 'store' ? limits.maxStores : limits.maxStaffPerStore
    if (max < 0 || position < max) return rank
  }
  return PLANS_BY_RANK.length - 1
}

/** The highest member `planTier` a plan covers. */
export function planStaffRank(plan: SubscriptionPlan): number {
  return PLANS_BY_RANK.indexOf(plan)
}

/**
 * The highest store `planTier` a plan covers. Medium has one store today, so only Medium customers
 * from before the change reach their second. Mirrors `ownerStoreRank` in firestore.rules.
 */
export function planStoreRank(plan: SubscriptionPlan, terms: PlanTerms): number {
  if (plan === 'storvv_medium' && terms !== 'first') return 0
  return PLANS_BY_RANK.indexOf(plan)
}

export const PLAN_VIEW_ONLY_TITLE = 'View only'

export function planViewOnlyMessage(reason: PlanViewOnlyReason, isOwner: boolean): string {
  if (reason === 'store') {
    return isOwner
      ? 'This branch is past the number of branches your plan includes. Upgrade to sell and edit here again.'
      : 'This branch is past the number of branches the plan includes. Ask the account owner to upgrade.'
  }
  return 'This branch has more staff than the plan includes, so your account can look but not sell or edit. Ask the account owner for full access.'
}

export const PLAN_VIEW_ONLY_SALE_NOTICE =
  'View only: selling is paused in this branch until the plan is upgraded.'

/** Thrown by write actions while view only; short enough for a toast. */
export const PLAN_VIEW_ONLY_ERROR = 'View only: this needs a plan upgrade first.'
