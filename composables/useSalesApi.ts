import type { WarrantyMatch } from '~/utils/warranty'
import type { StockLoanStatus } from '~/types/stock-loans'
import type { InspectionDecision } from '~/types/inspection-holds'
import type { CreateWriteOffBody } from '~/types/stock-write-offs'
import type { DeleteWhy } from '~/types/stock-removals'
import type {
  CreateSupplierReturnBody,
  SupplierReturnAction,
  SupplierReturnStatus,
} from '~/types/supplier-returns'
import { useAuthenticatedFetch } from '~/composables/useAuthenticatedFetch'
import { getQueryUserId } from '~/composables/useFirestorePaths'
import { getCurrentStoreId } from '~/composables/useCurrentStore'
import { useAuthStore } from '~/stores/auth'
import type { ReceiptEditableField, ReceiptEditChange } from '~/utils/receipt-edit'
import {
  canSellOffline,
  enqueueSale,
  listQueuedSales,
  markSaleFailed,
  removeQueuedSale,
  updateQueuedSale,
  type QueuedSale,
} from '~/utils/sales-outbox'

/** What "mark sold" on a stock loan records as the sale. */
export interface StockLoanSaleInput {
  /** Price each unit sold for, per inventory item id; missing = its shelf price. */
  prices?: Record<string, number>
  paymentMethod?: string
}

/**
 * Client for /api/sales/*, /api/stock-loans/* and /api/customer-accounts/*. The server decides
 * prices, totals and stock; this only says what happened. Sales made with no connection are
 * queued on the device and sent when it comes back (see utils/sales-outbox.ts).
 */

export interface SaleApproval {
  approverUid: string
  pin: string
}

export interface CreateSaleBody {
  saleId: string
  source: 'pos' | 'quick_sale'
  lines: Array<{ itemId: string; quantity: number; discountAmount?: number; unitPrice?: number }>
  customer?: { name?: string; email?: string; phone?: string; address?: string }
  payment: { method: string; split?: Array<{ method: string; amount: number }> }
  settlement?: 'paid_in_full' | 'balance_due'
  deposit?: number
  notes?: string
  discountReason?: string
  swapIn?: { folderId: string; fields: Record<string, unknown>; swapValue?: number }
  commission?: { amount: number; owedToName?: string; owedToUid?: string }
}

export interface CreateSaleResult {
  receiptId: string
  created: boolean
  swapInItemId: string | null
  receipt: Record<string, unknown> & { id: string }
  paymentWarning: string | null
}

export type CreateSaleOutcome =
  | { status: 'recorded'; result: CreateSaleResult }
  | { status: 'queued'; saleId: string; reason: QueuedReason }

/** Why a sale was saved on the device instead of recorded: no connection, or a server fault. */
export type QueuedReason = 'offline' | 'server'

/** What to tell the cashier when a sale is saved on the device to send later. */
export function queuedSaleMessage(reason: QueuedReason): string {
  return reason === 'server'
    ? 'Storvv couldn’t record the sale just now. It’s saved on this device and will be sent again automatically.'
    : 'No connection. The sale is saved on this device and will be recorded when you are back online.'
}

export class SaleApiError extends Error {
  constructor(message: string, readonly code: string | null, readonly status: number | null) {
    super(message)
    this.name = 'SaleApiError'
  }
}

/** The server's message and code, or null status for a request that never got an answer. */
export function toSaleApiError(err: unknown, fallback = 'Something went wrong'): SaleApiError {
  const e = err as {
    status?: number
    statusCode?: number
    response?: { status?: number }
    data?: { message?: string; data?: { code?: string } }
    statusMessage?: string
    message?: string
  }
  const status = e?.statusCode ?? e?.status ?? e?.response?.status ?? null
  const message = e?.data?.message || e?.statusMessage || e?.message || fallback
  return new SaleApiError(message, e?.data?.data?.code ?? null, status)
}

/** No connection, or the server could not be reached: worth queueing and retrying. */
export function isNetworkFailure(err: SaleApiError): boolean {
  return err.status === null || err.status === 0 || err.status >= 500
}

export function useSalesApi() {
  const { authFetch } = useAuthenticatedFetch()

  async function scope(): Promise<{ ownerUserId: string; storeId: string }> {
    const ownerUserId = await getQueryUserId()
    const storeId = await getCurrentStoreId()
    if (!ownerUserId || !storeId) throw new Error('No store selected')
    return { ownerUserId, storeId }
  }

  async function post<T>(
    path: string,
    body: Record<string, unknown>,
    s?: Awaited<ReturnType<typeof scope>>
  ) {
    try {
      return await authFetch<T>(path, {
        method: 'POST',
        body: { ...(s ?? (await scope())), ...body },
      })
    } catch (err) {
      throw toSaleApiError(err)
    }
  }

  async function get<T>(path: string) {
    try {
      return await authFetch<T>(path, { query: await scope() })
    } catch (err) {
      throw toSaleApiError(err)
    }
  }

  /**
   * Records a sale. With no connection it is queued instead (unless it needs a manager's
   * approval, which can only be checked online). Throws SaleApiError for anything the server
   * refused, including `APPROVAL_REQUIRED`.
   */
  async function createSale(
    body: CreateSaleBody,
    opts: {
      approval?: SaleApproval
      summary: string
      /** The total shown to the customer; if prices change before an offline sale syncs, the sale is flagged. */
      clientTotal?: number
    }
  ): Promise<CreateSaleOutcome> {
    const s = await scope()
    const offline = import.meta.client && navigator.onLine === false
    let reason: QueuedReason = 'offline'
    if (!offline) {
      try {
        const result = await post<CreateSaleResult>(
          '/api/sales/create',
          { ...body, ...(opts.approval && { approval: opts.approval }) },
          s
        )
        void flushQueuedSales(authFetch)
        return { status: 'recorded', result }
      } catch (err) {
        const apiError = err instanceof SaleApiError ? err : toSaleApiError(err)
        if (!isNetworkFailure(apiError) || opts.approval) throw apiError
        if (apiError.status !== null && apiError.status !== 0) reason = 'server'
      }
    } else if (opts.approval) {
      throw new SaleApiError(
        'A manager-approved sale needs an internet connection. Try again once you are back online.',
        'OFFLINE_APPROVAL',
        null
      )
    }

    const uid = useAuthStore().currentUser?.uid
    if (!uid) throw new SaleApiError('Sign in required', null, 401)
    if (!canSellOffline(uid)) {
      throw new SaleApiError(
        'This till hasn’t reached Storvv for more than 3 days, so it can’t save more sales offline. Connect to the internet to keep selling.',
        'OFFLINE_TOO_LONG',
        null
      )
    }
    enqueueSale(uid, {
      saleId: body.saleId,
      ownerUserId: s.ownerUserId,
      storeId: s.storeId,
      body: { ...body },
      queuedAt: new Date().toISOString(),
      summary: opts.summary,
      ...(Number.isFinite(opts.clientTotal) && { clientTotal: opts.clientTotal }),
      attempts: 0,
    })
    return { status: 'queued', saleId: body.saleId, reason }
  }

  return {
    createSale,
    /** Send any sales this device queued offline. */
    flushQueued: () => flushQueuedSales(authFetch),
    recordBalancePayment: (receiptId: string, amount: number, method: string) =>
      post<{ completed: boolean; amountPaid: number; balanceDue: number }>(
        '/api/sales/balance-payment',
        { receiptId, amount, method }
      ),
    /** The latest sale of a serial number at this branch, and whether it's still covered. */
    checkWarranty: async (serial: string) => {
      try {
        return await authFetch<{ match: WarrantyMatch | null }>('/api/sales/warranty', {
          query: { ...(await scope()), serial },
        })
      } catch (err) {
        throw toSaleApiError(err)
      }
    },
    cancelSale: (receiptId: string, reason: string) =>
      post<{ status: 'cancelled' }>('/api/sales/cancel', { receiptId, reason }),
    /** Corrects customer details or notes; the server records the edit on the receipt. */
    editSale: (
      receiptId: string,
      changes: Partial<Record<ReceiptEditableField, string>>,
      reason: string
    ) =>
      post<{ status: 'edited'; editCount: number; changes: ReceiptEditChange[] }>(
        '/api/sales/edit',
        { receiptId, changes, reason }
      ),
    /**
     * Corrects mistyped prices on a recorded sale. `lines`: the line's position on the receipt and
     * the corrected price per unit. A big cut needs `approval` (a manager's PIN).
     */
    correctPrice: (
      receiptId: string,
      lines: Array<{ index: number; price: number }>,
      reason: string,
      approval?: SaleApproval
    ) =>
      post<{
        status: 'corrected'
        total: number
        correctionDue: number
        changes: Array<{
          index: number
          itemName: string
          quantity: number
          from: number
          to: number
        }>
      }>('/api/sales/correct-price', { receiptId, lines, reason, ...(approval && { approval }) }),
    /** The difference a price correction left was collected (or given back). */
    settleCorrection: (receiptId: string, method: string) =>
      post<{ status: 'settled'; settled: number }>('/api/sales/settle-correction', {
        receiptId,
        method,
      }),
    /**
     * Withdraws a sale marked sold by mistake: the chosen lines (all when `lineIndexes` is empty)
     * go back into stock where they came from.
     */
    withdrawSale: (
      receiptId: string,
      reason: string,
      moneyTaken: boolean,
      lineIndexes: number[] = []
    ) =>
      post<{ status: 'withdrawn' | 'partly_withdrawn'; returned: number; refundDue: number }>(
        '/api/sales/withdraw',
        { receiptId, reason, moneyTaken, ...(lineIndexes.length && { lineIndexes }) }
      ),
    /** Records the missing sale for every loan of the store marked sold before sales were recorded. */
    recordMissingStockLoanSales: () =>
      post<{ ok: true; recorded: number }>('/api/stock-loans/record-missing-sales', {}),
    /** Records the sale for a loan marked sold before "mark sold" recorded one. */
    recordStockLoanSale: (loanId: string, sale: StockLoanSaleInput = {}) =>
      post<{ ok: true; receiptId: string; receiptNumber: string }>('/api/stock-loans/record-sale', {
        loanId,
        ...(sale.prices && { prices: sale.prices }),
        ...(sale.paymentMethod && { paymentMethod: sale.paymentMethod }),
      }),
    /** Undoes "mark sold" on a stock loan: the units are back out with the borrower. */
    undoStockLoanSold: (loanId: string, reason: string) =>
      post<{ status: 'active'; restored: number }>('/api/stock-loans/undo-sold', {
        loanId,
        reason,
      }),
    /**
     * `heldItemIds`: "Needs checking" lines, held for inspection instead of going back on sale.
     * `lines` refunds only those items ({ index, quantity }); leave it out for the whole sale.
     * `amount` lowers the money given back (needs a reason); `refundMethod` is how it went back.
     */
    refundSale: (
      receiptId: string,
      reason: string,
      heldItemIds: string[] = [],
      options: {
        lines?: Array<{ index: number; quantity: number }>
        amount?: number
        refundMethod?: string
      } = {}
    ) =>
      post<{
        status: 'refunded' | 'partly_refunded'
        inspectionHoldIds: string[]
        refunded: number
      }>('/api/sales/refund', {
        receiptId,
        reason,
        ...(heldItemIds.length && { heldItemIds }),
        ...(options.lines?.length && { lines: options.lines }),
        ...(typeof options.amount === 'number' && { amount: options.amount }),
        ...(options.refundMethod && { refundMethod: options.refundMethod }),
      }),
    /** Deletes products; the server records each one (reason, copy of the item, who, when). */
    removeItems: (itemIds: string[], why: DeleteWhy) =>
      post<{ removed: number }>('/api/inventory/remove-items', { itemIds, ...why }),
    /** Records and deletes a category's products; call until `remaining` is false. */
    removeCategoryItems: (folderId: string) =>
      post<{ removed: number; remaining: boolean }>('/api/inventory/remove-category-items', {
        folderId,
      }),
    restoreRemoval: (removalId: string) =>
      post<{ itemId: string }>('/api/inventory/restore-removal', { removalId }),
    /** Records stock as a loss; the server takes it out of stock in the same step. */
    createWriteOff: (body: CreateWriteOffBody) =>
      post<{ writeOffId: string }>('/api/write-offs/create', { ...body }),
    resolveInspectionHold: (holdId: string, decision: InspectionDecision) =>
      post<{ status: string; supplierReturnId?: string }>('/api/inspection-holds/resolve', {
        holdId,
        ...decision,
      }),
    /** Logs a defective in-stock item for the supplier; the server takes it out of stock. */
    createSupplierReturn: (body: CreateSupplierReturnBody) =>
      post<{ returnId: string }>('/api/supplier-returns/create', { ...body }),
    updateSupplierReturn: (returnId: string, change: SupplierReturnAction) =>
      post<{ status: SupplierReturnStatus }>('/api/supplier-returns/update', {
        returnId,
        ...change,
      }),
    approvers: () =>
      get<{ approvers: Array<{ uid: string; name: string }> }>('/api/sales/approvers'),
    approvalPinStatus: () =>
      get<{ canApprove: boolean; hasPin: boolean }>('/api/sales/approval-pin'),
    setApprovalPin: (pin: string, totpCode?: string) =>
      post<{ ok: true }>('/api/sales/approval-pin', { pin, ...(totpCode && { totpCode }) }),
    createStockLoan: (input: {
      partyName: string
      partyPhone: string
      partyNotes?: string
      itemIds: string[]
    }) => post<{ loanId: string; status: StockLoanStatus }>('/api/stock-loans/create', input),
    /** One change for many items (`itemIds`), or a set price per item (`updates`, Excel import). */
    bulkUpdatePrices: (
      input:
        | {
            folderId: string
            itemIds: string[]
            unitPrice?: { mode: 'set' | 'percent'; value: number }
            costPrice?: { mode: 'set' | 'percent'; value: number }
          }
        | {
            folderId: string
            updates: Array<{ itemId: string; unitPrice?: number; costPrice?: number }>
          }
    ) =>
      post<{
        updated: number
        skipped: Record<string, number>
        items: Array<{ id: string; patch: Record<string, number> }>
      }>('/api/inventory/bulk-price', input),
    approveStockLoan: (loanId: string) =>
      post<{ status: StockLoanStatus }>('/api/stock-loans/approve', { loanId }),
    rejectStockLoan: (loanId: string, reason: string) =>
      post<{ status: StockLoanStatus }>('/api/stock-loans/reject', { loanId, reason }),
    cancelStockLoan: (loanId: string) =>
      post<{ status: StockLoanStatus }>('/api/stock-loans/cancel', { loanId }),
    returnStockLoan: (loanId: string) => post<{ ok: true }>('/api/stock-loans/return', { loanId }),
    /**
     * The borrower sold the units: records a sale for them. `prices` per inventory item id (blank
     * = shelf price) and how the borrower paid.
     */
    markStockLoanSold: (loanId: string, sale: StockLoanSaleInput = {}) =>
      post<{ ok: true; receiptId?: string; receiptNumber?: string }>('/api/stock-loans/mark-sold', {
        loanId,
        ...(sale.prices && { prices: sale.prices }),
        ...(sale.paymentMethod && { paymentMethod: sale.paymentMethod }),
      }),
    applyLedgerEntry: (input: {
      customerName: string
      email?: string
      phone?: string
      type: 'charge' | 'payment' | 'adjustment'
      amount: number
      note?: string
    }) =>
      post<{
        id: string
        contactKey: string
        accountBalance: number
        entry: {
          id: string
          type: string
          amount: number
          note?: string
          createdAt: string
          createdBy: string
        }
      }>('/api/customer-accounts/entry', input),
  }
}

let flushing: Promise<FlushResult> | null = null

export interface FlushResult {
  recorded: QueuedSale[]
  failed: Array<{ sale: QueuedSale; message: string }>
  remaining: number
}

/**
 * Sends sales queued offline. A sale the server refuses (an item sold on another till, too old,
 * ...) moves to the failed list so the owner can re-enter it; network and server errors keep it
 * queued for the next try (see plugins/07.sales-outbox.client.ts).
 */
type AuthFetch = ReturnType<typeof useAuthenticatedFetch>['authFetch']

export function flushQueuedSales(authFetch: AuthFetch): Promise<FlushResult> {
  if (flushing) return flushing
  flushing = (async () => {
    const result: FlushResult = { recorded: [], failed: [], remaining: 0 }
    const uid = useAuthStore().currentUser?.uid
    if (!uid || (import.meta.client && navigator.onLine === false)) {
      result.remaining = uid ? listQueuedSales(uid).length : 0
      return result
    }
    for (const sale of listQueuedSales(uid)) {
      try {
        await authFetch('/api/sales/create', {
          method: 'POST',
          body: {
            ...sale.body,
            ownerUserId: sale.ownerUserId,
            storeId: sale.storeId,
            // Marks this as a replay: only then does the server keep the till's time and total.
            offlineReplay: true,
            clientCreatedAt: sale.queuedAt,
            ...(sale.clientTotal !== undefined && { clientTotal: sale.clientTotal }),
            offlineSummary: sale.summary,
          },
        })
        removeQueuedSale(uid, sale.saleId)
        result.recorded.push(sale)
      } catch (err) {
        const apiError = toSaleApiError(err)
        const noAnswer = apiError.status === null || apiError.status === 0
        // Too many requests: the server is fine but wants a pause, so the sale isn't refused.
        const busy = apiError.status === 429
        if (noAnswer || busy || isNetworkFailure(apiError)) {
          updateQueuedSale(uid, sale.saleId, {
            attempts: sale.attempts + 1,
            // No answer at all (offline, blocked): say so rather than show a technical error.
            lastError: noAnswer ? 'Couldn’t reach Storvv' : apiError.message,
          })
          // Offline or rate limited: the rest would fail the same way, so stop until the next try.
          // A server error may be about this sale only, so the sales behind it still go.
          if (noAnswer || busy) break
          continue
        }
        markSaleFailed(uid, sale, apiError.message)
        result.failed.push({ sale, message: apiError.message })
      }
    }
    result.remaining = listQueuedSales(uid).length
    return result
  })().finally(() => {
    flushing = null
  })
  return flushing
}
