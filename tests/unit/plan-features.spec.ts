import { describe, expect, it } from 'vitest'
import {
  CURRENT_PLAN_TERMS,
  FEATURES_BY_PLAN,
  getMinimumPlanForFeature,
  getPlanLimits,
  planHasFeature,
  resolvePlanTerms,
  STOCK_OUT_LOG_FREE_DAYS,
} from '~/types/subscription'

describe('plan features for returns, stock out history and transfers', () => {
  it('puts supplier returns, full stock out history and stock loans on Medium and up', () => {
    for (const feature of ['supplier_returns', 'stock_out_history', 'seller_loans'] as const) {
      expect(planHasFeature('storvv_micro', feature)).toBe(false)
      expect(planHasFeature('storvv_medium', feature)).toBe(true)
      expect(planHasFeature('storvv_enterprise', feature)).toBe(true)
      expect(getMinimumPlanForFeature(feature)).toBe('storvv_medium')
    }
  })

  it('keeps transfers on Enterprise only', () => {
    expect(planHasFeature('storvv_medium', 'multi_store_sync')).toBe(false)
    expect(getMinimumPlanForFeature('multi_store_sync')).toBe('storvv_enterprise')
  })

  it('gives every plan everything in the plan before it', () => {
    const { storvv_micro, storvv_medium, storvv_enterprise } = FEATURES_BY_PLAN
    expect(storvv_medium).toEqual(expect.arrayContaining(storvv_micro))
    expect(storvv_enterprise).toEqual(expect.arrayContaining(storvv_medium))
  })

  it('lets Medium customers from before the change keep two stores and transfers', () => {
    const before = { subscription: 'storvv_medium' }
    const since = { subscription: 'storvv_medium', planTerms: CURRENT_PLAN_TERMS }
    expect(resolvePlanTerms(before)).toBe('first')
    expect(resolvePlanTerms(since)).toBe('current')
    expect(planHasFeature('storvv_medium', 'multi_store_sync', 'first')).toBe(true)
    expect(getPlanLimits('storvv_medium', undefined, 'first').maxStores).toBe(2)
    expect(getPlanLimits('storvv_medium').maxStores).toBe(1)
  })

  it('never applies the first Medium terms to another plan', () => {
    for (const subscription of ['storvv_micro', 'storvv_enterprise', undefined]) {
      expect(resolvePlanTerms({ subscription })).toBe('current')
    }
    expect(resolvePlanTerms(null)).toBe('current')
    expect(planHasFeature('storvv_micro', 'multi_store_sync', 'first')).toBe(false)
    expect(getPlanLimits('storvv_micro', undefined, 'first').maxStores).toBe(1)
  })

  it('shows Micro a recent window of the stock out log', () => {
    expect(STOCK_OUT_LOG_FREE_DAYS).toBe(30)
  })
})
