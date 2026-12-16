import { createError, defineEventHandler, getQuery } from 'h3'
import { getAdminFirestore } from '~/server/utils/firebase-admin'
import { requireAuth, requireStoreReadAccess } from '~/server/utils/store-auth'
import { toPayoutView, type StoredPayout } from '~/server/utils/payments/payout'
import { payoutDocId } from '~/server/utils/payment-links'
import { resolvePaymentsAccess } from '~/server/utils/payments/access'
import { toHttpError } from '~/server/utils/payments/http'

/** Authenticated: payout/bank connection status for the dashboard. Never exposes the full account number. */
export default defineEventHandler(async (event) => {
  const auth = await requireAuth(event)
  const query = getQuery(event)
  const ownerUserId = String(query.ownerUserId || '').trim()
  const storeId = String(query.storeId || '').trim()

  if (!ownerUserId || !storeId) {
    throw createError({ statusCode: 400, message: 'ownerUserId and storeId are required' })
  }

  await requireStoreReadAccess(auth.uid, ownerUserId, storeId)
  const db = getAdminFirestore()
  const access = await resolvePaymentsAccess(db, auth.uid, ownerUserId, storeId).catch((err) => {
    throw toHttpError(err)
  })

  const snap = await db.collection('merchantPayouts').doc(payoutDocId(ownerUserId, storeId)).get()
  const payout = toPayoutView(snap.data() as Partial<StoredPayout> | undefined)

  return {
    success: true,
    // Every member's dashboard needs to know whether payments are switched on; only people
    // allowed to see payments get the bank, account name and last digits.
    payout: access.canView
      ? payout
      : { ...payout, bankName: '', accountName: '', accountNumberLast4: '', percentageCharge: 0 },
    canChange: auth.uid === ownerUserId,
  }
})
