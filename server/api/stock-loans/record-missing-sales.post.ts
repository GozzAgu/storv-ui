import { defineSalesRoute } from '~/server/utils/sales/http'
import { recordMissingStockLoanSales } from '~/server/utils/sales/stock-loans'

/** Records a sale for each loan marked sold before "mark sold" recorded one. */
export default defineSalesRoute(
  { id: 'stock-loans:record-missing-sales', limit: 10 },
  async ({ db, actor }) => ({ ok: true, ...(await recordMissingStockLoanSales(db, actor)) })
)
