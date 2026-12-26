import { defineEventHandler, getQuery, setResponseHeader } from 'h3'
import { getAdminFirestore } from '~/server/utils/firebase-admin'
import { rethrowFirebaseAdminSetupError } from '~/server/utils/firebase-admin-errors'
import { assertRateLimit } from '~/server/utils/rate-limit'
import { requireAuth } from '~/server/utils/store-auth'
import { readDataExportPage } from '~/server/utils/data-export'

/** One page of one kind of record for Settings → Data export. */
export default defineEventHandler(async (event) => {
  const auth = await requireAuth(event)
  // A full export is about 40 calls per branch, plus one for every 300 records.
  await assertRateLimit(event, {
    id: 'workspace:export',
    limit: 900,
    windowMs: 60_000,
    uid: auth.uid,
  })

  let db: ReturnType<typeof getAdminFirestore>
  try {
    db = getAdminFirestore()
  } catch (err) {
    rethrowFirebaseAdminSetupError(err, 'load')
  }

  setResponseHeader(event, 'Cache-Control', 'no-store')
  const { ownerUserId, storeId, dataset, cursor } = getQuery(event)
  return readDataExportPage(db, auth.uid, { ownerUserId, storeId, dataset, cursor })
})
