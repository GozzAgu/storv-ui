import { describe, expect, it } from 'vitest'
import {
  getOperationsModuleForPath,
  isOperationsModuleEnabled,
} from '~/utils/operations-modules'

describe('operations-modules', () => {
  it('maps the three tool routes (demo prefix ignored)', () => {
    expect(getOperationsModuleForPath('/dashboard/cash-up')).toBe('cashUp')
    expect(getOperationsModuleForPath('/dashboard/stocktake')).toBe('stocktake')
    expect(getOperationsModuleForPath('/dashboard/debtors')).toBe('debtors')
    expect(getOperationsModuleForPath('/demo/dashboard/debtors')).toBe('debtors')
    expect(getOperationsModuleForPath('/dashboard/inventory')).toBeNull()
  })

  it('treats a tool as on unless the store set it to false', () => {
    expect(isOperationsModuleEnabled('cashUp', undefined)).toBe(true)
    expect(isOperationsModuleEnabled('cashUp', {})).toBe(true)
    expect(isOperationsModuleEnabled('cashUp', { cashUp: true })).toBe(true)
    expect(isOperationsModuleEnabled('cashUp', { cashUp: false })).toBe(false)
    expect(isOperationsModuleEnabled('debtors', { cashUp: false })).toBe(true)
  })
})
