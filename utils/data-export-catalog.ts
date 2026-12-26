import type { StaffPermissions } from '~/types/staff-permissions'

/**
 * Everything the full data export contains. The server reads only what is listed here, so a new
 * kind of record is added to the export by adding it to this list.
 */
export type DataExportBook =
  | 'Stock'
  | 'Sales and payments'
  | 'Customers'
  | 'Expenses'
  | 'Team'
  | 'History'
  | 'Partner trading'
  | 'Business'

export interface DataExportLines {
  /** Array field that gets its own sheet, one row per entry. */
  field: string
  sheet: string
  /** Fields of the parent record repeated on every row. */
  parent: string[]
}

export interface DataExportDataset {
  key: string
  book: DataExportBook
  /** Excel sheet name: 31 characters at most. */
  sheet: string
  /** `store`: one set per branch. `owner`: one set for the whole business. */
  scope: 'store' | 'owner'
  /** Columns that come first, as field paths. Every other field follows them. */
  first: string[]
  lines?: DataExportLines[]
  /** Fields that only repeat what other columns say. */
  hide?: string[]
  /** What a branch admin needs to include this, same as firestore.rules. Owner only when absent. */
  staff?: (access: { permissions: StaffPermissions; paymentsView: boolean }) => boolean
  /** Staff also need the owner to be on Medium or above. The owner can always export it. */
  staffNeedsMedium?: boolean
}

const anyMember = () => true
const seesProducts: DataExportDataset['staff'] = ({ permissions }) => permissions.products.view
const seesPayments: DataExportDataset['staff'] = ({ paymentsView }) => paymentsView
const seesFinancials: DataExportDataset['staff'] = ({ permissions }) => permissions.financials.view

const STOCK_ITEM = ['item.name', 'item.folderName', 'item.quantity', 'quantity']

export const DATA_EXPORT_DATASETS: readonly DataExportDataset[] = [
  // Stock
  {
    key: 'inventoryFolders',
    book: 'Stock',
    sheet: 'Categories',
    scope: 'store',
    first: ['name', 'parentId', 'description', 'hasSerialNumbers'],
    // Always the owner's account, whoever added it.
    hide: ['color', 'createdBy'],
    staff: anyMember,
  },
  {
    key: 'inventoryItems',
    book: 'Stock',
    sheet: 'All products',
    scope: 'store',
    first: ['name', 'folderId', 'serialNo', 'quantity', 'price', 'costPrice', 'dateIn', 'dateOut'],
    // Always the owner's account, whoever added it.
    hide: ['createdBy'],
    staff: anyMember,
  },
  {
    key: 'customerBuybacks',
    book: 'Stock',
    sheet: 'Trade-ins',
    scope: 'store',
    first: ['createdAt', 'customerName', 'customerPhone', 'itemSummary', 'purchasePrice', 'status'],
    staff: ({ permissions }) => permissions.buybacks.view,
  },
  {
    key: 'sellerLoanOuts',
    book: 'Stock',
    sheet: 'Stock lent out',
    scope: 'store',
    first: ['createdAt', 'partyName', 'partyPhone', 'status', 'returnedAt', 'soldAt'],
    lines: [
      {
        field: 'lines',
        sheet: 'Stock lent out - items',
        parent: ['createdAt', 'partyName', 'status'],
      },
    ],
    staff: ({ permissions }) => permissions.sellerLoans.view,
    staffNeedsMedium: true,
  },
  {
    key: 'inspectionHolds',
    book: 'Stock',
    sheet: 'Waiting for inspection',
    scope: 'store',
    first: ['heldAt', ...STOCK_ITEM, 'status', 'complaint', 'sale.receiptNumber'],
    hide: ['item.serial'],
    staff: seesProducts,
  },
  {
    key: 'supplierReturns',
    book: 'Stock',
    sheet: 'Supplier returns',
    scope: 'store',
    first: ['createdAt', ...STOCK_ITEM, 'supplierName', 'status', 'outcome', 'defect'],
    lines: [
      {
        field: 'history',
        sheet: 'Supplier returns - steps',
        parent: ['item.name', 'supplierName'],
      },
    ],
    hide: ['item.serial', 'origin.addedByName', 'origin.originalAddedAt'],
    staff: seesProducts,
  },
  {
    key: 'stockWriteOffs',
    book: 'Stock',
    sheet: 'Write-offs',
    scope: 'store',
    first: ['createdAt', ...STOCK_ITEM, 'reason', 'costValue', 'note'],
    hide: ['item.serial'],
    staff: seesProducts,
  },
  {
    key: 'stockRemovals',
    book: 'Stock',
    sheet: 'Deleted stock',
    scope: 'store',
    first: ['createdAt', ...STOCK_ITEM, 'kind', 'reason', 'costValue', 'note'],
    hide: ['item.serial'],
    staff: seesProducts,
  },
  // Sales and payments
  {
    key: 'receipts',
    book: 'Sales and payments',
    sheet: 'Sales',
    scope: 'store',
    first: [
      'receiptNumber',
      'date',
      'customerName',
      'customerPhone',
      'customerEmail',
      'status',
      'paymentMethod',
      'total',
      'amountPaid',
      'balanceDue',
      'refundedAmount',
      'actualCreator',
    ],
    lines: [
      {
        field: 'items',
        sheet: 'Items sold',
        parent: ['receiptNumber', 'date', 'customerName', 'status'],
      },
      { field: 'refunds', sheet: 'Refunds', parent: ['receiptNumber', 'customerName'] },
      {
        field: 'refundedItems',
        sheet: 'Refunded items',
        parent: ['receiptNumber', 'date', 'customerName'],
      },
      {
        field: 'withdrawnItems',
        sheet: 'Withdrawn items',
        parent: ['receiptNumber', 'date', 'customerName'],
      },
    ],
    // `createdBy` is always the owner's account; `actualCreator` is who made the sale.
    hide: ['createdBy', 'itemIds', 'folderIds'],
    staff: anyMember,
  },
  {
    key: 'saleEdits',
    book: 'Sales and payments',
    sheet: 'Changes to sales',
    scope: 'store',
    first: ['receiptNumber', 'editedAt', 'editedByName', 'reason', 'changes'],
    staff: anyMember,
  },
  {
    key: 'payments',
    book: 'Sales and payments',
    sheet: 'Payments',
    scope: 'store',
    first: ['createdAt', 'methodLabel', 'amountKobo', 'status', 'refundedKobo', 'recordedByName'],
    lines: [
      {
        field: 'statusHistory',
        sheet: 'Payments - steps',
        parent: ['reference', 'methodLabel', 'amountKobo'],
      },
    ],
    hide: ['version'],
    staff: seesPayments,
  },
  {
    key: 'tillCounts',
    book: 'Sales and payments',
    sheet: 'Cash-up',
    scope: 'store',
    first: ['businessDate', 'expectedKobo', 'countedKobo', 'differenceKobo', 'countedByName'],
    staff: seesPayments,
  },
  {
    key: 'paymentLinks',
    book: 'Sales and payments',
    sheet: 'Payment links',
    scope: 'store',
    first: ['createdAt', 'receiptNumber', 'customerName', 'amountKobo', 'status', 'paidAt'],
    staff: anyMember,
  },
  // Customers
  {
    key: 'customers',
    book: 'Customers',
    sheet: 'Customers',
    scope: 'store',
    first: ['name', 'phone', 'email', 'address', 'totalOrders', 'totalSpent', 'lastOrderDate'],
    hide: ['receipts'],
    staff: anyMember,
  },
  {
    key: 'customerAccounts',
    book: 'Customers',
    sheet: 'Customer balances',
    scope: 'store',
    first: ['customerName', 'phone', 'email', 'accountBalance', 'updatedAt'],
    lines: [
      {
        field: 'balanceLedger',
        sheet: 'Customer balances - entries',
        parent: ['customerName', 'phone'],
      },
    ],
    hide: ['contactKey'],
    staff: anyMember,
    staffNeedsMedium: true,
  },
  {
    key: 'salesLeads',
    book: 'Customers',
    sheet: 'Enquiries',
    scope: 'store',
    first: [
      'createdAt',
      'customerName',
      'customerPhone',
      'productName',
      'estimatedValue',
      'status',
    ],
    staff: ({ permissions }) => permissions.leads.view,
    staffNeedsMedium: true,
  },
  {
    key: 'leadEvents',
    book: 'Customers',
    sheet: 'Enquiry history',
    scope: 'store',
    first: ['createdAt', 'type', 'description'],
    staff: ({ permissions }) => permissions.leads.view,
    staffNeedsMedium: true,
  },
  {
    key: 'storefrontInquiries',
    book: 'Customers',
    sheet: 'Online store requests',
    scope: 'store',
    first: ['createdAt', 'customerName', 'customerPhone', 'listingTitle', 'type', 'status'],
  },
  // Expenses
  {
    key: 'expenses',
    book: 'Expenses',
    sheet: 'Expenses',
    scope: 'store',
    first: ['spentOn', 'category', 'amount', 'note', 'createdByName'],
    staff: seesFinancials,
  },
  {
    key: 'recurringExpenses',
    book: 'Expenses',
    sheet: 'Repeating expenses',
    scope: 'store',
    first: ['category', 'amount', 'dayOfMonth', 'startMonth', 'endMonth', 'note'],
    staff: seesFinancials,
  },
  // Team
  {
    key: 'staff',
    book: 'Team',
    sheet: 'Staff',
    scope: 'store',
    first: ['firstName', 'lastName', 'email', 'phone', 'position', 'departmentId', 'status'],
    // Always the owner's account, whoever added it.
    hide: ['departmentName', 'role', 'createdBy'],
    staff: anyMember,
  },
  {
    key: 'departments',
    book: 'Team',
    sheet: 'Departments',
    scope: 'store',
    first: ['name', 'description', 'manager', 'staffCount'],
    // Always the owner's account, whoever added it.
    hide: ['createdBy'],
    staff: anyMember,
  },
  {
    key: 'shopRules',
    book: 'Team',
    sheet: 'Shop rules',
    scope: 'store',
    first: ['text', 'active', 'createdByName', 'createdAt'],
    hide: ['version'],
    staff: anyMember,
  },
  {
    key: 'shopRuleConfirmations',
    book: 'Team',
    sheet: 'Shop rules - confirmed',
    scope: 'store',
    first: ['text', 'staffName', 'confirmedAt'],
    hide: ['version'],
    staff: anyMember,
  },
  // History
  {
    key: 'activityLogs',
    book: 'History',
    sheet: 'Activity log',
    scope: 'store',
    first: ['createdAt', 'userDisplayName', 'action', 'entityType', 'entityName'],
    staff: anyMember,
    staffNeedsMedium: true,
  },
  {
    key: 'inventoryAuditLogs',
    book: 'History',
    sheet: 'Stock check log',
    scope: 'store',
    first: ['createdAt', 'userDisplayName'],
    staff: anyMember,
  },
  // Partner trading, one set per branch
  {
    key: 'tradePartners',
    book: 'Partner trading',
    sheet: 'Trade partners',
    scope: 'store',
    first: ['partner', 'status', 'createdAt'],
  },
  {
    key: 'tradeRequests',
    book: 'Partner trading',
    sheet: 'Partner requests',
    scope: 'store',
    first: ['createdAt', 'direction', 'partner', 'item', 'quantity', 'note', 'status'],
    lines: [{ field: 'replies', sheet: 'Partner replies', parent: ['createdAt', 'item'] }],
  },
  {
    key: 'tradeSales',
    book: 'Partner trading',
    sheet: 'Partner sales',
    scope: 'store',
    first: ['createdAt', 'direction', 'partner', 'receiptNumber', 'amountKobo', 'status'],
    lines: [
      {
        field: 'lines',
        sheet: 'Partner sales - items',
        parent: ['receiptNumber', 'direction', 'partner'],
      },
    ],
  },
  {
    key: 'tradeLoans',
    book: 'Partner trading',
    sheet: 'Partner loans',
    scope: 'store',
    first: ['createdAt', 'direction', 'partner', 'status', 'dueAt'],
    lines: [
      {
        field: 'lines',
        sheet: 'Partner loans - items',
        parent: ['createdAt', 'direction', 'partner'],
      },
    ],
  },
  // Whole business
  {
    key: 'stores',
    book: 'Business',
    sheet: 'Branches',
    scope: 'owner',
    first: ['name', 'address', 'phone', 'email', 'createdAt'],
  },
  {
    key: 'storeTransfers',
    book: 'Business',
    sheet: 'Branch transfers',
    scope: 'owner',
    first: ['createdAt', 'sourceStoreId', 'destinationStoreId', 'itemsCount', 'status', 'notes'],
    lines: [
      {
        field: 'items',
        sheet: 'Branch transfers - items',
        parent: ['createdAt', 'sourceStoreId', 'destinationStoreId', 'status'],
      },
    ],
  },
  {
    key: 'storeSyncs',
    book: 'Business',
    sheet: 'Older transfers',
    scope: 'owner',
    first: ['createdAt', 'sourceStoreId', 'destinationStoreId', 'status'],
  },
  {
    key: 'loyaltyMembers',
    book: 'Business',
    sheet: 'Customer rewards',
    scope: 'owner',
    first: ['name', 'phone', 'email', 'points'],
  },
  {
    key: 'loyaltyLedger',
    book: 'Business',
    sheet: 'Customer rewards - points',
    scope: 'owner',
    first: ['createdAt', 'customerKey', 'type', 'points', 'amount', 'storeId'],
  },
]

export function findDataExportDataset(key: unknown): DataExportDataset | null {
  return DATA_EXPORT_DATASETS.find((dataset) => dataset.key === key) ?? null
}

/** One page of records from GET /api/workspace/export. Dates arrive as ISO text. */
export interface DataExportPage {
  records: Array<Record<string, unknown>>
  /** Send back as `cursor` for the next page; null on the last one. */
  next: string | null
}

/** What the Data export screen lists. */
export const DATA_EXPORT_SUMMARY = [
  {
    key: 'stock',
    label: 'Stock',
    description: 'Categories, products, trade-ins, stock lent out, returns and write-offs.',
  },
  {
    key: 'sales',
    label: 'Sales and payments',
    description: 'Sales, items sold, refunds, corrections, payments and cash-up.',
  },
  {
    key: 'customers',
    label: 'Customers',
    description: 'Contacts, balances, enquiries and rewards.',
  },
  { key: 'expenses', label: 'Expenses', description: 'Running costs and repeating expenses.' },
  {
    key: 'team',
    label: 'Team',
    description: 'Staff, departments, shop rules and who confirmed them.',
  },
  {
    key: 'history',
    label: 'History',
    description: 'Activity log, branch transfers and partner trading.',
  },
] as const
