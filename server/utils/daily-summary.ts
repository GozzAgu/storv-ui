/**
 * The owner's end-of-day summary (email for now; WhatsApp can be added as another channel).
 * Owners turn it on in Settings, which sets `users/{uid}.dailySummary.enabled`; only the server
 * writes that field. The evening cron (server/api/cron/daily-summary.get.ts) sends it once a day.
 */
import { FieldValue, Timestamp, type Firestore } from 'firebase-admin/firestore'
import type { Receipt } from '~/stores/receipts'
import { summarizeDaySales } from '~/utils/day-sales-summary'
import { SALES_TIME_ZONE, salesDayKey, salesDayStart } from '~/utils/sales-rollups'
import { buildDailySummaryEmail, type DailySummaryBranch } from '~/utils/daily-summary-email'
import { getResendConfig } from '~/server/utils/delivery-config'
import { resolveBusinessNameFromUserData } from '~/utils/receipt-business-name'
import type { UserData } from '~/composables/useUser'

export interface DailySummarySettings {
  enabled?: boolean
  updatedAt?: Timestamp
  /** Day (`YYYY-MM-DD`, Lagos) of the last scheduled send, so a retried cron doesn't resend. */
  lastSentDay?: string
  lastError?: string | null
}

/** Stop starting new owners after this, so the cron request finishes in time. */
const RUN_BUDGET_MS = 50_000
const CONCURRENCY = 5

function money(currency: string) {
  let formatter: Intl.NumberFormat
  try {
    formatter = new Intl.NumberFormat('en-NG', { style: 'currency', currency })
  } catch {
    formatter = new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN' })
  }
  return (amount: number) => formatter.format(amount || 0).replace(/\.00$/, '')
}

function appOrigin(): string {
  const config = useRuntimeConfig()
  return String(config.public.appOrigin || 'https://app.storvv.com').replace(/\/$/, '')
}

/** Every branch's summary for the day; yesterday is read too, for the comparison. */
export async function loadBranchDaySummaries(
  db: Firestore,
  ownerUid: string,
  dayKey: string,
  now: Date
): Promise<DailySummaryBranch[]> {
  const dayStart = salesDayStart(dayKey, SALES_TIME_ZONE)
  const from = new Date(dayStart.getTime() - 36 * 3_600_000)
  const to = new Date(dayStart.getTime() + 36 * 3_600_000)
  const storesSnap = await db.collection('users').doc(ownerUid).collection('stores').get()

  const branches = await Promise.all(
    storesSnap.docs.map(async (store) => {
      const snap = await store.ref
        .collection('receipts')
        .where('date', '>=', Timestamp.fromDate(from))
        .where('date', '<', Timestamp.fromDate(to))
        .get()
      const receipts = snap.docs.map((d) => ({ id: d.id, ...d.data() } as unknown as Receipt))
      return {
        name: String(store.data().name || 'Branch').trim() || 'Branch',
        summary: summarizeDaySales(receipts, {
          day: new Date(dayStart.getTime() + 12 * 3_600_000),
          now,
          viewerUid: ownerUid,
          mode: 'everyone',
          canViewStoreTotals: true,
          timeZone: SALES_TIME_ZONE,
        }),
      }
    })
  )
  return branches.sort((a, b) => b.summary.sold - a.summary.sold || a.name.localeCompare(b.name))
}

async function sendEmail(to: string, email: { subject: string; html: string; text: string }) {
  const { apiKey, from } = getResendConfig()
  if (!apiKey) {
    throw new Error('Email sending is not configured (RESEND_API_KEY).')
  }
  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from,
      to: [to],
      subject: email.subject,
      html: email.html,
      text: email.text,
    }),
  })
  if (!res.ok) {
    const detail = await res.text().catch(() => '')
    throw new Error(`Resend refused the email (${res.status}) ${detail.slice(0, 200)}`.trim())
  }
}

/** Builds and emails one owner's summary for `dayKey`. Returns the address it went to. */
export async function sendDailySummary(
  db: Firestore,
  ownerUid: string,
  options: { dayKey: string; now: Date }
): Promise<{ to: string; sales: number }> {
  const userSnap = await db.collection('users').doc(ownerUid).get()
  const user = userSnap.data() ?? {}
  const to = String(user.email || '')
    .trim()
    .toLowerCase()
  if (!to) throw new Error('This account has no email address.')

  const branches = await loadBranchDaySummaries(db, ownerUid, options.dayKey, options.now)
  const origin = appOrigin()
  const email = buildDailySummaryEmail({
    businessName: resolveBusinessNameFromUserData(user as UserData),
    dayKey: options.dayKey,
    branches,
    formatMoney: money(String(user.preferences?.currency || 'NGN')),
    appUrl: `${origin}/dashboard/receipts`,
    settingsUrl: `${origin}/dashboard/settings?tab=daily-summary`,
  })
  await sendEmail(to, email)
  return { to, sales: branches.reduce((n, b) => n + b.summary.count, 0) }
}

export interface DailySummaryRunResult {
  dayKey: string
  candidates: number
  sent: number
  skipped: number
  failed: number
  deferred: number
}

/** The evening cron: every owner who turned the summary on, once per day. */
export async function runDailySummaries(
  db: Firestore,
  now = new Date()
): Promise<DailySummaryRunResult> {
  const startedAt = Date.now()
  const dayKey = salesDayKey(now, SALES_TIME_ZONE)!
  const snap = await db.collection('users').where('dailySummary.enabled', '==', true).get()
  const result: DailySummaryRunResult = {
    dayKey,
    candidates: snap.size,
    sent: 0,
    skipped: 0,
    failed: 0,
    deferred: 0,
  }

  const queue = [...snap.docs]
  const worker = async () => {
    while (queue.length) {
      const doc = queue.shift()!
      if (Date.now() - startedAt > RUN_BUDGET_MS) {
        result.deferred += 1
        continue
      }
      const data = doc.data()
      const settings = (data.dailySummary ?? {}) as DailySummarySettings
      if (data.role === 'staff' || settings.lastSentDay === dayKey) {
        result.skipped += 1
        continue
      }
      try {
        await sendDailySummary(db, doc.id, { dayKey, now })
        await doc.ref.update({
          'dailySummary.lastSentDay': dayKey,
          'dailySummary.lastError': null,
        })
        result.sent += 1
      } catch (error) {
        result.failed += 1
        const message = error instanceof Error ? error.message : String(error)
        console.error(JSON.stringify({ tag: 'daily-summary', owner: doc.id, error: message }))
        await doc.ref
          .update({ 'dailySummary.lastError': message.slice(0, 300) })
          .catch(() => undefined)
      }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker))
  return result
}

export function dailySummaryToggleUpdate(enabled: boolean) {
  return {
    'dailySummary.enabled': enabled,
    'dailySummary.updatedAt': FieldValue.serverTimestamp(),
  }
}
