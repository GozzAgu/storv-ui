import { defineEventHandler } from 'h3'
import { getAdminFirestore } from '~/server/utils/firebase-admin'
import { requireCronAuth } from '~/server/utils/cron-auth'
import { runDailySummaries } from '~/server/utils/daily-summary'

/** Daily (Vercel Cron, 19:00 UTC = 8pm Lagos): owners' end-of-day summary emails. */
export default defineEventHandler(async (event) => {
  requireCronAuth(event)
  const result = await runDailySummaries(getAdminFirestore())
  console.info(JSON.stringify({ tag: 'daily-summary', ...result }))
  if (result.failed > 0 || result.deferred > 0) {
    console.error(JSON.stringify({ tag: 'daily-summary-alert', ...result }))
  }
  return result
})
