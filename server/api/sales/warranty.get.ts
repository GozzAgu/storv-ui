import { defineSalesRoute } from '~/server/utils/sales/http'
import { findWarranty } from '~/server/utils/sales/warranty'

/** Whether a sold item is still under warranty, by its serial number. */
export default defineSalesRoute(
  { id: 'sales:warranty', limit: 60, method: 'GET', write: false },
  async ({ actor, input }) => ({ match: await findWarranty(actor, input.serial) })
)
