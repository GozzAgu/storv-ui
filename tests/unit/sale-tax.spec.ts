import { describe, expect, it } from 'vitest'
import {
  DEFAULT_VAT_RATE,
  computeVat,
  receiptVatFields,
  resolveStoreTaxConfig,
  type StoreTaxConfig,
} from '~/utils/sale-tax'

const inclusive: StoreTaxConfig = { vatEnabled: true, vatRate: 7.5, vatMode: 'inclusive' }
const exclusive: StoreTaxConfig = { vatEnabled: true, vatRate: 7.5, vatMode: 'exclusive' }

describe('resolveStoreTaxConfig', () => {
  it('defaults to VAT off at the standard rate', () => {
    const cfg = resolveStoreTaxConfig(undefined)
    expect(cfg.vatEnabled).toBe(false)
    expect(cfg.vatRate).toBe(DEFAULT_VAT_RATE)
    expect(cfg.vatMode).toBe('inclusive')
  })

  it('reads a valid enabled config', () => {
    const cfg = resolveStoreTaxConfig({
      vatEnabled: true,
      vatRate: 7.5,
      vatMode: 'exclusive',
      tin: ' 12345678-0001 ',
      businessRegName: ' Acme Ltd ',
    })
    expect(cfg).toEqual({
      vatEnabled: true,
      vatRate: 7.5,
      vatMode: 'exclusive',
      tin: '12345678-0001',
      businessRegName: 'Acme Ltd',
    })
  })

  it('treats missing, zero, negative or absurd rates as off', () => {
    expect(resolveStoreTaxConfig({ vatEnabled: true }).vatEnabled).toBe(false)
    expect(resolveStoreTaxConfig({ vatEnabled: true, vatRate: 0 }).vatEnabled).toBe(false)
    expect(resolveStoreTaxConfig({ vatEnabled: true, vatRate: -5 }).vatEnabled).toBe(false)
    expect(resolveStoreTaxConfig({ vatEnabled: true, vatRate: 150 }).vatEnabled).toBe(false)
  })

  it('treats vatEnabled falsey as off even with a rate', () => {
    expect(resolveStoreTaxConfig({ vatEnabled: false, vatRate: 7.5 }).vatEnabled).toBe(false)
    expect(resolveStoreTaxConfig({ vatRate: 7.5 }).vatEnabled).toBe(false)
  })
})

describe('computeVat — inclusive (default)', () => {
  it('extracts VAT without changing the amount the customer pays', () => {
    const b = computeVat(10750, inclusive)!
    expect(b.vatMode).toBe('inclusive')
    expect(b.vatGross).toBe(10750) // unchanged: total is untouched
    expect(b.vatAmount).toBe(750)
    expect(b.vatNet).toBe(10000)
    expect(b.vatNet + b.vatAmount).toBe(b.vatGross)
  })

  it('rounds to kobo and still reconciles net + vat = gross', () => {
    const b = computeVat(999.99, inclusive)!
    expect(roundTo2(b.vatNet + b.vatAmount)).toBe(999.99)
    expect(b.vatGross).toBe(999.99)
  })
})

describe('computeVat — exclusive', () => {
  it('adds VAT on top', () => {
    const b = computeVat(10000, exclusive)!
    expect(b.vatMode).toBe('exclusive')
    expect(b.vatNet).toBe(10000)
    expect(b.vatAmount).toBe(750)
    expect(b.vatGross).toBe(10750)
  })
})

describe('computeVat — not applicable', () => {
  it('returns null when VAT is off', () => {
    expect(computeVat(10000, resolveStoreTaxConfig(undefined))).toBeNull()
  })

  it('returns null for a zero or negative base', () => {
    expect(computeVat(0, inclusive)).toBeNull()
    expect(computeVat(-100, inclusive)).toBeNull()
  })
})

describe('receiptVatFields', () => {
  it('maps a breakdown and snapshots the TIN', () => {
    const fields = receiptVatFields(computeVat(10750, inclusive), '12345678-0001')
    expect(fields).toEqual({
      vatRate: 7.5,
      vatMode: 'inclusive',
      vatNet: 10000,
      vatAmount: 750,
      tin: '12345678-0001',
    })
  })

  it('omits TIN when absent and returns null for no VAT', () => {
    const fields = receiptVatFields(computeVat(10750, inclusive))
    expect(fields).not.toHaveProperty('tin')
    expect(receiptVatFields(null)).toBeNull()
  })
})

function roundTo2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100
}
