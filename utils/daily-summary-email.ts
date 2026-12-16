/**
 * The owner's end-of-day summary email: every branch's sales for the day in one message.
 * Built from `summarizeDaySales` results on the server (server/utils/daily-summary.ts). Kept
 * channel-neutral where it can be, so a WhatsApp version can reuse `dailySummaryHeadline`.
 */
import type { DaySalesSummary } from '~/utils/day-sales-summary'

/** Lagos time the evening job runs; the Vercel cron is set an hour earlier, in UTC. */
export const DAILY_SUMMARY_LOCAL_HOUR = 20
export const DAILY_SUMMARY_TOP_ROWS = 3

export interface DailySummaryBranch {
  name: string
  summary: DaySalesSummary
}

export interface DailySummaryEmailInput {
  businessName: string
  /** `YYYY-MM-DD` in the store's time zone. */
  dayKey: string
  branches: DailySummaryBranch[]
  formatMoney: (amount: number) => string
  /** Where "Open Storvv" goes. */
  appUrl: string
  /** Settings page, to turn the email off. */
  settingsUrl: string
}

export interface DailySummaryEmail {
  subject: string
  html: string
  text: string
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

/** "Thu 11 Dec" for a `YYYY-MM-DD` key, the same wherever the server runs. */
export function formatSummaryDay(dayKey: string): string {
  const [y, m, d] = dayKey.split('-').map(Number) as [number, number, number]
  return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })
}

export interface DailySummaryTotals {
  count: number
  sold: number
  collected: number
  owed: number
  vat: number
  refunds: number
  previousSold: number
}

export function dailySummaryTotals(branches: DailySummaryBranch[]): DailySummaryTotals {
  return branches.reduce<DailySummaryTotals>(
    (t, { summary: s }) => ({
      count: t.count + s.count,
      sold: t.sold + s.sold,
      collected: t.collected + s.collected,
      owed: t.owed + s.owed,
      vat: t.vat + (s.vat || 0),
      refunds: t.refunds + s.refunds.amount,
      previousSold: t.previousSold + s.comparison.previousSold,
    }),
    { count: 0, sold: 0, collected: 0, owed: 0, vat: 0, refunds: 0, previousSold: 0 }
  )
}

/** "14 sales · ₦380,000 (up 12% on yesterday)", or a no-sales line. */
export function dailySummaryHeadline(
  totals: DailySummaryTotals,
  formatMoney: (amount: number) => string
): string {
  if (totals.count === 0) return 'No sales were recorded today.'
  let change = ''
  if (totals.previousSold > 0) {
    const pct = Math.round(((totals.sold - totals.previousSold) / totals.previousSold) * 100)
    change =
      pct === 0
        ? ' (same as yesterday)'
        : ` (${pct > 0 ? 'up' : 'down'} ${Math.abs(pct)}% on yesterday)`
  }
  return `${plural(totals.count, 'sale')} · ${formatMoney(totals.sold)}${change}`
}

function branchLines(branch: DailySummaryBranch, money: (n: number) => string): string[] {
  const s = branch.summary
  const lines: string[] = [`${plural(s.count, 'sale')} · ${money(s.sold)} sold`]
  if (s.collected !== s.sold) lines.push(`Collected ${money(s.collected)}`)
  if (s.owed > 0) lines.push(`Still owed by customers: ${money(s.owed)}`)
  if (s.vat > 0) lines.push(`VAT collected: ${money(s.vat)}`)
  if (s.refunds.count > 0) {
    lines.push(`${plural(s.refunds.count, 'refund')}: ${money(s.refunds.amount)}`)
  }
  const products = s.products.slice(0, DAILY_SUMMARY_TOP_ROWS)
  if (products.length) {
    lines.push(`Best sellers: ${products.map((p) => `${p.name} (${p.quantity})`).join(', ')}`)
  }
  const sellers = s.sellers.slice(0, DAILY_SUMMARY_TOP_ROWS)
  if (sellers.length > 1 || (sellers.length === 1 && s.count > 0)) {
    lines.push(`Top staff: ${sellers.map((p) => `${p.name} ${money(p.amount)}`).join(', ')}`)
  }
  return lines
}

export function buildDailySummaryEmail(input: DailySummaryEmailInput): DailySummaryEmail {
  const money = input.formatMoney
  const day = formatSummaryDay(input.dayKey)
  const totals = dailySummaryTotals(input.branches)
  const headline = dailySummaryHeadline(totals, money)
  const business = input.businessName.trim() || 'Your store'
  const active = input.branches.filter((b) => b.summary.count > 0 || b.summary.refunds.count > 0)
  const quiet = input.branches.filter((b) => !active.includes(b)).map((b) => b.name)

  const subject = `${business} · ${day}: ${headline}`.replace(/[\r\n]+/g, ' ')

  const text = [
    `${business} · ${day}`,
    headline,
    '',
    ...active.flatMap((b) => [
      input.branches.length > 1 ? b.name : '',
      ...branchLines(b, money),
      '',
    ]),
    quiet.length && input.branches.length > 1 ? `No sales: ${quiet.join(', ')}` : '',
    `Open Storvv: ${input.appUrl}`,
    '',
    `You get this email because the daily summary is on. Turn it off in Settings: ${input.settingsUrl}`,
  ]
    .filter((line, i, all) => !(line === '' && all[i - 1] === ''))
    .join('\n')
    .trim()

  const branchHtml = active
    .map((b) => {
      const title =
        input.branches.length > 1
          ? `<h2 style="margin:20px 0 6px;font-size:15px;color:#101828;">${escapeHtml(b.name)}</h2>`
          : ''
      const rows = branchLines(b, money)
        .map((line) => `<li style="margin:2px 0;">${escapeHtml(line)}</li>`)
        .join('')
      return `${title}<ul style="margin:0;padding-left:18px;color:#344054;font-size:14px;line-height:1.5;">${rows}</ul>`
    })
    .join('')

  const quietHtml =
    quiet.length && input.branches.length > 1
      ? `<p style="margin:16px 0 0;color:#667085;font-size:13px;">No sales: ${escapeHtml(
          quiet.join(', ')
        )}</p>`
      : ''

  const html = `<!DOCTYPE html>
<html><body style="margin:0;padding:24px;background:#f5f6f8;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;">
<div style="max-width:560px;margin:0 auto;background:#ffffff;border-radius:12px;padding:24px;">
<p style="margin:0;color:#667085;font-size:13px;">${escapeHtml(business)} · ${escapeHtml(day)}</p>
<h1 style="margin:6px 0 4px;font-size:20px;color:#101828;">${escapeHtml(headline)}</h1>
${branchHtml}${quietHtml}
<p style="margin:24px 0 0;"><a href="${escapeHtml(
    input.appUrl
  )}" style="display:inline-block;background:#4f5bd5;color:#ffffff;text-decoration:none;padding:10px 16px;border-radius:8px;font-size:14px;font-weight:600;">Open Storvv</a></p>
<p style="margin:24px 0 0;color:#98a2b3;font-size:12px;">You get this email because the daily summary is on. <a href="${escapeHtml(
    input.settingsUrl
  )}" style="color:#667085;">Turn it off in Settings</a>.</p>
</div></body></html>`

  return { subject, html, text }
}
