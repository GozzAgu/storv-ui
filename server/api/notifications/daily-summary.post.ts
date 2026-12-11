import { createError, defineEventHandler, readBody } from 'h3'
import { requireAuth } from '~/server/utils/store-auth'
import { getAdminFirestore } from '~/server/utils/firebase-admin'
import { assertRateLimit } from '~/server/utils/rate-limit'
import { isResendConfigured } from '~/server/utils/delivery-config'
import { dailySummaryToggleUpdate, sendDailySummary } from '~/server/utils/daily-summary'
import { SALES_TIME_ZONE, salesDayKey } from '~/utils/sales-rollups'

interface Body {
  /** Turn the evening email on or off. */
  enabled?: boolean
  /** Send today's summary now, to check it arrives. */
  test?: boolean
}

/** Owner-only: the daily summary toggle in Settings, and its "Send a test" button. */
export default defineEventHandler(async (event) => {
  const auth = await requireAuth(event)
  await assertRateLimit(event, {
    id: 'notifications:daily-summary',
    limit: 10,
    windowMs: 60_000,
    uid: auth.uid,
  })
  const body = (await readBody<Body>(event)) ?? {}
  const db = getAdminFirestore()
  const userRef = db.collection('users').doc(auth.uid)
  const user = (await userRef.get()).data()
  if (!user || user.role === 'staff') {
    throw createError({
      statusCode: 403,
      message: 'Only the business owner can set up the daily summary.',
    })
  }

  if (typeof body.enabled === 'boolean') {
    await userRef.update(dailySummaryToggleUpdate(body.enabled))
  }

  if (body.test === true) {
    if (!isResendConfigured()) {
      throw createError({
        statusCode: 503,
        message: 'Email sending is not configured. Add RESEND_API_KEY to the server environment.',
      })
    }
    const now = new Date()
    const sent = await sendDailySummary(db, auth.uid, {
      dayKey: salesDayKey(now, SALES_TIME_ZONE)!,
      now,
    })
    return { success: true, enabled: body.enabled, testSentTo: sent.to }
  }

  return { success: true, enabled: body.enabled }
})
