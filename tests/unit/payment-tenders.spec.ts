import { describe, expect, it } from 'vitest'
import { mergePaymentTenders, normalizePaymentTenderList } from '~/utils/payment-tenders'

describe('payment-tenders', () => {
  it('defaults to cash, bank transfer, card and crypto', () => {
    expect(mergePaymentTenders(null)).toEqual(['Cash', 'Bank Transfer', 'Card', 'Crypto'])
  })

  it('dedupes custom list case-insensitively', () => {
    const list = normalizePaymentTenderList(['Cash', 'cash', 'OPay'])
    expect(list).toEqual(['Cash', 'OPay'])
  })
})
