/** Optional context when opening the existing Create Receipt modal from another feature. */
export interface ReceiptCreationPrefill {
  customerName?: string
  customerPhone?: string
  customerEmail?: string
  notes?: string
  /** Pre-select an in-stock inventory item when available. */
  inventoryItemId?: string
  /** Find and pre-select an in-stock product by name. */
  itemSearchQuery?: string
  /** What the customer asked about, shown as a reminder while products are picked. */
  interest?: string
  /** Start the sale as unpaid (stock held until paid), e.g. when billing a trade partner. */
  paymentSettlement?: 'balance_due'
}
