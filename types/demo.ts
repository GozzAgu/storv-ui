import type { TransferStatus } from '~/types/transfers'
export interface DemoFolder {
  id: string
  name: string
  storeId: string
  parentId?: string | null
  usesSubcategories?: boolean
  type?: string
}

export interface DemoItem {
  id: string
  folderId: string
  storeId: string
  name: string
  price: number
  quantity: number
  sold: number
  sku?: string
  /** Unit cost for profit analytics in demo. */
  unitCost?: number
  /** Taken in as a trade-in on a sale. */
  swapIn?: boolean
  /** Expiry date (ISO yyyy-mm-dd) for perishable demo stock; drives the expiry panel. */
  expiry?: string
}

export interface DemoCustomer {
  id: string
  storeId: string
  name: string
  phone?: string
  email?: string
  totalOrders: number
  totalSpent: number
}

export interface DemoReceiptLine {
  itemId: string
  itemName: string
  quantity: number
  price: number
  serialNo?: string
  /** See utils/warranty.ts. */
  warranty?: string
}

export interface DemoReceipt {
  id: string
  storeId: string
  receiptNumber: string
  customerName: string
  customerPhone?: string
  date: string
  items: DemoReceiptLine[]
  total: number
  paymentMethod: string
  status: 'completed' | 'refunded' | 'balance_due' | 'pending'
  folderId: string
  amountPaid?: number
  balanceDue?: number
  /** Payments toward a balance-due sale, oldest first. paidAt is an ISO date. */
  payments?: Array<{ amount: number; method: string; paidAt: string }>
  refundReason?: string
  /** Refunded with items still held for inspection. */
  inspectionPending?: boolean
  customerEmail?: string
  customerAddress?: string
  notes?: string
  edited?: boolean
  editCount?: number
  /** ISO date. */
  lastEditedAt?: string
  lastEditedByName?: string
  lastEditReason?: string
  /** Partial refunds: lines that came back while the rest of the sale stayed. */
  refundedItems?: Array<DemoReceiptLine & { refundedAt: string; refundReason?: string }>
  refunds?: Array<{
    at: string
    byName: string
    amount: number
    linesValue: number
    method: string
    reason?: string
    items: Array<{ name: string; quantity: number }>
  }>
  refundedAmount?: number
}

export interface DemoStoreRecord {
  id: string
  name: string
  address: string
  folders: DemoFolder[]
  items: DemoItem[]
  customers: DemoCustomer[]
  receipts: DemoReceipt[]
}

export interface DemoTransferItem {
  itemId: string
  quantity: number
  itemName: string
  serialNumber?: string | null
}

export interface DemoTransfer {
  id: string
  sourceStoreId: string
  destinationStoreId: string
  folderId: string
  destinationFolderId: string
  items: DemoTransferItem[]
  itemsCount: number
  hasSerialNumbers: boolean
  notes: string
  status: TransferStatus
  createdBy: string
  createdAt: string
  carrier?: string
  trackingNumber?: string
  dispatchedAt?: string
  dispatchedBy?: string
  dispatchedByName?: string
  receivedAt?: string
  receivedBy?: string
  receivedByName?: string
  rejectedAt?: string
  rejectedBy?: string
  rejectedByName?: string
  cancelledAt?: string
  cancelledBy?: string
  cancelledByName?: string
  rejectionReason?: string
}

export interface DemoState {
  version: 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9
  /** Quick look (one shop) or the full tour; older saved states are the full demo. */
  variant?: 'quick' | 'full'
  currentStoreId: string
  currencyCode: string
  currencySymbol: string
  stores: DemoStoreRecord[]
  transfers: DemoTransfer[]
}

export type DemoView = 'overview' | 'inventory' | 'sell' | 'receipts' | 'customers'
