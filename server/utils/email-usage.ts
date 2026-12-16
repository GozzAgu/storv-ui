import { createError } from 'h3'
import { FieldValue } from 'firebase-admin/firestore'
import { getAdminFirestore } from '~/server/utils/firebase-admin'

/**
 * Receipt emails go out from Storvv's own domain, so each business gets a daily allowance.
 * Without it, any free sign-up could send thousands of emails a day (with a PDF of its choosing
 * on older receipts) to any address under Storvv's sender reputation.
 *
 * Counted per business owner per UTC day in users/{owner}/emailUsage/{YYYY-MM-DD}, which the
 * Firestore rules don't open to clients. Override with RECEIPT_EMAIL_DAILY_LIMIT.
 */
export const DEFAULT_RECEIPT_EMAIL_DAILY_LIMIT = 200

export function receiptEmailDailyLimit(env: NodeJS.ProcessEnv = process.env): number {
  const raw = Number.parseInt(String(env.RECEIPT_EMAIL_DAILY_LIMIT || ''), 10)
  return Number.isFinite(raw) && raw > 0 ? raw : DEFAULT_RECEIPT_EMAIL_DAILY_LIMIT
}

export function emailUsageDayKey(now = new Date()): string {
  return now.toISOString().slice(0, 10)
}

/**
 * Counts one receipt email against the business, refusing it once today's allowance is used
 * (inside a transaction, so two tills can't both take the last one).
 */
export async function consumeReceiptEmailAllowance(
  ownerId: string,
  senderUid: string,
  opts: { limit?: number; now?: Date } = {}
): Promise<{ count: number; limit: number }> {
  const limit = opts.limit ?? receiptEmailDailyLimit()
  const day = emailUsageDayKey(opts.now)
  const db = getAdminFirestore()
  const ref = db.collection('users').doc(ownerId).collection('emailUsage').doc(day)
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref)
    const count = snap.exists ? Number(snap.data()?.count) || 0 : 0
    if (count >= limit) {
      throw createError({
        statusCode: 429,
        message: `This business has sent its ${limit} receipt emails for today. Try again tomorrow, or send by WhatsApp.`,
        data: { code: 'EMAIL_DAILY_LIMIT', limit },
      })
    }
    tx.set(
      ref,
      {
        count: count + 1,
        day,
        bySender: { [senderUid]: FieldValue.increment(1) },
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true }
    )
    return { count: count + 1, limit }
  })
}
