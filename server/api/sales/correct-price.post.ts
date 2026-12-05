import { defineSalesRoute } from '~/server/utils/sales/http'
import { correctSalePrice } from '~/server/utils/sales/correct-price'

/** Corrects a mistyped price on a recorded sale; the server works out the new totals. */
export default defineSalesRoute(
  { id: 'sales:correct-price', limit: 30 },
  async ({ db, actor, input }) => {
    const result = await correctSalePrice(db, actor, {
      receiptId: input.receiptId,
      lines: input.lines,
      reason: input.reason,
      approval: input.approval,
    })
    return { status: 'corrected' as const, ...result }
  }
)
