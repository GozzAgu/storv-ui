import { defineSalesRoute } from '~/server/utils/sales/http'
import { recordStockLoanSale } from '~/server/utils/sales/stock-loans'

/**
 * Records the sale for a loan marked sold before that recorded one. Same `prices` and
 * `paymentMethod` as mark-sold.
 */
export default defineSalesRoute(
  { id: 'stock-loans:record-sale', limit: 30 },
  async ({ db, actor, input }) => ({ ok: true, ...(await recordStockLoanSale(db, actor, input)) })
)
