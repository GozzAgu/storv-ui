import { describe, expect, it } from 'vitest'
import {
  addMonths,
  expandRecurringExpenses,
  recurringDayIn,
  recurringStopMonth,
  type RecurringExpense,
} from '~/types/expenses'

function rent(extra: Partial<RecurringExpense> = {}): RecurringExpense {
  return {
    id: 'r1',
    storeId: 's1',
    category: 'rent',
    amount: 100,
    note: 'Shop rent',
    dayOfMonth: 5,
    startMonth: '2026-10',
    endMonth: '',
    createdByName: 'Ada',
    createdAt: null,
    updatedByName: '',
    updatedAt: null,
    ...extra,
  }
}

describe('repeating expenses', () => {
  it('moves across years', () => {
    expect(addMonths('2026-12', 1)).toBe('2027-01')
    expect(addMonths('2026-01', -1)).toBe('2025-12')
  })

  it('uses the last day in short months', () => {
    expect(recurringDayIn('2027-02', 31)).toBe('2027-02-28')
    expect(recurringDayIn('2028-02', 31)).toBe('2028-02-29')
    expect(recurringDayIn('2026-12', 3)).toBe('2026-12-03')
  })

  it('counts one expense per month up to today, not later', () => {
    const rows = expandRecurringExpenses([rent()], new Date(2026, 11, 16))
    expect(rows.map((r) => r.spentOn)).toEqual(['2026-10-05', '2026-11-05', '2026-12-05'])
    expect(rows.every((r) => r.recurringId === 'r1' && r.amount === 100)).toBe(true)
    // This month's day hasn't come yet
    const early = expandRecurringExpenses([rent({ dayOfMonth: 20 })], new Date(2026, 11, 16))
    expect(early.map((r) => r.spentOn)).toEqual(['2026-10-20', '2026-11-20'])
  })

  it('stops counting after the end month', () => {
    const rows = expandRecurringExpenses([rent({ endMonth: '2026-11' })], new Date(2027, 2, 1))
    expect(rows.map((r) => r.spentOn)).toEqual(['2026-10-05', '2026-11-05'])
  })

  it('counts nothing before it starts', () => {
    expect(
      expandRecurringExpenses([rent({ startMonth: '2027-01' })], new Date(2026, 11, 16))
    ).toEqual([])
  })

  it('stops at this month once its day has come, otherwise last month', () => {
    expect(recurringStopMonth(rent(), new Date(2026, 11, 16))).toBe('2026-12')
    expect(recurringStopMonth(rent({ dayOfMonth: 20 }), new Date(2026, 11, 16))).toBe('2026-11')
    // Never counted yet: nothing to keep
    expect(
      recurringStopMonth(rent({ startMonth: '2026-12', dayOfMonth: 20 }), new Date(2026, 11, 16))
    ).toBeNull()
  })
})

describe('repeating expense status', () => {
  it('counts as stopped as soon as it has an end month', async () => {
    const { isRecurringActive } = await import('~/types/expenses')
    expect(isRecurringActive(rent())).toBe(true)
    expect(isRecurringActive(rent({ endMonth: '2026-12' }))).toBe(false)
  })
})
