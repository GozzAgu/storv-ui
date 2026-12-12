import { beforeEach, describe, expect, it } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useDemoAppStore } from '~/stores/demoApp'

/** Demo balance payments stay in the browser (the dialog no longer calls the sales API). */
describe('demo recordBalancePayment', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  function setup() {
    const demo = useDemoAppStore()
    demo.reset()
    const receipt = demo.currentStore.receipts.find((r) => r.status === 'balance_due')!
    return { demo, receipt, owed: receipt.balanceDue!, paid: receipt.amountPaid! }
  }

  it('records part of the balance and keeps the sale open', () => {
    const { demo, receipt, owed, paid } = setup()
    const res = demo.recordBalancePayment(receipt.id, 20000, 'Cash')
    expect(res).toEqual({ amountPaid: paid + 20000, balanceDue: owed - 20000, completed: false })
    expect(receipt.status).toBe('balance_due')
    expect(receipt.payments).toHaveLength(1)
    expect(receipt.payments![0]).toMatchObject({ amount: 20000, method: 'Cash' })
  })

  it('completes the sale when the balance is paid off', () => {
    const { demo, receipt, owed, paid } = setup()
    const res = demo.recordBalancePayment(receipt.id, owed, 'Transfer')
    expect(res.completed).toBe(true)
    expect(receipt.status).toBe('completed')
    expect(receipt.balanceDue).toBe(0)
    expect(receipt.amountPaid).toBe(paid + owed)
    expect(receipt.paymentMethod).toBe('Transfer')
  })

  it('refuses zero, overpayment and already-paid sales', () => {
    const { demo, receipt, owed } = setup()
    expect(() => demo.recordBalancePayment(receipt.id, 0, 'Cash')).toThrow()
    expect(() => demo.recordBalancePayment(receipt.id, owed + 1, 'Cash')).toThrow()
    demo.recordBalancePayment(receipt.id, owed, 'Cash')
    expect(() => demo.recordBalancePayment(receipt.id, 1, 'Cash')).toThrow()
  })
})
