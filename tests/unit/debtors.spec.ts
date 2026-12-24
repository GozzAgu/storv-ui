import { describe, expect, it } from 'vitest'
import { buildDebtorLedger, totalOutstanding, debtorReminderText } from '~/utils/debtors'
import type { Receipt } from '~/stores/receipts'

const fmt = (n: number) => `₦${n.toLocaleString()}`

function receipt(partial: Partial<Receipt>): Receipt {
  return {
    id: Math.random().toString(36).slice(2),
    customerName: '',
    date: new Date().toISOString(),
    items: [],
    total: 0,
    status: 'completed',
    paymentMethod: 'Cash',
    ...partial,
  } as Receipt
}

describe('buildDebtorLedger', () => {
  it('groups outstanding receipts by customer and sums what they owe', () => {
    const rows = buildDebtorLedger([
      receipt({ customerName: 'Ada', customerPhone: '0803', total: 265000, status: 'balance_due', amountPaid: 145000, balanceDue: 120000, receiptNumber: 'R1' }),
      receipt({ customerName: 'Ada', customerPhone: '0803', total: 29000, status: 'balance_due', amountPaid: 9000, balanceDue: 20000, receiptNumber: 'R2' }),
      receipt({ customerName: 'Chidi', customerPhone: '0812', total: 265000, status: 'balance_due', amountPaid: 180000, balanceDue: 85000, receiptNumber: 'R3' }),
    ])

    expect(rows.map((r) => r.customerName)).toEqual(['Ada', 'Chidi']) // sorted by owed desc
    const ada = rows[0]!
    expect(ada.totalOwed).toBe(140000)
    expect(ada.receipts).toHaveLength(2)
    expect(totalOutstanding(rows)).toBe(225000)
  })

  it('excludes paid, refunded, cancelled and walk-in sales', () => {
    const rows = buildDebtorLedger([
      receipt({ customerName: 'Fully Paid', total: 1000, status: 'completed' }),
      receipt({ customerName: 'Refunded', total: 1000, status: 'refunded', balanceDue: 1000, amountPaid: 0 }),
      receipt({ customerName: 'Cancelled', total: 1000, status: 'cancelled', balanceDue: 1000, amountPaid: 0 }),
      receipt({ customerName: 'Walk-in customer', total: 1000, status: 'balance_due', amountPaid: 0, balanceDue: 1000 }),
      receipt({ customerName: 'Real Debtor', customerPhone: '090', total: 1000, status: 'balance_due', amountPaid: 400, balanceDue: 600 }),
    ])

    expect(rows.map((r) => r.customerName)).toEqual(['Real Debtor'])
  })

  it('writes a reminder that names the customer and the amount', () => {
    const [ada] = buildDebtorLedger([
      receipt({ customerName: 'Ada Okonkwo', customerPhone: '0803', total: 100, status: 'balance_due', amountPaid: 40, balanceDue: 60, receiptNumber: 'R9' }),
    ])
    const text = debtorReminderText(ada!, { storeName: 'Lagos Store', fmt })
    expect(text).toContain('Ada')
    expect(text).toContain('Lagos Store')
    expect(text).toContain(fmt(60))
  })
})
