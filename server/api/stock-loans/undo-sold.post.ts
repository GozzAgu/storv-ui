import { defineSalesRoute } from '~/server/utils/sales/http'
import { undoStockLoanSold } from '~/server/utils/sales/stock-loans'

/** Undoes "mark sold" on a stock loan pressed by mistake: the units are back out on loan. */
export default defineSalesRoute(
  { id: 'stock-loans:undo-sold', limit: 30 },
  async ({ db, actor, input }) => undoStockLoanSold(db, actor, input)
)
