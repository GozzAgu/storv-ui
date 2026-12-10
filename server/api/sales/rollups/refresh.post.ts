import { createError, defineEventHandler, readBody } from 'h3'
import { getAdminFirestore } from '~/server/utils/firebase-admin'
import { requireAuth, requireStoreReadAccess } from '~/server/utils/store-auth'
import { refreshSalesRollups } from '~/server/utils/sales/rollups'

/**
 * Brings a store's sales summaries up to date before the app reads them. Anyone who can see the
 * store's sales may call it; it only ever recomputes from the stored receipts.
 */
export default defineEventHandler(async (event) => {
  const auth = await requireAuth(event)
  const body = await readBody<{ ownerUserId?: string; storeId?: string }>(event)
  const ownerUserId = body?.ownerUserId?.trim()
  const storeId = body?.storeId?.trim()
  if (!ownerUserId || !storeId) {
    throw createError({ statusCode: 400, message: 'ownerUserId and storeId are required' })
  }
  await requireStoreReadAccess(auth.uid, ownerUserId, storeId)
  return refreshSalesRollups(getAdminFirestore(), ownerUserId, storeId)
})
