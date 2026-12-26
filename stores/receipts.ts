import { defineStore } from 'pinia'
import type { ReceiptRefundEntry } from '~/utils/receipt-refunds'
import { assertPlanWritable } from '~/utils/plan-view-only'
import { playSaleChime } from '~/utils/chime'
import { stripUndefinedDeep } from '~/utils/firestore-clean'
import { assertReceiptConsistent } from '~/utils/receipt-consistency'
import { CLOUD_UNAVAILABLE_MESSAGE } from '~/utils/cloud-user-messages'
import {
  collection,
  doc,
  setDoc,
  getDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  serverTimestamp,
  Timestamp,
  type QueryDocumentSnapshot,
  type Unsubscribe,
} from 'firebase/firestore'
import { useFirestore } from '~/composables/useFirestore'
import { useAuthStore } from './auth'
import { useUserStore } from './user'
import {
  getReceiptsCollection,
  getReceiptDocument,
  getQueryUserId,
} from '~/composables/useFirestorePaths'
import { useStaffStore } from './staff'
import { usePermissions } from '~/composables/usePermissions'
import { useCustomersStore } from './customers'
import { useNotificationsStore } from './notifications'
import { usePreferences } from '~/composables/usePreferences'
import { normalizeEntityName } from '~/utils/capitalize-text'
import type { PaymentSummary } from '~/types/payments-v2'
import { useLoyalty } from '~/composables/useLoyalty'
import { receiptSaleTotal, roundMoney } from '~/utils/receipt-balance'
import { resolveApiPath } from '~/utils/api-url'
import type { WarrantyTerm } from '~/utils/warranty'
import { summarizeDaySales } from '~/utils/day-sales-summary'
import { getPermissionAction, resolveStaffPermissions } from '~/utils/staff-permissions'
import type { ReceiptEditChange } from '~/utils/receipt-edit'

/** Firestore receipt doc to the store's Receipt shape. `fallbackUserId` fills legacy docs. */
function mapReceiptDoc(doc: QueryDocumentSnapshot, fallbackUserId: string): Receipt {
  return mapReceiptData(doc.id, doc.data(), fallbackUserId)
}

/** Receipt fields (from Firestore, or a server response with ISO dates) to a Receipt. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function mapReceiptData(
  id: string,
  data: Record<string, any>,
  fallbackUserId: string
): Receipt {
  return {
    id,
    receiptNumber: data.receiptNumber || '',
    customerName: data.customerName || '',
    customerEmail: data.customerEmail || '',
    customerPhone: data.customerPhone || '',
    customerAddress: data.customerAddress || '',
    date: data.date?.toDate ? data.date.toDate() : new Date(data.date) || new Date(),
    items: data.items || [],
    itemsCount: data.itemsCount || 0,
    total: data.total || 0,
    paymentMethod: data.paymentMethod || '',
    status: data.status || 'completed',
    ...(typeof data.vatAmount === 'number' && data.vatAmount > 0
      ? {
          vatRate: Number(data.vatRate) || 0,
          vatMode: data.vatMode === 'exclusive' ? 'exclusive' : 'inclusive',
          vatNet: Number(data.vatNet) || 0,
          vatAmount: Number(data.vatAmount) || 0,
          ...(typeof data.tin === 'string' && data.tin ? { tin: data.tin } : {}),
        }
      : {}),
    ...(data.inspectionPending === true && { inspectionPending: true }),
    notes: data.notes || '',
    folderId: data.folderId || '',
    folderIds: Array.isArray(data.folderIds)
      ? (data.folderIds as string[])
      : data.folderId
      ? [data.folderId]
      : [],
    itemIds: data.itemIds || [],
    storeId: data.storeId || '',
    storeBranchName: data.storeBranchName || '',
    storeLogoUrl: data.storeLogoUrl || undefined,
    createdByUserName: data.createdByUserName || '',
    createdBy: data.createdBy || fallbackUserId,
    actualCreator: data.actualCreator || data.createdBy,
    createdAt: data.createdAt?.toDate
      ? data.createdAt.toDate()
      : new Date(data.createdAt) || new Date(),
    updatedAt: data.updatedAt?.toDate
      ? data.updatedAt.toDate()
      : new Date(data.updatedAt) || undefined,
    completedAt: data.completedAt?.toDate
      ? data.completedAt.toDate()
      : data.completedAt
      ? new Date(data.completedAt)
      : undefined,
    splitPayments: data.splitPayments || undefined,
    isSwapIn: data.isSwapIn || false,
    swapInFolderId: data.swapInFolderId || undefined,
    swapInItemId: data.swapInItemId || undefined,
    swapInCredit: typeof data.swapInCredit === 'number' ? data.swapInCredit : undefined,
    amountPaid: typeof data.amountPaid === 'number' ? data.amountPaid : undefined,
    balanceDue: typeof data.balanceDue === 'number' ? data.balanceDue : undefined,
    payments: data.payments || undefined,
    paymentSummary: data.paymentSummary || undefined,
    paymentsV2: data.paymentsV2 === true,
    hasSerialNumbers: data.hasSerialNumbers === true,
    source: typeof data.source === 'string' ? data.source : undefined,
    edited: data.edited === true,
    editCount: typeof data.editCount === 'number' ? data.editCount : undefined,
    lastEditedAt: data.lastEditedAt?.toDate
      ? data.lastEditedAt.toDate()
      : data.lastEditedAt
      ? new Date(data.lastEditedAt)
      : undefined,
    lastEditedByName: typeof data.lastEditedByName === 'string' ? data.lastEditedByName : undefined,
    lastEditReason: typeof data.lastEditReason === 'string' ? data.lastEditReason : undefined,
    storefrontInquiryId:
      typeof data.storefrontInquiryId === 'string' ? data.storefrontInquiryId : undefined,
    correctionDue:
      typeof data.correctionDue === 'number' && data.correctionDue !== 0
        ? data.correctionDue
        : undefined,
    priceCorrected: data.priceCorrected === true,
    withdrawn: data.withdrawn === true,
    withdrawnAt: data.withdrawnAt?.toDate
      ? data.withdrawnAt.toDate()
      : data.withdrawnAt
      ? new Date(data.withdrawnAt)
      : undefined,
    withdrawnByName: typeof data.withdrawnByName === 'string' ? data.withdrawnByName : undefined,
    withdrawReason: typeof data.withdrawReason === 'string' ? data.withdrawReason : undefined,
    withdrawnItems: Array.isArray(data.withdrawnItems) ? data.withdrawnItems : undefined,
    refundedItems: Array.isArray(data.refundedItems) ? data.refundedItems : undefined,
    refunds: Array.isArray(data.refunds)
      ? (data.refunds as Array<Record<string, unknown>>).map((r) => {
          const at = r.at as { toDate?: () => Date } | string | undefined
          return {
            ...r,
            at:
              typeof at === 'object' && at?.toDate
                ? at.toDate()
                : at
                ? new Date(at as string)
                : undefined,
          } as ReceiptRefundEntry
        })
      : undefined,
    refundedAmount:
      typeof data.refundedAmount === 'number' && data.refundedAmount > 0
        ? data.refundedAmount
        : undefined,
    refundReason: typeof data.refundReason === 'string' ? data.refundReason : undefined,
    tradeLoanId: typeof data.tradeLoanId === 'string' ? data.tradeLoanId : undefined,
    commissionAmount:
      typeof data.commissionAmount === 'number' && data.commissionAmount > 0
        ? data.commissionAmount
        : undefined,
    commissionExcluded: data.commissionExcluded === true ? true : undefined,
    commissionOwedToName:
      typeof data.commissionOwedToName === 'string' && data.commissionOwedToName
        ? data.commissionOwedToName
        : undefined,
    commissionOwedToUid:
      typeof data.commissionOwedToUid === 'string' && data.commissionOwedToUid
        ? data.commissionOwedToUid
        : undefined,
    commissionStatus:
      data.commissionStatus === 'owed' ||
      data.commissionStatus === 'paid' ||
      data.commissionStatus === 'cancelled'
        ? data.commissionStatus
        : undefined,
    commissionPaidAt: data.commissionPaidAt?.toDate
      ? data.commissionPaidAt.toDate()
      : data.commissionPaidAt
      ? new Date(data.commissionPaidAt)
      : undefined,
    commissionPaidBy: typeof data.commissionPaidBy === 'string' ? data.commissionPaidBy : undefined,
    commissionNotes: typeof data.commissionNotes === 'string' ? data.commissionNotes : undefined,
  } as Receipt
}

/**
 * How much sales history the app keeps live. Most screens only need recent sales: anything older
 * comes from the server's daily summaries (utils/sales-rollups.ts), so a shop's whole history is
 * no longer streamed into every session.
 * - `recent`: the last RECENT_RECEIPTS_DAYS days, plus every sale with a balance still owed
 * - `year`: the last 13 months, plus open balances (Reports)
 * - `all`: everything (screens that list or search old sales)
 * A wider scope already loaded satisfies a narrower request.
 */
export type ReceiptsScope = 'recent' | 'year' | 'all'

const SCOPE_RANK: Record<ReceiptsScope, number> = { recent: 0, year: 1, all: 2 }

/** Comfortably more than the 35 days the dashboard reads live (see useSalesHistory). */
export const RECENT_RECEIPTS_DAYS = 40

/** Earliest recording time a scope loads, or null for everything. */
export function receiptsScopeStart(scope: ReceiptsScope, now = new Date()): Date | null {
  if (scope === 'all') return null
  const start = new Date(now)
  if (scope === 'recent') start.setDate(start.getDate() - RECENT_RECEIPTS_DAYS)
  else start.setMonth(start.getMonth() - 13, 1)
  start.setHours(0, 0, 0, 0)
  return start
}

const widerScope = (a: ReceiptsScope, b: ReceiptsScope) => (SCOPE_RANK[a] >= SCOPE_RANK[b] ? a : b)

/** Avoid duplicate concurrent fetchReceipts() (layout + dashboard home + watchers). */
let fetchReceiptsInflight: { promise: Promise<void>; scope: ReceiptsScope } | null = null

/**
 * One live listener per store keeps `receipts` current for the whole session. Firestore bills
 * the full list once, then only the receipts that change (a sale, a refund, a payment), instead
 * of every receipt each time a page asks for them. With the on-device cache, a reload within
 * about half an hour is also billed for changes only.
 */
let liveReceipts: {
  /** `${signed-in uid}/${owner uid}/${store id}` */
  key: string
  scope: ReceiptsScope
  stop: Unsubscribe
  /** Resolves with the first snapshot. */
  ready: Promise<void>
  /** The listener's latest list, to restore if something clears `receipts` (a store refresh). */
  latest: Receipt[] | null
} | null = null

/** The history the live listener covers, or null when none is running. */
export function loadedReceiptsScope(): ReceiptsScope | null {
  return liveReceipts?.scope ?? null
}

/** Stops the live receipts listener (store switch, sign-out). The next fetch starts a new one. */
export function stopLiveReceipts(): void {
  liveReceipts?.stop()
  liveReceipts = null
}

/** @deprecated Kept for callers that reset caches on a store switch: stops the listener. */
export function resetReceiptsFetchStamp(): void {
  stopLiveReceipts()
}

/** Newest first. */
function sortByDateDesc(receipts: Receipt[]): Receipt[] {
  const time = (r: Receipt) =>
    r.date instanceof Date ? r.date.getTime() : new Date(r.date).getTime()
  return receipts.sort((a, b) => time(b) - time(a))
}

export interface ReceiptPayment {
  amount: number
  method: string
  paidAt: Date | any
  recordedBy?: string
}

export interface ReceiptItem {
  itemId: string
  quantity: number
  price: number // Final price after discount (if any)
  itemName: string
  /** Inventory category for this line (supports multi-category sales). */
  folderId?: string
  serialNo?: string
  brand?: string
  model?: string
  sku?: string
  productDetails?: Record<string, string | number | boolean>
  // Discount fields
  originalPrice?: number // Original price before discount
  discountPercentage?: number // Discount percentage applied
  discountAmount?: number // Discount amount applied
  hasDiscount?: boolean // Flag to indicate if discount was applied
  /** Acquisition cost snapshot at time of sale (for gross profit). */
  unitCost?: number
  /** Length of cover this was sold with (utils/warranty.ts); set by the server. */
  warranty?: WarrantyTerm
  /** Reserved for a future per-item commission UI; not wired up yet (commission is receipt-level today). */
  commissionAmount?: number
  /** The price was corrected after the sale (POST /api/sales/correct-price). */
  priceCorrected?: boolean
  /** The price first recorded, before any correction. */
  priceBeforeCorrection?: number
  /** On `withdrawnItems`: when it went back into stock (a Firestore timestamp) and why. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- a Firestore Timestamp, like `date`
  withdrawnAt?: Date | any
  withdrawnReason?: string
  /** On `refundedItems`: when it came back (a Firestore timestamp) and why. */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- a Firestore Timestamp, like `date`
  refundedAt?: Date | any
  refundReason?: string
  /** On `refundedItems`: came back for inspection instead of straight onto the shelf. */
  heldForInspection?: boolean
}

export interface Receipt {
  id: string
  receiptNumber: string
  customerName: string
  customerEmail: string
  customerPhone?: string // Customer phone number
  customerAddress?: string // Customer address
  date: Date | any
  items: ReceiptItem[]
  itemsCount: number
  total: number
  paymentMethod: string
  status: 'completed' | 'pending' | 'refunded' | 'balance_due' | 'cancelled'
  /**
   * Left by a price correction or a withdrawal on a paid sale, until someone settles it: positive
   * is still to collect from the customer, negative is to give back.
   */
  correctionDue?: number
  /** A price on this sale was corrected after it was recorded. */
  priceCorrected?: boolean
  /**
   * The whole sale was withdrawn because it was marked sold by mistake (status is then
   * `cancelled`, so reports leave it out) and its items went back into stock.
   */
  withdrawn?: boolean
  withdrawnAt?: Date
  withdrawnByName?: string
  withdrawReason?: string
  /** Lines taken off the sale by a partial withdrawal; they went back into stock. */
  withdrawnItems?: ReceiptItem[]
  /** Lines refunded while the rest of the sale stayed (partial refunds); server only. */
  refundedItems?: ReceiptItem[]
  /** Every refund on this sale, oldest first (server only). */
  refunds?: ReceiptRefundEntry[]
  /**
   * Money refunded so far. A partly refunded sale stays `completed` with its total already net of
   * this; see utils/receipt-refunds.ts.
   */
  refundedAmount?: number
  /** Sold through a partner (stock-loan) sale; withdraw and correct refuse these. */
  tradeLoanId?: string
  /** When a sale with a balance was paid in full; its warranty starts then. */
  completedAt?: Date
  /** Amount collected so far (balance-due / layaway sales). */
  amountPaid?: number
  /** Remaining amount owed; cleared when status becomes completed. */
  balanceDue?: number
  /** Payments V2 rollup, written only by the server. Its presence locks the money fields. */
  paymentSummary?: PaymentSummary
  /** Created while Payments V2 was on: money is recorded through the server, not on the receipt. */
  paymentsV2?: boolean
  /** Payment history for balance-due receipts. */
  payments?: ReceiptPayment[]
  /** Folder used serial-number flow (needed when completing a balance-due sale). */
  hasSerialNumbers?: boolean
  notes?: string
  refundReason?: string // Reason for return/refund (when status is refunded)
  /** Refunded, but some returned items are still held for inspection (set by the server). */
  inspectionPending?: boolean
  discountReason?: string // Reason for a checkout-time discount, required when any item has hasDiscount
  // Commission is private: owed to someone else, never part of the customer's total or sales figures.
  // Older sales folded it into `total`. New sales set `commissionExcluded` and leave `total` as the goods.
  commissionAmount?: number
  commissionExcluded?: boolean
  commissionOwedToName?: string // Free-text payee (often an external referral agent, not necessarily staff)
  commissionOwedToUid?: string // Optional staff uid, when the payee is a staff member
  /** `cancelled` when the sale was withdrawn before the commission was paid. */
  commissionStatus?: 'owed' | 'paid' | 'cancelled'
  commissionPaidAt?: Date | any
  commissionPaidBy?: string // uid of the admin/owner who marked it paid
  commissionNotes?: string
  folderId: string
  /** All categories included when a sale spans multiple inventory folders. */
  folderIds?: string[]
  itemIds: string[] // Array of inventory item IDs that were sold
  storeId: string // Store this receipt belongs to
  storeBranchName?: string // Store branch name where receipt was generated
  storeLogoUrl?: string // Company logo snapshot shown on this receipt
  createdByUserName?: string // Name of the user who created the receipt
  // Swap-in fields
  isSwapIn?: boolean // Indicates if this receipt includes a swap-in
  swapInFolderId?: string // Folder ID where swapped-in device is added
  swapInItemId?: string // Inventory item ID of the swapped-in device
  /** Credit value of the trade-in (sum of currency fields on swap-in item); amount due = items total − this */
  swapInCredit?: number
  // VAT (Phase 0). Snapshotted at sale time; present only when the store had VAT on.
  // In the default `inclusive` mode `total` already contains `vatAmount` (vatNet + vatAmount = sale total);
  // in `exclusive` mode VAT was added on top, so it is already part of `total`.
  vatRate?: number // percentage, e.g. 7.5
  vatMode?: 'inclusive' | 'exclusive'
  vatNet?: number // taxable base
  vatAmount?: number
  tin?: string // store Tax Identification Number, snapshot
  /** When payment is split across methods; amounts should sum to `total` */
  splitPayments?: Array<{ method: string; amount: number }>
  /** Origin channel: payment_link | storefront | storefront_inquiry | undefined (POS) */
  source?: string
  storefrontInquiryId?: string
  createdAt: Date | any
  updatedAt?: Date | any
  /** Set by POST /api/sales/edit only. History lives in `receipts/{id}/edits`. */
  edited?: boolean
  editCount?: number
  lastEditedAt?: Date
  lastEditedByName?: string
  lastEditReason?: string
  createdBy: string // Super admin UID (for fetching/ownership)
  actualCreator?: string // Actual creator's authUid (for display - staff member or super admin)
}

export const useReceiptsStore = defineStore('receipts', {
  state: () => ({
    receipts: [] as Receipt[],
    loading: false,
    error: null as string | null,
  }),

  getters: {
    totalReceipts: (state) => state.receipts.length,
    totalSales: (state) =>
      state.receipts
        .filter((r) => r.status === 'completed')
        .reduce((sum, r) => sum + receiptSaleTotal(r), 0),
    /** Same "sold today" as the Today tab: completed and part-paid sales. */
    todaySales: (state) => {
      const now = new Date()
      return summarizeDaySales(state.receipts, {
        day: now,
        now,
        viewerUid: '',
        mode: 'everyone',
        canViewStoreTotals: true,
      }).sold
    },
    monthSales: (state) => {
      const now = new Date()
      return state.receipts
        .filter((r) => {
          const receiptDate = new Date(r.date)
          return (
            r.status === 'completed' &&
            receiptDate.getMonth() === now.getMonth() &&
            receiptDate.getFullYear() === now.getFullYear()
          )
        })
        .reduce((sum, r) => sum + receiptSaleTotal(r), 0)
    },
  },

  actions: {
    /**
     * Keeps `receipts` live for the current store. Loads recent sales unless a wider `scope` is
     * asked for (see ReceiptsScope); once a wider scope is live it stays for the session.
     */
    async fetchReceipts(options?: { force?: boolean; scope?: ReceiptsScope }) {
      const requested = options?.scope ?? 'recent'
      if (options?.force) {
        fetchReceiptsInflight = null
      }
      const inflight = fetchReceiptsInflight
      if (inflight && !options?.force) {
        if (SCOPE_RANK[inflight.scope] >= SCOPE_RANK[requested]) return inflight.promise
        // A narrower load is running: let it finish, then widen.
        await inflight.promise.catch(() => undefined)
      }

      const run = (async () => {
        const { isDemoModeActive } = await import('~/utils/demo-mode')
        if (isDemoModeActive()) {
          const { syncDemoToPinia } = await import('~/utils/demo-bridge')
          this.loading = true
          await syncDemoToPinia()
          this.loading = false
          return
        }

        const db = useFirestore().getFirestoreInstance()
        if (!db) {
          this.error = CLOUD_UNAVAILABLE_MESSAGE
          return
        }

        const authStore = useAuthStore()
        if (!authStore.currentUser) {
          this.error = 'User must be authenticated'
          return
        }

        // Check if user is staff to determine which receipts to show
        const userStore = useUserStore()
        if (!userStore.userData) {
          await userStore.fetchUserData(authStore.currentUser.uid)
        }

        // Use getQueryUserId to get the correct userId (superadmin's UID for staff)
        const userId = await getQueryUserId()
        if (!userId) {
          this.error = 'User ID not available'
          return
        }

        // Get current store ID to filter receipts
        const { getCurrentStoreId } = await import('~/composables/useCurrentStore')
        const storeId = await getCurrentStoreId()

        if (!storeId) {
          this.error = 'No store selected. Please select a store first.'
          return
        }

        const key = `${authStore.currentUser.uid}/${userId}/${storeId}`
        if (liveReceipts?.key === key && SCOPE_RANK[liveReceipts.scope] >= SCOPE_RANK[requested]) {
          // The listener already has every change; `force` has nothing left to fetch.
          await liveReceipts.ready
          if (this.receipts.length === 0 && liveReceipts?.latest?.length) {
            this.receipts = [...liveReceipts.latest]
          }
          this.loading = false
          return
        }
        const scope =
          liveReceipts?.key === key ? widerScope(liveReceipts.scope, requested) : requested
        stopLiveReceipts()

        if (this.receipts.length === 0) {
          this.loading = true
        }
        this.error = null

        const receiptsRef = getReceiptsCollection(db, userId, storeId)
        const since = receiptsScopeStart(scope)
        const sinceMs = since?.getTime() ?? 0
        const mine = where('createdBy', '==', userId)

        // Two live lists merged into one: sales in the window, and older sales still owed.
        let windowed: Receipt[] = []
        let open: Receipt[] = []
        const publish = () => {
          if (liveReceipts?.key !== key) return
          const byId = new Map<string, Receipt>()
          for (const r of open) byId.set(r.id, r)
          for (const r of windowed) byId.set(r.id, r)
          const receipts = sortByDateDesc([...byId.values()])
          liveReceipts.latest = receipts
          this.receipts = [...receipts]
          this.loading = false
        }
        const stops: Unsubscribe[] = []

        const listenWindow = (ordered: boolean) =>
          new Promise<void>((resolve) => {
            let first = true
            const q = !ordered
              ? query(receiptsRef, mine)
              : since
              ? query(
                  receiptsRef,
                  mine,
                  where('createdAt', '>=', Timestamp.fromDate(since)),
                  orderBy('createdAt', 'desc')
                )
              : query(receiptsRef, mine, orderBy('createdAt', 'desc'))
            const stop = onSnapshot(
              q,
              (snapshot) => {
                let docs = snapshot.docs.map((doc) => mapReceiptDoc(doc, userId))
                if (!ordered && since) {
                  // Fallback query has no time filter: keep the same window here.
                  docs = docs.filter((r) => {
                    const at = r.createdAt instanceof Date ? r.createdAt : r.createdAt?.toDate?.()
                    return !at || at.getTime() >= sinceMs
                  })
                }
                windowed = docs
                publish()
                if (first) {
                  first = false
                  resolve()
                }
              },
              (error) => {
                const missingIndex =
                  ordered &&
                  (error.code === 'failed-precondition' || error.message?.includes('index'))
                if (missingIndex) {
                  // No composite index yet: listen without the order and sort here instead.
                  void listenWindow(false).then(resolve)
                  return
                }
                console.error('Error listening to receipts:', error)
                this.error = error.message || 'Failed to fetch receipts'
                this.loading = false
                resolve()
              }
            )
            stops.push(stop)
          })

        // Balances can be owed on sales of any age; they're few, so keep them all live.
        const listenOpen = () =>
          new Promise<void>((resolve) => {
            let first = true
            const stop = onSnapshot(
              query(receiptsRef, mine, where('status', '==', 'balance_due')),
              (snapshot) => {
                open = snapshot.docs.map((doc) => mapReceiptDoc(doc, userId))
                publish()
                if (first) {
                  first = false
                  resolve()
                }
              },
              (error) => {
                console.error('Error listening to open balances:', error)
                resolve()
              }
            )
            stops.push(stop)
          })

        liveReceipts = {
          key,
          scope,
          stop: () => stops.forEach((stop) => stop()),
          ready: Promise.resolve(),
          latest: null,
        }
        const ready = Promise.all([listenWindow(true), since ? listenOpen() : undefined]).then(
          () => undefined
        )
        liveReceipts.ready = ready
        await ready
      })()

      // Compare against the tracked entry itself, or the slot never clears and a later call
      // (e.g. after a store switch) would get this finished run back
      const tracked = { promise: run, scope: requested }
      tracked.promise = run.finally(() => {
        if (fetchReceiptsInflight === tracked) fetchReceiptsInflight = null
      })
      fetchReceiptsInflight = tracked
      return tracked.promise
    },

    /**
     * Live updates for sales created since `since` in the current store, merged into `receipts`.
     * Listens to that slice only, so a busy store is not re-read in full. Returns a stop function.
     */
    async watchReceiptsSince(_since: Date): Promise<() => void> {
      // The session listener already keeps every receipt live; a second listener would bill
      // today's sales twice.
      await this.fetchReceipts()
      return () => {}
    },

    // Fetch a single receipt
    async fetchReceipt(receiptId: string) {
      const { isDemoModeActive } = await import('~/utils/demo-mode')
      if (isDemoModeActive()) {
        await this.fetchReceipts()
        return this.receipts.find((r) => r.id === receiptId) ?? null
      }

      const db = useFirestore().getFirestoreInstance()
      if (!db) {
        throw new Error(CLOUD_UNAVAILABLE_MESSAGE)
      }

      const authStore = useAuthStore()
      if (!authStore.currentUser) {
        throw new Error('User must be authenticated')
      }

      // Get userId for hierarchical path (superadmin's UID)
      const userId = await getQueryUserId()
      if (!userId) {
        throw new Error('User ID not available')
      }

      const storeId = await getCurrentStoreId()
      if (!storeId) {
        throw new Error('No store selected')
      }

      try {
        // Use hierarchical path: users/{userId}/stores/{storeId}/receipts/{receiptId}
        const receiptRef = getReceiptDocument(db, userId, storeId, receiptId)
        const receiptSnap = await getDoc(receiptRef)

        if (!receiptSnap.exists()) {
          throw new Error('Receipt not found')
        }

        const data = receiptSnap.data()

        // Verify ownership - check against superadmin UID for staff
        if (data.createdBy !== userId) {
          throw new Error('Access denied')
        }

        return {
          id: receiptSnap.id,
          ...data,
          date: data.date?.toDate ? data.date.toDate() : new Date(data.date),
          createdAt: data.createdAt?.toDate ? data.createdAt.toDate() : new Date(data.createdAt),
          updatedAt: data.updatedAt?.toDate
            ? data.updatedAt.toDate()
            : data.updatedAt
            ? new Date(data.updatedAt)
            : undefined,
          completedAt: data.completedAt?.toDate
            ? data.completedAt.toDate()
            : data.completedAt
            ? new Date(data.completedAt)
            : undefined,
        } as Receipt
      } catch (error: any) {
        console.error('Error fetching receipt:', error)
        throw new Error(error.message || 'Failed to fetch receipt')
      }
    },

    /** A sale the server recorded (see useSalesApi): show it straight away. */
    addRecordedSale(receipt: Record<string, unknown> & { id: string }): Receipt {
      const mapped = mapReceiptData(receipt.id, receipt, String(receipt.createdBy || ''))
      const index = this.receipts.findIndex((r) => r.id === mapped.id)
      if (index > -1) this.receipts[index] = mapped
      else this.receipts.unshift(mapped)
      playSaleChime()
      return mapped
    },

    /** Demo mode only: real sales are recorded by the server (POST /api/sales/create). */
    async createReceipt(
      receiptData: Omit<Receipt, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'>
    ) {
      assertPlanWritable()
      assertReceiptConsistent(receiptData)
      let normalizedReceiptData = {
        ...receiptData,
        customerName:
          normalizeEntityName(receiptData.customerName) || receiptData.customerName.trim(),
      }

      const { isDemoModeActive } = await import('~/utils/demo-mode')
      if (isDemoModeActive()) {
        const { applyDemoCreateReceipt } = await import('~/utils/demo-bridge')
        return applyDemoCreateReceipt(normalizedReceiptData)
      }

      const db = useFirestore().getFirestoreInstance()
      if (!db) {
        throw new Error(CLOUD_UNAVAILABLE_MESSAGE)
      }

      const authStore = useAuthStore()
      if (!authStore.currentUser) {
        throw new Error('User must be authenticated to create receipts')
      }

      // Get current store ID - ensure receipt has storeId
      const { getCurrentStoreId } = await import('~/composables/useCurrentStore')
      const storeId = await getCurrentStoreId()
      if (!storeId) {
        throw new Error('No store selected. Please select a store first.')
      }

      // Ensure receiptData has storeId
      if (!normalizedReceiptData.storeId) {
        normalizedReceiptData.storeId = storeId
      }

      const actualCreatorUid = authStore.currentUser.uid // Store actual creator for display

      // Check if user is staff to determine which UID to use for createdBy
      const userStore = useUserStore()
      if (!userStore.userData) {
        await userStore.fetchUserData(authStore.currentUser.uid)
      }

      // Use getQueryUserId to get the correct userId (superadmin's UID for staff)
      // This ensures receipts are saved in the correct hierarchical path
      const { getQueryUserId } = await import('~/composables/useFirestorePaths')
      const createdByUid = await getQueryUserId()
      if (!createdByUid) {
        throw new Error('User ID not available. Cannot create receipt.')
      }

      if (userStore.userData?.role === 'staff') {
        // console.log('[ReceiptsStore] Staff user detected, using super admin UID for receipt creation:', createdByUid)
      }

      try {
        // Use hierarchical path: users/{userId}/stores/{storeId}/receipts
        const userId = createdByUid
        const receiptsRef = getReceiptsCollection(db, userId, storeId)
        const newReceiptRef = doc(receiptsRef)

        const now = new Date()
        const useClientTimestamps = import.meta.client && !navigator.onLine

        // Build receipt object - strip undefined values (Firestore rejects undefined)
        const receiptPayload = {
          ...normalizedReceiptData,
          date: normalizedReceiptData.date || now,
          createdAt: useClientTimestamps ? now : serverTimestamp(),
          updatedAt: useClientTimestamps ? now : serverTimestamp(),
          createdBy: createdByUid,
          ...(actualCreatorUid !== createdByUid && { actualCreator: actualCreatorUid }),
        }
        const newReceipt = stripUndefinedDeep(receiptPayload) as Omit<Receipt, 'id'>

        const { writeDocumentWithOfflineSupport } = await import('~/composables/useOfflineMode')
        const writeResult = await writeDocumentWithOfflineSupport(newReceiptRef, newReceipt)

        // Add to local state
        const receiptForState: Receipt = {
          id: newReceiptRef.id,
          ...normalizedReceiptData,
          date: normalizedReceiptData.date || now,
          createdAt: now,
          updatedAt: now,
          createdBy: createdByUid,
          ...(actualCreatorUid !== createdByUid && { actualCreator: actualCreatorUid }), // Only include if different
        }

        if (writeResult === 'queued') {
          ;(receiptForState as Receipt & { pendingSync?: boolean }).pendingSync = true
        }

        this.receipts.unshift(receiptForState)

        const wasFirstSale = this.receipts.length === 1
        if (wasFirstSale) {
          const { useFunnelAnalytics } = await import('~/composables/useFunnelAnalytics')
          await useFunnelAnalytics()
            .recordMilestone('firstSaleAt', { store_id: storeId })
            .catch(() => undefined)
          try {
            const { useAppToast } = await import('~/composables/useAppToast')
            useAppToast().success('First sale recorded. Nice work!')
          } catch {
            /* toast optional */
          }
        }

        // Create notification (use account currency for amounts)
        try {
          const notificationsStore = useNotificationsStore()
          const preferences = usePreferences()
          await preferences.initialize()
          const notificationType = normalizedReceiptData.isSwapIn
            ? 'swap_in_completed'
            : 'receipt_created'
          const notificationTitle = normalizedReceiptData.isSwapIn
            ? 'Swap-in Completed'
            : 'New Receipt Created'
          const notificationMessage = normalizedReceiptData.isSwapIn
            ? `Swap-in receipt #${normalizedReceiptData.receiptNumber} was created for ${normalizedReceiptData.customerName}`
            : `Receipt #${normalizedReceiptData.receiptNumber} was created for ${
                normalizedReceiptData.customerName
              } - Total: ${preferences.formatCurrency(normalizedReceiptData.total)}`

          await notificationsStore.createNotification(
            notificationType,
            notificationTitle,
            notificationMessage,
            { receiptId: newReceiptRef.id },
            actualCreatorUid
          )
        } catch (notifError: any) {
          console.warn('Failed to create notification for receipt:', notifError)
          // Don't fail receipt creation if notification fails
        }

        if (writeResult !== 'queued') void useLoyalty().syncSale(newReceiptRef.id)

        return newReceiptRef.id
      } catch (error: any) {
        console.error('Error creating receipt:', error)
        throw new Error(error.message || 'Failed to create receipt')
      }
    },

    // Update a receipt
    async updateReceipt(
      receiptId: string,
      updates: Partial<Omit<Receipt, 'id' | 'createdAt' | 'createdBy'>>
    ) {
      assertPlanWritable()
      const normalizedUpdates = {
        ...updates,
        ...(updates.customerName !== undefined
          ? {
              customerName:
                normalizeEntityName(updates.customerName) || updates.customerName.trim(),
            }
          : {}),
      }

      const { isDemoModeActive } = await import('~/utils/demo-mode')
      if (isDemoModeActive()) {
        const { applyDemoReceiptUpdate } = await import('~/utils/demo-bridge')
        await applyDemoReceiptUpdate(receiptId, normalizedUpdates as Partial<Receipt>)
        return
      }

      const db = useFirestore().getFirestoreInstance()
      if (!db) {
        throw new Error(CLOUD_UNAVAILABLE_MESSAGE)
      }

      const authStore = useAuthStore()
      if (!authStore.currentUser) {
        throw new Error('User must be authenticated')
      }

      // Check permissions - staff (non-managers) cannot update
      const userStore = useUserStore()
      if (!userStore.userData) {
        await userStore.fetchUserData(authStore.currentUser.uid)
      }

      // Super admins and staff granted receipts.edit can fully update receipts; staff granted
      // only receipts.refund can cancel/refund (Firestore rules further restrict which fields a
      // refund-only grant may actually change).
      if (userStore.userData?.role === 'staff') {
        const staffStore = useStaffStore()
        const member = await staffStore.fetchCurrentStaffMember()
        const permissions = member ? resolveStaffPermissions(member) : null
        const canEditOrRefund =
          !!permissions &&
          (getPermissionAction(permissions, 'receipts', 'edit') ||
            getPermissionAction(permissions, 'receipts', 'refund'))
        if (!canEditOrRefund) {
          throw new Error(
            'Only managers, super admins, or staff granted receipt access can update receipts.'
          )
        }
      }

      // Get userId and storeId for hierarchical path
      const userId = await getQueryUserId()
      if (!userId) {
        throw new Error('User ID not available')
      }

      const storeId = await getCurrentStoreId()
      if (!storeId) {
        throw new Error('No store selected')
      }

      try {
        // Use hierarchical path: users/{userId}/stores/{storeId}/receipts/{receiptId}
        const receiptRef = getReceiptDocument(db, userId, storeId, receiptId)
        const receiptSnap = await getDoc(receiptRef)

        if (!receiptSnap.exists()) {
          throw new Error('Receipt not found')
        }

        const receiptData = receiptSnap.data()
        if (receiptData.createdBy !== userId) {
          throw new Error('Access denied')
        }

        await updateDoc(receiptRef, {
          ...normalizedUpdates,
          updatedAt: serverTimestamp(),
        })

        // Update local state
        const index = this.receipts.findIndex((r) => r.id === receiptId)
        if (index > -1 && this.receipts[index]) {
          this.receipts[index] = {
            ...this.receipts[index],
            ...normalizedUpdates,
            updatedAt: new Date(),
          } as Receipt
        }
        void useLoyalty().syncSale(receiptId)
      } catch (error: any) {
        console.error('Error updating receipt:', error)
        throw new Error(error.message || 'Failed to update receipt')
      }
    },

    /** Reflect an edit the server just recorded (the live listener confirms it shortly). */
    applyReceiptEdit(
      receiptId: string,
      changes: ReceiptEditChange[],
      meta: { editCount: number; reason: string }
    ) {
      const index = this.receipts.findIndex((r) => r.id === receiptId)
      if (index === -1) return
      const patch = Object.fromEntries(changes.map((c) => [c.field, c.to]))
      this.receipts[index] = {
        ...this.receipts[index]!,
        ...patch,
        edited: true,
        editCount: meta.editCount,
        lastEditedAt: new Date(),
        // The live listener replaces this with the name the server stored.
        lastEditedByName: 'You',
        lastEditReason: meta.reason,
        updatedAt: new Date(),
      }
      void useLoyalty().syncSale(receiptId)
    },

    /**
     * Payments V2: the server has recorded money and may have completed the sale (it also commits
     * the held stock now). Re-read the receipt so this screen shows what the server wrote.
     */
    async syncV2Receipt(receiptId: string, _saleCompleted = false): Promise<void> {
      const db = useFirestore().getFirestoreInstance()
      if (!db) throw new Error(CLOUD_UNAVAILABLE_MESSAGE)
      const userId = await getQueryUserId()
      const { getCurrentStoreId } = await import('~/composables/useCurrentStore')
      const storeId = await getCurrentStoreId()
      if (!userId || !storeId) throw new Error('No store selected')
      const snap = await getDoc(getReceiptDocument(db, userId, storeId, receiptId))
      if (!snap.exists()) return
      const data = snap.data() as Record<string, unknown>
      const index = this.receipts.findIndex((r) => r.id === receiptId)
      if (index > -1) {
        const existing = this.receipts[index]!
        this.receipts[index] = {
          ...existing,
          amountPaid: typeof data.amountPaid === 'number' ? data.amountPaid : existing.amountPaid,
          balanceDue: typeof data.balanceDue === 'number' ? data.balanceDue : existing.balanceDue,
          status: (data.status as Receipt['status']) || existing.status,
          paymentMethod: (data.paymentMethod as string) || existing.paymentMethod,
          paymentSummary: data.paymentSummary as Receipt['paymentSummary'],
          updatedAt: new Date(),
        }
      }
    },

    /**
     * Records part of what is owed on a balance-due sale. The server checks the amount, appends
     * the payment under the caller's name and, once it is paid off, releases the held stock.
     */
    async recordBalancePayment(
      receiptId: string,
      payment: { amount: number; method: string }
    ): Promise<{ completed: boolean }> {
      assertPlanWritable()
      const amount = roundMoney(Number(payment.amount))
      if (amount <= 0) throw new Error('Payment amount must be greater than zero')
      const method = payment.method.trim() || 'Cash'
      const { isDemoModeActive } = await import('~/utils/demo-mode')
      if (isDemoModeActive()) {
        const { applyDemoBalancePayment } = await import('~/utils/demo-bridge')
        const { completed } = await applyDemoBalancePayment(receiptId, amount, method)
        return { completed }
      }
      const { useSalesApi } = await import('~/composables/useSalesApi')
      const result = await useSalesApi().recordBalancePayment(receiptId, amount, method)

      const index = this.receipts.findIndex((r) => r.id === receiptId)
      if (index > -1) {
        const existing = this.receipts[index]!
        this.receipts[index] = {
          ...existing,
          amountPaid: result.amountPaid,
          balanceDue: result.balanceDue,
          payments: [
            ...(existing.payments ?? []),
            { amount, method, paidAt: new Date(), recordedBy: useAuthStore().currentUser?.uid },
          ],
          status: result.completed ? 'completed' : 'balance_due',
          paymentMethod: result.completed ? method : existing.paymentMethod,
          updatedAt: new Date(),
        }
      }
      void useLoyalty().syncSale(receiptId)
      return { completed: result.completed }
    },

    /** Payments V2 sale: the server closes it (refusing while money is held) and frees its items. */
    async cancelBalanceDueReceiptV2(receiptId: string, reason: string): Promise<void> {
      await this.cancelBalanceDueReceipt(receiptId, reason)
    },

    /** Cancels an outstanding order; the server frees the items it was holding. */
    async cancelBalanceDueReceipt(receiptId: string, reason = ''): Promise<void> {
      assertPlanWritable()
      const { useSalesApi } = await import('~/composables/useSalesApi')
      await useSalesApi().cancelSale(receiptId, reason)
      const index = this.receipts.findIndex((r) => r.id === receiptId)
      if (index > -1) {
        this.receipts[index] = {
          ...this.receipts[index]!,
          status: 'cancelled',
          balanceDue: 0,
          updatedAt: new Date(),
        }
      }
    },
    // Mark a receipt's commission payable as settled: the owner, or a branch admin with the
    // delete-sales extra (commission fields aren't part of the narrower staff-grant allowlists).
    async markCommissionPaid(receiptId: string): Promise<void> {
      const db = useFirestore().getFirestoreInstance()
      if (!db) throw new Error(CLOUD_UNAVAILABLE_MESSAGE)

      const authStore = useAuthStore()
      if (!authStore.currentUser) throw new Error('User must be authenticated')

      const userStore = useUserStore()
      if (!userStore.userData) {
        await userStore.fetchUserData(authStore.currentUser.uid)
      }
      if (userStore.userData?.role === 'staff') {
        await useStaffStore().fetchCurrentStaffMember()
        if (!usePermissions().canManageCommissions.value) {
          throw new Error('The store owner has not given you permission to settle commissions.')
        }
      }

      const userId = await getQueryUserId()
      if (!userId) throw new Error('User ID not available')

      const { getCurrentStoreId } = await import('~/composables/useCurrentStore')
      const storeId = await getCurrentStoreId()
      if (!storeId) throw new Error('No store selected')

      const receiptRef = getReceiptDocument(db, userId, storeId, receiptId)
      const paidAt = serverTimestamp()
      await updateDoc(receiptRef, {
        commissionStatus: 'paid',
        commissionPaidAt: paidAt,
        commissionPaidBy: authStore.currentUser.uid,
        updatedAt: paidAt,
      })

      const index = this.receipts.findIndex((r) => r.id === receiptId)
      if (index > -1) {
        this.receipts[index] = {
          ...this.receipts[index]!,
          commissionStatus: 'paid',
          commissionPaidAt: new Date(),
          commissionPaidBy: authStore.currentUser.uid,
          updatedAt: new Date(),
        }
      }
    },

    // Optimistically remove receipt from local state (for undo flow)
    removeReceiptOptimistically(receiptId: string): Receipt | null {
      const index = this.receipts.findIndex((r) => r.id === receiptId)
      if (index === -1) return null
      const [removed] = this.receipts.splice(index, 1)
      return removed ?? null
    },

    // Restore receipt to local state (undo)
    restoreReceipt(receipt: Receipt) {
      this.receipts.push(receipt)
    },

    // Delete a receipt
    async deleteReceipt(receiptId: string) {
      assertPlanWritable()
      const authStore = useAuthStore()
      if (!authStore.currentUser) {
        throw new Error('User must be authenticated')
      }

      // The owner, or a branch admin with the delete-sales extra (the server re-checks)
      const userStore = useUserStore()
      if (!userStore.userData) {
        await userStore.fetchUserData(authStore.currentUser.uid)
      }
      if (userStore.userData?.role === 'staff') {
        await useStaffStore().fetchCurrentStaffMember()
      }
      if (!usePermissions().canDeleteReceipts.value) {
        throw new Error('The store owner has not given you permission to delete sales.')
      }

      // Get userId and storeId for hierarchical path
      const userId = await getQueryUserId()
      if (!userId) {
        throw new Error('User ID not available')
      }

      const storeId = await getCurrentStoreId()
      if (!storeId) {
        throw new Error('No store selected')
      }

      try {
        const token = await authStore.currentUser.getIdToken()
        await $fetch(resolveApiPath('/api/receipts/delete'), {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
          },
          body: {
            ownerUserId: userId,
            storeId,
            receiptId,
          },
        })

        // Refresh state after trusted server workflow succeeds.
        this.receipts = this.receipts.filter((r) => r.id !== receiptId)
      } catch (error: any) {
        console.error('Error deleting receipt:', error)
        throw new Error(error?.data?.message || error.message || 'Failed to delete receipt')
      }
    },
  },
})
