import { defineSalesRoute } from '~/server/utils/sales/http'
import { closeStockLoan } from '~/server/utils/sales/stock-loans'

/**
 * The borrower sold the units: they leave stock and a sale is recorded for them. Optional
 * `prices` ({ [inventoryItemId]: price }) and `paymentMethod`; each unit defaults to its shelf
 * price. Returns the new sale's id and number.
 */
export default defineSalesRoute(
  { id: 'stock-loans:mark-sold', limit: 30 },
  async ({ db, actor, input }) => {
    const result = await closeStockLoan(db, actor, input, 'sold')
    return { ok: true, receiptId: result.receiptId, receiptNumber: result.receiptNumber }
  }
)
