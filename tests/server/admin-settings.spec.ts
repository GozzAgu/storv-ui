// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { branchDetailsUpdate, sharedSettingsUpdate } from '~/server/utils/admin-settings'

function statusOf(fn: () => unknown): number | undefined {
  try {
    fn()
    return undefined
  } catch (e) {
    return (e as { statusCode?: number }).statusCode
  }
}

describe('sharedSettingsUpdate', () => {
  it('saves warranty lengths, and receipt numbering without wiping the wording', () => {
    const values = {
      enabled: true,
      defaultTerm: '7d',
      categories: [{ name: 'Phones', term: '12m' }],
      warrantyPolicy: ' Factory faults only ',
    }
    const { warrantyPolicy: _wording, ...lengths } = values
    expect(sharedSettingsUpdate('warranty', values)).toEqual({
      'storeDetails.settings.warranty': lengths,
      'storeDetails.settings.receipt.warrantyPolicy': 'Factory faults only',
    })
    expect(statusOf(() => sharedSettingsUpdate('warranty', { ...values, defaultTerm: 'x' }))).toBe(
      400
    )
    expect(
      sharedSettingsUpdate('receipt', { prefix: 'R', nextNumber: 5, autoPrint: true })
    ).not.toHaveProperty(['storeDetails.settings.receipt'])
  })

  it('writes each section by field path only', () => {
    expect(
      Object.keys(
        sharedSettingsUpdate('business', { storeName: 'Ada Stores', storeEmail: 'a@b.co' })
      ).sort()
    ).toEqual([
      'storeDetails.storeAddress',
      'storeDetails.storeDescription',
      'storeDetails.storeEmail',
      'storeDetails.storeName',
      'storeDetails.storePhone',
    ])
    expect(
      sharedSettingsUpdate('inventory', {
        lowStockThreshold: '7',
        autoReorder: false,
        defaultCategory: 'food',
      })
    ).toEqual({
      'storeDetails.settings.inventory': {
        lowStockThreshold: 7,
        autoReorder: false,
        defaultCategory: 'food',
      },
    })
    expect(sharedSettingsUpdate('payment', { paymentMethods: [' Cash ', 'cash', 'OPay'] })).toEqual(
      { 'storeDetails.settings.payment': { paymentMethods: ['Cash', 'OPay'] } }
    )
  })

  it('writes the tax (VAT) section with defaults and trimming', () => {
    expect(
      sharedSettingsUpdate('tax', {
        vatEnabled: true,
        vatRate: '7.5',
        vatMode: 'inclusive',
        tin: ' 12345678-0001 ',
        businessRegName: ' acme ltd ',
      })
    ).toEqual({
      'storeDetails.settings.tax': {
        vatEnabled: true,
        vatRate: 7.5,
        vatMode: 'inclusive',
        tin: '12345678-0001',
        businessRegName: 'Acme Ltd',
      },
    })
    // Unknown mode falls back to inclusive; VAT may be saved off with a zero rate.
    expect(
      sharedSettingsUpdate('tax', { vatEnabled: false, vatRate: 0, vatMode: 'weird' })
    ).toEqual({
      'storeDetails.settings.tax': {
        vatEnabled: false,
        vatRate: 0,
        vatMode: 'inclusive',
        tin: '',
        businessRegName: '',
      },
    })
  })

  it('rejects an enabled tax section with no rate, or an out-of-range rate', () => {
    expect(statusOf(() => sharedSettingsUpdate('tax', { vatEnabled: true, vatRate: 0 }))).toBe(400)
    expect(statusOf(() => sharedSettingsUpdate('tax', { vatEnabled: true, vatRate: 150 }))).toBe(
      400
    )
    expect(statusOf(() => sharedSettingsUpdate('tax', { vatEnabled: 'yes', vatRate: 7.5 }))).toBe(
      400
    )
  })

  it('rejects unknown sections and bad values', () => {
    expect(statusOf(() => sharedSettingsUpdate('subscription', { plan: 'x' }))).toBe(400)
    expect(statusOf(() => sharedSettingsUpdate('business', {}))).toBe(400)
    expect(statusOf(() => sharedSettingsUpdate('business', { storeName: 'x'.repeat(121) }))).toBe(
      400
    )
    expect(
      statusOf(() =>
        sharedSettingsUpdate('inventory', {
          lowStockThreshold: 0,
          autoReorder: false,
          defaultCategory: 'general',
        })
      )
    ).toBe(400)
    expect(
      statusOf(() =>
        sharedSettingsUpdate('inventory', {
          lowStockThreshold: 5,
          autoReorder: false,
          defaultCategory: 'weapons',
        })
      )
    ).toBe(400)
    expect(
      statusOf(() =>
        sharedSettingsUpdate('receipt', { prefix: 'R', nextNumber: 1.5, autoPrint: true })
      )
    ).toBe(400)
    expect(
      statusOf(() =>
        sharedSettingsUpdate('receipt', { prefix: 'R', nextNumber: 5, autoPrint: 'yes' })
      )
    ).toBe(400)
    expect(
      statusOf(() => sharedSettingsUpdate('payment', { paymentMethods: Array(31).fill('Cash') }))
    ).toBe(400)
    expect(statusOf(() => sharedSettingsUpdate('payment', { paymentMethods: [{}] }))).toBe(400)
    expect(statusOf(() => sharedSettingsUpdate('receipt', null))).toBe(400)
  })
})

describe('branchDetailsUpdate', () => {
  it('keeps only the detail fields; never whether the branch is active or who owns it', () => {
    const details = branchDetailsUpdate({
      name: 'ikeja',
      address: '1 Allen Avenue',
      isActive: false,
      ownerId: 'someone-else',
    })
    expect(Object.keys(details).sort()).toEqual([
      'address',
      'description',
      'email',
      'name',
      'phone',
      'sellScreenNote',
    ])
    expect(details.name).toBe('Ikeja')
  })

  it('requires a name', () => {
    expect(statusOf(() => branchDetailsUpdate({ name: '  ' }))).toBe(400)
    expect(statusOf(() => branchDetailsUpdate(undefined))).toBe(400)
  })
})
