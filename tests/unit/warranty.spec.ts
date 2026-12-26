import { describe, expect, it } from 'vitest'
import {
  isWarrantyTerm,
  parseWarrantyText,
  receiptWarrantyText,
  resolveWarrantySettings,
  warrantyEndDay,
  warrantyStatus,
  warrantyTermFor,
  warrantyTermLabel,
} from '~/utils/warranty'

const settings = resolveWarrantySettings({
  enabled: true,
  defaultTerm: '7d',
  categories: [
    { name: ' Phones ', term: '12m' },
    { name: 'Chargers', term: 'none' },
    { name: 'Broken', term: 'forever' },
  ],
})

describe('warranty lengths', () => {
  it('prefers the product, then the closest category, then the usual length', () => {
    expect(warrantyTermFor(settings, {}, ['iPhones', 'phones'])).toBe('12m')
    expect(warrantyTermFor(settings, {}, ['Chargers', 'Phones'])).toBe('none')
    expect(warrantyTermFor(settings, {}, ['Broken'])).toBe('7d')
    expect(warrantyTermFor(settings, { Warranty: '6 months' }, ['Phones'])).toBe('6m')
    expect(warrantyTermFor(settings, { warranty: 'ask the owner' }, ['Phones'])).toBe('12m')
    expect(warrantyTermFor({ ...settings, enabled: false }, {}, ['Phones'])).toBeUndefined()
  })

  it('reads what shops type, and refuses to guess', () => {
    const typed = ['1 year', '2yrs', '30 days', '2 weeks', '6-month warranty', 'No warranty']
    expect(typed.map(parseWarrantyText)).toEqual(['12m', '24m', '30d', '14d', '6m', 'none'])
    for (const vague of ['12', 'yes', '', undefined]) {
      expect(parseWarrantyText(vague)).toBeUndefined()
    }
    expect(isWarrantyTerm('0d')).toBe(false)
    expect(['12m', '18m', '1d', 'none'].map(warrantyTermLabel)).toEqual([
      '1 year',
      '18 months',
      '1 day',
      'No warranty',
    ])
  })
})

describe('end dates', () => {
  it('counts in shop days and never spills past a short month', () => {
    expect(warrantyEndDay('1m', new Date('2027-01-31T10:00:00Z'))).toBe('2027-02-28')
    expect(warrantyEndDay('12m', new Date('2028-02-29T10:00:00Z'))).toBe('2029-02-28')
    // 23:30 UTC is already the next day in Lagos.
    expect(warrantyEndDay('7d', new Date('2026-12-25T23:30:00Z'))).toBe('2027-01-02')
    expect(warrantyEndDay('none', new Date())).toBeNull()
  })

  it('covers the whole last day', () => {
    const date = new Date('2026-03-12T09:00:00Z')
    const at = (now: string) => warrantyStatus('12m', { status: 'completed', date }, new Date(now))
    expect(at('2027-03-12T22:59:00Z').label).toBe('Covered until 12 March 2027')
    expect(at('2027-03-12T23:01:00Z').label).toBe('Expired on 12 March 2027')
  })

  it('starts when a balance is paid, and says so on the receipt until then', () => {
    const date = new Date('2026-01-01T09:00:00Z')
    expect(receiptWarrantyText('6m', { status: 'balance_due', date })).toBe(
      '6 months, starts when paid in full'
    )
    const completedAt = new Date('2026-02-01T09:00:00Z')
    expect(receiptWarrantyText('6m', { status: 'completed', date, completedAt })).toBe(
      'until 1 August 2026'
    )
    expect(receiptWarrantyText(undefined, { status: 'completed', date })).toBeNull()
    expect(receiptWarrantyText('6m', { status: 'refunded', date })).toBeNull()
  })
})
