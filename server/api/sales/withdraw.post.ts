import { defineSalesRoute } from '~/server/utils/sales/http'
import { withdrawSale } from '~/server/utils/sales/withdraw'

/** Withdraws a sale (or some of its items) marked sold by mistake; the items go back into stock. */
export default defineSalesRoute({ id: 'sales:withdraw', limit: 30 }, async ({ db, actor, input }) =>
  withdrawSale(db, actor, {
    receiptId: input.receiptId,
    reason: input.reason,
    lineIndexes: input.lineIndexes,
    moneyTaken: input.moneyTaken,
  })
)
