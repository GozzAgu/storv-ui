import {
  getEligibleStoresForPlan,
  getPlanDisplayName,
  type SubscriptionPlan,
} from '~/types/subscription'

/** Said wherever a Medium customer from before the change is about to leave Medium. */
export const LEAVING_FIRST_MEDIUM_TERMS =
  'If you come back to Medium later, it will have 1 store and no transfers between stores.'

/**
 * What an owner gives up by moving to `nextPlan`, said before they pay, or null when nothing is
 * lost. Add-ons end when a plan is replaced, and Medium starts on today's terms.
 */
export function planChangeWarning(options: {
  nextPlan: SubscriptionPlan | ''
  stores: Array<{ id: string; name?: string; createdAt?: unknown }>
  keepsFirstMediumTerms: boolean
}): string | null {
  const { nextPlan, stores } = options
  if (!nextPlan) return null
  const kept = getEligibleStoresForPlan(stores, nextPlan)
  const extra = stores.length - kept.length
  if (extra > 0) {
    const plan = getPlanDisplayName(nextPlan)
    const allows = `${plan} includes ${kept.length} ${kept.length === 1 ? 'store' : 'stores'}.`
    const names = kept.map((store) => store.name).filter(Boolean)
    const stays =
      kept.length === 1 && names[0]
        ? `You can keep selling in ${names[0]}.`
        : 'Your oldest stay open.'
    const rest = extra === 1 ? 'Your other store becomes' : `Your other ${extra} stores become`
    return `${allows} ${stays} ${rest} view only. Nothing is deleted.`
  }
  if (options.keepsFirstMediumTerms && nextPlan !== 'storvv_medium')
    return LEAVING_FIRST_MEDIUM_TERMS
  return null
}
