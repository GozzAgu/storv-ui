/**
 * The periods the profit and loss page can show: a whole year, a month, one week of a month, or
 * the last few months. Each comes with the period before it (for comparison) and the smaller
 * pieces it breaks down into (a year into months, a month into weeks, a week into days).
 * All dates are the shop's local calendar; ends are exclusive.
 */

export type ProfitLossView =
  | 'year'
  | 'month'
  | 'week'
  | 'last_3_months'
  | 'last_6_months'
  | 'last_12_months'

export const PROFIT_LOSS_VIEWS: Array<{ value: ProfitLossView; label: string }> = [
  { value: 'year', label: 'Year' },
  { value: 'month', label: 'Month' },
  { value: 'week', label: 'Week' },
  { value: 'last_3_months', label: 'Last 3 months' },
  { value: 'last_6_months', label: 'Last 6 months' },
  { value: 'last_12_months', label: 'Last 12 months' },
]

export interface ProfitLossPeriod {
  view: ProfitLossView
  year: number
  /** 0 = January. Used by the month and week views. */
  month: number
  /** Which week of the month, from 0. Used by the week view. */
  week: number
}

/** One piece of a period: a month, a week or a day. */
export interface ProfitLossBucket {
  key: string
  /** e.g. "Dec 2026", "8-14 Dec", "Mon 14 Dec" */
  label: string
  /** For a chart axis: "Dec", "8-14", "Mon 14" */
  short: string
  start: Date
  end: Date
}

export interface ProfitLossRange {
  start: Date
  end: Date
  /** e.g. "December 2026", "Week 2 · 8-14 Dec 2026", "2026" */
  label: string
  /** A short column heading, e.g. "Dec 2026", "8-14 Dec", "2026" */
  short: string
  previous: { start: Date; end: Date; label: string; short: string }
  /** What `buckets` are, for headings: "Month", "Week" or "Day" */
  unit: 'Month' | 'Week' | 'Day'
  buckets: ProfitLossBucket[]
}

const ROLLING_MONTHS: Partial<Record<ProfitLossView, number>> = {
  last_3_months: 3,
  last_6_months: 6,
  last_12_months: 12,
}

export function isRollingView(view: ProfitLossView): boolean {
  return view in ROLLING_MONTHS
}

export function isProfitLossView(value: unknown): value is ProfitLossView {
  return PROFIT_LOSS_VIEWS.some((v) => v.value === value)
}

const day = (y: number, m: number, d: number) => new Date(y, m, d)
const addDays = (date: Date, n: number) =>
  day(date.getFullYear(), date.getMonth(), date.getDate() + n)

const fmt = (date: Date, opts: Intl.DateTimeFormatOptions) => date.toLocaleDateString('en-GB', opts)
const monthShort = (date: Date, withYear = true) =>
  fmt(date, withYear ? { month: 'short', year: 'numeric' } : { month: 'short' })

export const MONTH_NAMES = Array.from({ length: 12 }, (_, m) =>
  fmt(new Date(2000, m, 1), { month: 'long' })
)

/** "8-14 Dec", or "29 Dec - 4 Jan" across months. */
function daySpan(start: Date, endExclusive: Date, withYear = false): string {
  const last = addDays(endExclusive, -1)
  const year = withYear ? ` ${last.getFullYear()}` : ''
  if (start.getTime() === last.getTime())
    return `${fmt(start, { day: 'numeric', month: 'short' })}${year}`
  if (start.getMonth() === last.getMonth()) {
    return `${start.getDate()}-${last.getDate()} ${fmt(last, { month: 'short' })}${year}`
  }
  return `${fmt(start, { day: 'numeric', month: 'short' })} - ${fmt(last, {
    day: 'numeric',
    month: 'short',
  })}${year}`
}

function monthSpan(start: Date, endExclusive: Date): string {
  const last = day(endExclusive.getFullYear(), endExclusive.getMonth() - 1, 1)
  if (start.getTime() === last.getTime()) return fmt(start, { month: 'long', year: 'numeric' })
  const sameYear = start.getFullYear() === last.getFullYear()
  return `${monthShort(start, !sameYear)} - ${monthShort(last)}`
}

/**
 * The weeks of a month, Monday to Sunday, cut at the month's edges so they add up to exactly
 * the month (the first and last weeks may be short).
 */
export function weeksOfMonth(year: number, month: number): Array<{ start: Date; end: Date }> {
  const first = day(year, month, 1)
  const next = day(year, month + 1, 1)
  const weeks: Array<{ start: Date; end: Date }> = []
  let start = first
  while (start < next) {
    // Days until the next Monday (getDay: 0 = Sunday)
    const toMonday = (8 - start.getDay()) % 7 || 7
    const end = addDays(start, toMonday)
    weeks.push({ start, end: end < next ? end : next })
    start = end
  }
  return weeks
}

function monthBuckets(start: Date, end: Date): ProfitLossBucket[] {
  const out: ProfitLossBucket[] = []
  for (let c = start; c < end; c = day(c.getFullYear(), c.getMonth() + 1, 1)) {
    const next = day(c.getFullYear(), c.getMonth() + 1, 1)
    out.push({
      key: `${c.getFullYear()}-${String(c.getMonth() + 1).padStart(2, '0')}`,
      label: monthShort(c),
      short: monthShort(c, false),
      start: c,
      end: next,
    })
  }
  return out
}

function dayBuckets(start: Date, end: Date): ProfitLossBucket[] {
  const out: ProfitLossBucket[] = []
  for (let c = start; c < end; c = addDays(c, 1)) {
    out.push({
      key: `${c.getFullYear()}-${c.getMonth() + 1}-${c.getDate()}`,
      label: fmt(c, { weekday: 'short', day: 'numeric', month: 'short' }),
      short: fmt(c, { weekday: 'short', day: 'numeric' }),
      start: c,
      end: addDays(c, 1),
    })
  }
  return out
}

/** Keeps the month and week in range (e.g. week 5 of a month with only 5 weeks is index 4). */
export function normalizePeriod(p: ProfitLossPeriod): ProfitLossPeriod {
  const anchor = day(p.year, p.month, 1)
  const year = anchor.getFullYear()
  const month = anchor.getMonth()
  const weeks = weeksOfMonth(year, month).length
  return { view: p.view, year, month, week: Math.min(Math.max(0, p.week), weeks - 1) }
}

/** The period containing `now`, in the given view. */
export function currentPeriod(view: ProfitLossView, now = new Date()): ProfitLossPeriod {
  const weeks = weeksOfMonth(now.getFullYear(), now.getMonth())
  const week = Math.max(
    0,
    weeks.findIndex((w) => now >= w.start && now < w.end)
  )
  return { view, year: now.getFullYear(), month: now.getMonth(), week }
}

export function profitLossPeriodRange(p: ProfitLossPeriod, now = new Date()): ProfitLossRange {
  const { year, month, week } = normalizePeriod(p)

  const rolling = ROLLING_MONTHS[p.view]
  if (rolling) {
    const start = day(now.getFullYear(), now.getMonth() - rolling + 1, 1)
    const end = day(now.getFullYear(), now.getMonth() + 1, 1)
    const prevStart = day(start.getFullYear(), start.getMonth() - rolling, 1)
    return {
      start,
      end,
      label: monthSpan(start, end),
      short: monthSpan(start, end),
      previous: {
        start: prevStart,
        end: start,
        label: monthSpan(prevStart, start),
        short: monthSpan(prevStart, start),
      },
      unit: 'Month',
      buckets: monthBuckets(start, end),
    }
  }

  if (p.view === 'year') {
    const start = day(year, 0, 1)
    const end = day(year + 1, 0, 1)
    return {
      start,
      end,
      label: String(year),
      short: String(year),
      previous: {
        start: day(year - 1, 0, 1),
        end: start,
        label: String(year - 1),
        short: String(year - 1),
      },
      unit: 'Month',
      buckets: monthBuckets(start, end),
    }
  }

  if (p.view === 'week') {
    const weeks = weeksOfMonth(year, month)
    const w = weeks[week]!
    // The week before, which may be the last week of the month before
    const prevWeeks = week > 0 ? weeks : weeksOfMonth(year, month - 1)
    const pw = week > 0 ? prevWeeks[week - 1]! : prevWeeks[prevWeeks.length - 1]!
    const prevIndex = week > 0 ? week : prevWeeks.length
    return {
      start: w.start,
      end: w.end,
      label: `Week ${week + 1} · ${daySpan(w.start, w.end, true)}`,
      short: daySpan(w.start, w.end),
      previous: {
        start: pw.start,
        end: pw.end,
        label: `Week ${prevIndex} · ${daySpan(pw.start, pw.end, true)}`,
        short: daySpan(pw.start, pw.end),
      },
      unit: 'Day',
      buckets: dayBuckets(w.start, w.end),
    }
  }

  // Month
  const start = day(year, month, 1)
  const end = day(year, month + 1, 1)
  const prevStart = day(year, month - 1, 1)
  return {
    start,
    end,
    label: fmt(start, { month: 'long', year: 'numeric' }),
    short: monthShort(start),
    previous: {
      start: prevStart,
      end: start,
      label: fmt(prevStart, { month: 'long', year: 'numeric' }),
      short: monthShort(prevStart),
    },
    unit: 'Week',
    buckets: weeksOfMonth(year, month).map((w, i) => ({
      key: `w${i + 1}`,
      label: `Week ${i + 1} · ${daySpan(w.start, w.end)}`,
      short: daySpan(w.start, w.end),
      start: w.start,
      end: w.end,
    })),
  }
}

/** The period one step earlier (-1) or later (+1) in the same view. */
export function stepPeriod(p: ProfitLossPeriod, direction: 1 | -1): ProfitLossPeriod {
  const n = normalizePeriod(p)
  if (p.view === 'year') return { ...n, year: n.year + direction }
  if (p.view === 'week') {
    const next = n.week + direction
    if (next >= 0 && next < weeksOfMonth(n.year, n.month).length) return { ...n, week: next }
    const moved = normalizePeriod({ ...n, month: n.month + direction, week: 0 })
    return direction > 0
      ? moved
      : { ...moved, week: weeksOfMonth(moved.year, moved.month).length - 1 }
  }
  return normalizePeriod({ ...n, month: n.month + direction, week: 0 })
}

/** Whether a period has started by `now` (later ones have nothing to show yet). */
export function periodHasStarted(p: ProfitLossPeriod, now = new Date()): boolean {
  return profitLossPeriodRange(p, now).start <= now
}
