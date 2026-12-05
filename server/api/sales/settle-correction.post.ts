import { defineSalesRoute } from '~/server/utils/sales/http'
import { settleCorrection } from '~/server/utils/sales/correct-price'

/** Records that the difference left by a price correction was collected or given back. */
export default defineSalesRoute(
  { id: 'sales:settle-correction', limit: 30 },
  async ({ db, actor, input }) => {
    const result = await settleCorrection(db, actor, {
      receiptId: input.receiptId,
      method: input.method,
    })
    return { status: 'settled' as const, ...result }
  }
)
