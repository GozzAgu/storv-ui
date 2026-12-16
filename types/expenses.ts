/**
 * Business expenses: money the branch spends to run (rent, salaries, power...), kept so the
 * profit and loss page can show net profit. Stored at users/{owner}/stores/{store}/expenses.
 * Keep the category list and limits in step with `validExpense` in firestore.rules.
 */

export const EXPENSE_CATEGORIES = [
  'rent',
  'salaries',
  'power_fuel',
  'transport',
  'internet_airtime',
  'marketing',
  'repairs',
  'bank_charges',
  'taxes_levies',
  'supplies',
  'other',
] as const

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number]

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  rent: 'Rent',
  salaries: 'Salaries & wages',
  power_fuel: 'Power & fuel',
  transport: 'Transport & delivery',
  internet_airtime: 'Internet & airtime',
  marketing: 'Marketing & ads',
  repairs: 'Repairs & maintenance',
  bank_charges: 'Bank & POS charges',
  taxes_levies: 'Taxes & levies',
  supplies: 'Shop supplies',
  other: 'Other',
}

/** Most an expense note may hold. */
export const EXPENSE_NOTE_MAX = 300
/** Largest single expense the app accepts (a typo guard, not a business limit). */
export const EXPENSE_AMOUNT_MAX = 999_999_999_999

export interface Expense {
  id: string
  storeId: string
  category: ExpenseCategory
  /** In the shop's base currency, as entered. */
  amount: number
  /** The day the money was spent, as YYYY-MM-DD (the shop's local date). */
  spentOn: string
  note: string
  createdByName: string
  createdAt: string | null
  updatedByName: string
  updatedAt: string | null
  /** Set on a month's share of a repeating expense; the id of that repeating expense. */
  recurringId?: string
}

export interface ExpenseInput {
  category: ExpenseCategory
  amount: number
  spentOn: string
  note: string
}

export function isExpenseCategory(value: unknown): value is ExpenseCategory {
  return typeof value === 'string' && (EXPENSE_CATEGORIES as readonly string[]).includes(value)
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/

/** Returns an error message for the form, or null when the expense can be saved. */
export function validateExpenseInput(input: Partial<ExpenseInput>): string | null {
  if (!isExpenseCategory(input.category)) return 'Pick a category.'
  const amount = Number(input.amount)
  if (!Number.isFinite(amount) || amount <= 0) return 'Enter how much was spent.'
  if (amount > EXPENSE_AMOUNT_MAX) return 'That amount is too large. Check for extra zeros.'
  if (!input.spentOn || !DAY_RE.test(input.spentOn)) return 'Pick the date it was spent.'
  if ((input.note ?? '').length > EXPENSE_NOTE_MAX) {
    return `Keep the note under ${EXPENSE_NOTE_MAX} characters.`
  }
  return null
}

/** Local calendar day as YYYY-MM-DD. */
export function toDayKey(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

// ---- Monthly repeating expenses ----
// Stored at users/{owner}/stores/{store}/recurringExpenses. Nothing is copied per month: each
// month from startMonth (to endMonth, once stopped) counts as one expense on its day.
// Keep in step with `validRecurringExpense` in firestore.rules.

export interface RecurringExpense {
  id: string
  storeId: string
  category: ExpenseCategory
  amount: number
  note: string
  /** Day of the month it is paid, 1–31; short months use their last day. */
  dayOfMonth: number
  /** First month it counts, YYYY-MM. */
  startMonth: string
  /** Last month it counts, YYYY-MM, or '' while it keeps going. */
  endMonth: string
  createdByName: string
  createdAt: string | null
  updatedByName: string
  updatedAt: string | null
}

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/

/** Local calendar month as YYYY-MM. */
export function toMonthKey(date: Date): string {
  return toDayKey(date).slice(0, 7)
}

/** The month `count` months after (or before, when negative) a YYYY-MM month. */
export function addMonths(month: string, count: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number]
  return toMonthKey(new Date(y, m - 1 + count, 1))
}

/** The day a repeating expense falls on in a month, as YYYY-MM-DD. */
export function recurringDayIn(month: string, dayOfMonth: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number]
  const lastDay = new Date(y, m, 0).getDate()
  return `${month}-${String(Math.min(dayOfMonth, lastDay)).padStart(2, '0')}`
}

export function isMonthKey(value: unknown): value is string {
  return typeof value === 'string' && MONTH_RE.test(value)
}

/** Whether it still repeats (nobody has stopped it); a stopped one may still count this month. */
export function isRecurringActive(r: RecurringExpense): boolean {
  return !r.endMonth
}

/**
 * Each month's share of the repeating expenses, as ordinary expenses, up to and including
 * `until` (later months haven't been paid yet).
 */
export function expandRecurringExpenses(list: RecurringExpense[], until: Date): Expense[] {
  const lastDay = toDayKey(until)
  const lastMonth = toMonthKey(until)
  const out: Expense[] = []
  for (const r of list) {
    if (!isMonthKey(r.startMonth) || !(r.amount > 0)) continue
    const end = r.endMonth && r.endMonth < lastMonth ? r.endMonth : lastMonth
    // A guard against a bad start date running away; 50 years of months is plenty.
    for (
      let month = r.startMonth, n = 0;
      month <= end && n < 600;
      month = addMonths(month, 1), n++
    ) {
      const spentOn = recurringDayIn(month, r.dayOfMonth)
      if (spentOn > lastDay) break
      out.push({
        id: `${r.id}:${month}`,
        storeId: r.storeId,
        category: r.category,
        amount: r.amount,
        spentOn,
        note: r.note,
        createdByName: r.createdByName,
        createdAt: r.createdAt,
        updatedByName: r.updatedByName,
        updatedAt: r.updatedAt,
        recurringId: r.id,
      })
    }
  }
  return out
}

/**
 * The month to stop a repeating expense at: this month when this month's payment day has
 * come, otherwise last month. Null when it never counted at all (it can just be deleted).
 */
export function recurringStopMonth(r: RecurringExpense, now: Date = new Date()): string | null {
  const month = toMonthKey(now)
  const paidThisMonth = recurringDayIn(month, r.dayOfMonth) <= toDayKey(now)
  const end = paidThisMonth ? month : addMonths(month, -1)
  return end < r.startMonth ? null : end
}
