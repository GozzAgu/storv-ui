import { describe, expect, it } from 'vitest'
import { LEAVING_FIRST_MEDIUM_TERMS, planChangeWarning } from '~/utils/plan-change-warning'

const stores = [
  { id: 'b', name: 'Lekki', createdAt: '2026-01-01T00:00:00Z' },
  { id: 'a', name: 'Ikeja', createdAt: '2025-01-01T00:00:00Z' },
  { id: 'c', name: 'Wuse', createdAt: '2026-02-01T00:00:00Z' },
]

describe('planChangeWarning', () => {
  it('says which store stays open before moving to a plan with fewer', () => {
    expect(
      planChangeWarning({ nextPlan: 'storvv_medium', stores, keepsFirstMediumTerms: false })
    ).toBe(
      'Storvv Medium includes 1 store. You can keep selling in Ikeja. Your other 2 stores become view only. Nothing is deleted.'
    )
  })

  it('says nothing when nothing is lost', () => {
    const none = { keepsFirstMediumTerms: false }
    expect(planChangeWarning({ nextPlan: '', stores, ...none })).toBeNull()
    expect(planChangeWarning({ nextPlan: 'storvv_enterprise', stores, ...none })).toBeNull()
    expect(
      planChangeWarning({ nextPlan: 'storvv_medium', stores: stores.slice(0, 1), ...none })
    ).toBeNull()
  })

  it('tells earlier Medium customers what they give up by leaving', () => {
    expect(
      planChangeWarning({
        nextPlan: 'storvv_enterprise',
        stores: stores.slice(0, 2),
        keepsFirstMediumTerms: true,
      })
    ).toBe(LEAVING_FIRST_MEDIUM_TERMS)
  })
})
