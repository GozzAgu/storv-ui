import { describe, it, expect } from 'vitest'
import {
  computeBalanceDue,
  isBalanceFullyPaid,
  normalizePayments,
  paymentsForFirestore,
  receiptAmountPaid,
  receiptBalanceDue,
  receiptSaleTotal,
} from '~/utils/receipt-balance'

describe('receipt-balance', () => {
  it('computes balance due', () => {
    expect(computeBalanceDue(100, 40)).toBe(60)
    expect(computeBalanceDue(100, 100)).toBe(0)
  })

  it('detects fully paid', () => {
    expect(isBalanceFullyPaid(100, 100)).toBe(true)
    expect(isBalanceFullyPaid(100, 99.99)).toBe(false)
  })

  it('sums payments when amountPaid missing', () => {
    const paid = receiptAmountPaid({
      payments: [
        { amount: 50, method: 'Cash', paidAt: new Date() },
        { amount: 25, method: 'Card', paidAt: new Date() },
      ],
    })
    expect(paid).toBe(75)
  })

  it('leaves a commission out of the sale total', () => {
    expect(receiptSaleTotal({ total: 36_500, commissionAmount: 1_500 })).toBe(35_000)
    expect(
      receiptSaleTotal({ total: 35_000, commissionAmount: 1_500, commissionExcluded: true })
    ).toBe(35_000)
    expect(receiptSaleTotal({ total: 35_000 })).toBe(35_000)
  })

  it('does not leave a folded commission inside the balance still owed', () => {
    expect(
      receiptBalanceDue({
        total: 36_500,
        commissionAmount: 1_500,
        amountPaid: 10_000,
        balanceDue: 26_500,
      })
    ).toBe(25_000)
  })

  it('uses balanceDue field when set', () => {
    expect(
      receiptBalanceDue({
        total: 200,
        amountPaid: 50,
        balanceDue: 150,
      })
    ).toBe(150)
  })

  it('normalizePayments omits recordedBy when absent', () => {
    const rows = normalizePayments([{ amount: 100, method: 'Cash', paidAt: new Date() }])
    expect(rows[0]).not.toHaveProperty('recordedBy')
  })

  it('paymentsForFirestore strips undefined nested fields', () => {
    const payload = paymentsForFirestore(
      normalizePayments([{ amount: 5_000_000, method: 'Cash', paidAt: new Date() }])
    )
    expect(payload[0]?.recordedBy).toBeUndefined()
    expect(Object.values(payload[0] ?? {}).every((v) => v !== undefined)).toBe(true)
  })
})
