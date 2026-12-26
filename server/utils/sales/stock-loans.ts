import { planWarranty, receiptSerialKeys } from '~/server/utils/sales/warranty'
import { createError } from 'h3'
import {
  FieldValue,
  Timestamp,
  type DocumentSnapshot,
  type Firestore,
  type Transaction,
} from 'firebase-admin/firestore'
import type { InventoryFolder, InventoryItem } from '~/stores/inventory'
import { planHasFeature } from '~/types/subscription'
import {
  getInventoryItemDisplayName,
  getInventoryItemField,
} from '~/composables/useInventoryItemDisplay'
import { getReceiptProductDetails } from '~/composables/useReceiptProductDetails'
import { resolveItemUnitCost } from '~/utils/inventory-item-cost'
import { roundMoney } from '~/utils/receipt-balance'
import { receiptNumberFor } from '~/utils/receipt-number'
import { saleUnitPrice } from '~/utils/sale-pricing'
import { folderHasSerialNumbers } from '~/utils/receipt-multi-folder'
import { snapshotStockItemDetails } from '~/utils/stock-item-details'
import { normalizeStockLoanStatus, type StockLoanAction } from '~/types/stock-loans'
import { normalizeReason } from '~/utils/approval-decision'
import {
  canApproveStockLoans,
  decideStockLoanAction,
  initialStockLoanStatus,
  isStockLoanAction,
  type StockLoanActor,
} from '~/utils/stock-loan-policy'
import { enforce } from '~/server/utils/approvals/enforce'
import {
  actorCanApproveDiscounts,
  actorCanUseCategory,
  assertId,
  forbid,
  type StoreActor,
} from './actor'
import { logSaleActivity, notifyStore } from './records'
import { clearSoldPriceStamp, soldPriceStamp } from './sold-price'
import { notifyStockLoanChange } from './stock-loan-notify'
import type { ActivityDetails } from '~/utils/activity-details'

/** Loan doc plus one write per item must fit in one transaction. */
export const STOCK_LOAN_MAX_LINES = 450

function bad(message: string): never {
  throw createError({ statusCode: 400, message })
}
function conflict(message: string): never {
  throw createError({ statusCode: 409, message })
}

function requireStockLoans(actor: StoreActor) {
  if (!planHasFeature(actor.plan, 'seller_loans')) {
    forbid('Stock lent out needs the Medium plan or above.')
  }
}

const clearLoan = {
  sellerLoanOutId: FieldValue.delete(),
  sellerLoanPartyName: FieldValue.delete(),
  sellerLoanPartyPhone: FieldValue.delete(),
  sellerLoanOutAt: FieldValue.delete(),
  sellerLoanPending: FieldValue.delete(),
}

/** The store actor in the stock-loan policy's terms. */
export function toStockLoanActor(actor: StoreActor): StockLoanActor {
  return {
    uid: actor.uid,
    isOwner: actor.isOwner,
    canApprove: canApproveStockLoans(actor),
    canEdit: actor.permissions.sellerLoans.edit === true,
    canMarkSold: actorCanApproveDiscounts(actor),
  }
}

/**
 * Lends items to a seller or reseller. Items must be in stock, unheld and not already lent. A loan
 * from someone who can't approve loans waits for approval: its items are reserved straight away
 * (so they can't be sold or lent twice) but marked pending until an approver releases them.
 */
export async function createStockLoan(
  db: Firestore,
  actor: StoreActor,
  input: Record<string, unknown>
) {
  requireStockLoans(actor)
  if (!actor.isOwner && !actor.permissions.sellerLoans.create)
    forbid('You can’t create stock loans.')
  const partyName = String(input.partyName ?? '')
    .trim()
    .slice(0, 120)
  const partyPhone = String(input.partyPhone ?? '')
    .trim()
    .slice(0, 40)
  const partyNotes = String(input.partyNotes ?? '')
    .trim()
    .slice(0, 500)
  if (!partyName) bad('Seller or reseller name is required')
  const itemIds = [
    ...new Set(
      (Array.isArray(input.itemIds) ? input.itemIds : []).map((id) => assertId(id, 'itemId'))
    ),
  ]
  if (itemIds.length === 0) bad('Select at least one product')
  if (itemIds.length > STOCK_LOAN_MAX_LINES) {
    bad(
      `A stock loan can include at most ${STOCK_LOAN_MAX_LINES} items at once. Split into multiple loans.`
    )
  }

  const status = initialStockLoanStatus(toStockLoanActor(actor))
  const pending = status === 'pending_approval'
  const loanRef = actor.store.collection('sellerLoanOuts').doc()
  // Big loans keep fewer details per unit so the loan stays well inside one document.
  const detailBudget = itemIds.length > 150 ? 6 : 16
  const result = await db.runTransaction(async (tx) => {
    const snaps = await tx.getAll(
      ...itemIds.map((id) => actor.store.collection('inventoryItems').doc(id))
    )
    const folderIds = [
      ...new Set(snaps.map((s) => String(s.data()?.folderId || '')).filter(Boolean)),
    ]
    const folderSnaps = folderIds.length
      ? await tx.getAll(
          ...folderIds.map((id) => actor.store.collection('inventoryFolders').doc(id))
        )
      : []
    const folders = new Map(folderSnaps.map((s) => [s.id, s.data() as InventoryFolder | undefined]))

    const lines = snaps.map((snap) => {
      if (!snap.exists) conflict('A product in this loan no longer exists.')
      const item = { id: snap.id, ...(snap.data() as Record<string, unknown>) } as InventoryItem
      const name = getInventoryItemDisplayName(item) || 'A product'
      const folder = folders.get(String(item.folderId || ''))
      if (!actorCanUseCategory(actor, folder))
        forbid(`You can’t lend from ${folder?.name || 'that category'}.`)
      if (item.sellerLoanOutId) conflict(`${name} is already out on a loan.`)
      if (item.pendingSaleReceiptId) conflict(`${name} is held on an outstanding order.`)
      if (item.inspectionHoldId) conflict(`${name} was returned and is waiting for inspection.`)
      if (folderHasSerialNumbers(folder) && item.dateOut) conflict(`${name} has already been sold.`)
      return {
        inventoryItemId: snap.id,
        folderId: String(item.folderId || ''),
        itemSummary: name.slice(0, 120),
        // Serial, IMEI, colour, condition… so the loan shows exactly which units went out.
        details: snapshotStockItemDetails(item, { maxKeys: detailBudget }),
      }
    })

    tx.create(loanRef, {
      storeId: actor.storeId,
      status,
      partyName,
      partyPhone,
      partyNotes,
      lines,
      createdBy: actor.uid,
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
      // An approver's own loan is approved by creating it; say so rather than leave it blank.
      ...(!pending && {
        approvedBy: actor.uid,
        approvedByName: actor.displayName,
        approvedAt: FieldValue.serverTimestamp(),
        autoApproved: true,
      }),
    })
    for (const snap of snaps) {
      tx.update(snap.ref, {
        sellerLoanOutId: loanRef.id,
        sellerLoanPartyName: partyName,
        sellerLoanPartyPhone: partyPhone,
        sellerLoanOutAt: FieldValue.serverTimestamp(),
        ...(pending && { sellerLoanPending: true }),
        updatedAt: FieldValue.serverTimestamp(),
      })
    }
    if (planHasFeature(actor.plan, 'activity_logs')) {
      logSaleActivity(tx, actor, {
        action: 'created',
        entityType: 'items_batch',
        entityId: loanRef.id,
        entityName: pending
          ? `Requested a stock loan of ${lines.length} item(s) to ${partyName}`
          : `Loaned ${lines.length} item(s) to ${partyName}`,
        details: stockLoanActivityDetails(
          { partyName, partyPhone, partyNotes, lines },
          pending ? 'Waiting for approval' : 'Out with the borrower'
        ),
      })
    }
    return { loanId: loanRef.id, status, itemCount: lines.length }
  })

  if (pending) {
    await notifyStockLoanChange(db, actor, {
      loanId: result.loanId,
      event: 'requested',
      partyName,
      itemCount: result.itemCount,
      createdBy: actor.uid,
    })
  }
  return { loanId: result.loanId, status: result.status }
}

/** Borrower and the exact units on a stock loan, for its Activity entries. */
function stockLoanActivityDetails(loan: Record<string, unknown>, status: string): ActivityDetails {
  const lines = (Array.isArray(loan.lines) ? loan.lines : []) as Array<Record<string, unknown>>
  return {
    facts: [
      { label: 'Borrower', value: String(loan.partyName || 'Not given') },
      ...(loan.partyPhone ? [{ label: 'Phone', value: String(loan.partyPhone) }] : []),
      { label: 'Status', value: status },
      { label: 'Items', value: lines.length },
      ...(loan.partyNotes ? [{ label: 'Notes', value: String(loan.partyNotes) }] : []),
    ],
    linesLabel: 'Items on the loan',
    lines: lines.map((l) => {
      const details = (l.details ?? {}) as Record<string, unknown>
      const meta = Object.entries(details)
        .slice(0, 4)
        .map(([k, v]) => `${k} ${v}`)
        .join(' · ')
      return { name: String(l.itemSummary || 'Item'), ...(meta && { meta }), qty: 1 }
    }),
    link: { label: 'View stock loans', path: '/seller-loans' },
  }
}

const ACTIVITY_TEXT: Record<StockLoanAction, (party: string, n: number) => string> = {
  approve: (party, n) => `Approved stock loan to ${party} (${n} item(s))`,
  reject: (party, n) => `Rejected stock loan to ${party} (${n} item(s))`,
  cancel: (party, n) => `Cancelled stock loan request to ${party} (${n} item(s))`,
  return: (party, n) => `Returned stock loan from ${party} (${n} item(s))`,
  mark_sold: (party, n) => `Stock loan (${party}): marked ${n} item(s) sold`,
}

/**
 * The price each unit sold for, per inventory item id. Missing or blank means its shelf price.
 * Never negative; checked before anything is written.
 */
function parseLoanSalePrices(raw: unknown): Map<string, number> {
  const out = new Map<string, number>()
  if (raw === undefined || raw === null) return out
  if (typeof raw !== 'object' || Array.isArray(raw)) bad('Prices must be given per item')
  for (const [itemId, value] of Object.entries(raw as Record<string, unknown>)) {
    if (value === undefined || value === null || value === '') continue
    const price = roundMoney(Number(value))
    if (!/^[\w-]{1,128}$/.test(itemId) || !Number.isFinite(price) || price < 0) {
      bad('Enter a price of 0 or more for each item')
    }
    out.set(itemId, price)
  }
  return out
}

interface LoanSalePlan {
  receiptId: string
  receiptNumber: string
  total: number
  /** Per inventory item id: the sold-price stamp to put on the unit. */
  stamps: Map<string, Record<string, unknown>>
  apply: (tx: Transaction) => void
}

/**
 * The sale a "mark sold" records, so the units sold through a reseller show on the Sales page,
 * in reports and in each unit's history like any other sale. The borrower is the customer; each
 * unit sells at the price given, or its shelf price. Reads the store only; `apply` writes.
 */
async function planStockLoanSale(
  tx: Transaction,
  actor: StoreActor,
  input: {
    loanId: string
    loan: Record<string, unknown>
    units: DocumentSnapshot[]
    prices: Map<string, number>
    paymentMethod: string
    /** When it sold; now unless recorded later for a loan already marked sold. */
    date?: Timestamp
  }
): Promise<LoanSalePlan | null> {
  if (input.units.length === 0) return null
  const storeSnap = await tx.get(actor.store)
  const storeData = storeSnap.data() ?? {}
  const receiptRef = actor.store.collection('receipts').doc()
  const receiptId = receiptRef.id
  const partyName = String(input.loan.partyName || '').trim() || 'Reseller'
  const partyPhone = String(input.loan.partyPhone || '').trim()

  const withWarranty = await planWarranty(
    tx,
    actor.store,
    input.units.map((snap) => String(snap.data()?.folderId || ''))
  )

  const stamps = new Map<string, Record<string, unknown>>()
  const items = input.units.map((snap) => {
    const item = { id: snap.id, ...snap.data() } as InventoryItem
    const listPrice = roundMoney(saleUnitPrice(item))
    const price = input.prices.get(snap.id) ?? listPrice
    const changed = Math.abs(price - listPrice) >= 0.005
    stamps.set(
      snap.id,
      soldPriceStamp({
        soldPrice: price,
        receiptId,
        ...(changed && {
          listPrice,
          changedBy: actor.uid,
          changedByName: actor.displayName,
        }),
      })
    )
    const serialNo =
      getInventoryItemField(item, 'serialNo') ||
      getInventoryItemField(item, 'serialNumber') ||
      getInventoryItemField(item, 'serial')
    const unitCost = resolveItemUnitCost(item)
    const line = {
      itemId: snap.id,
      folderId: String(item.folderId || ''),
      quantity: 1,
      price,
      itemName: getInventoryItemDisplayName(item) || 'Product',
      ...(unitCost !== undefined && { unitCost }),
      ...(serialNo && { serialNo }),
      ...(getInventoryItemField(item, 'brand') && { brand: getInventoryItemField(item, 'brand') }),
      ...(getInventoryItemField(item, 'model') && { model: getInventoryItemField(item, 'model') }),
      productDetails: getReceiptProductDetails(item),
      ...(changed && {
        priceChanged: true,
        listPrice,
        priceChangedBy: actor.uid,
        priceChangedByName: actor.displayName,
      }),
    }
    return withWarranty(line, item)
  })
  const total = roundMoney(items.reduce((sum, l) => sum + l.price, 0))
  const folderIds = [...new Set(items.map((l) => l.folderId).filter(Boolean))]
  const receiptNumber = receiptNumberFor(receiptId)
  const receipt = {
    receiptNumber,
    customerName: partyName,
    customerEmail: '',
    ...(partyPhone && { customerPhone: partyPhone }),
    date: input.date ?? Timestamp.now(),
    items,
    ...receiptSerialKeys(items),
    itemsCount: items.length,
    total,
    paymentMethod: input.paymentMethod,
    status: 'completed',
    notes: `Sold by ${partyName} (stock loan)`,
    hasSerialNumbers: true,
    folderId: folderIds[0] || '',
    folderIds,
    itemIds: items.map((l) => l.itemId),
    storeId: actor.storeId,
    storeBranchName: String(storeData.name || 'Store'),
    storeLogoUrl: String(storeData.logoUrl || ''),
    createdByUserName: actor.displayName,
    createdBy: actor.ownerId,
    actualCreator: actor.uid,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
    source: 'stock_loan',
    sellerLoanOutId: input.loanId,
  }
  return {
    receiptId,
    receiptNumber,
    total,
    stamps,
    apply: (t) => t.create(receiptRef, receipt),
  }
}

/**
 * Moves a loan through its workflow (see utils/stock-loan-policy.ts):
 *  - approve: the reserved items go out to the borrower.
 *  - reject / cancel: the reservation is released and the items are back in stock.
 *  - return: the borrower brought the items back.
 *  - mark_sold: the borrower sold them, so they leave stock and a sale is recorded for them (the
 *    borrower as customer), so it shows on the Sales page and in reports.
 * The decision is taken on the loan as read inside the transaction, so concurrent approvers
 * cannot both succeed.
 */
export async function runStockLoanAction(
  db: Firestore,
  actor: StoreActor,
  input: Record<string, unknown>,
  actionRaw: unknown
) {
  requireStockLoans(actor)
  if (!isStockLoanAction(actionRaw)) bad('Unknown stock loan action')
  const action: StockLoanAction = actionRaw
  const loanId = assertId(input.loanId, 'loanId')
  const reason = normalizeReason(input.reason)
  const loanRef = actor.store.collection('sellerLoanOuts').doc(loanId)

  const outcome = await db.runTransaction(async (tx) => {
    const loanSnap = await tx.get(loanRef)
    const loan = loanSnap.data()
    if (!loan) throw createError({ statusCode: 404, message: 'Loan not found' })
    const createdBy = String(loan.createdBy || '')
    const decision = decideStockLoanAction(
      { status: normalizeStockLoanStatus(loan.status), createdBy },
      action,
      toStockLoanActor(actor),
      reason
    )
    enforce(decision)

    const lines = (Array.isArray(loan.lines) ? loan.lines : []) as Array<{
      inventoryItemId: string
    }>
    if (action === 'mark_sold' && lines.length === 0)
      conflict('This loan has no items to mark sold')
    const ids = lines.map((l) => l.inventoryItemId).filter((id) => /^[\w-]{1,128}$/.test(id))
    const snaps = ids.length
      ? await tx.getAll(...ids.map((id) => actor.store.collection('inventoryItems').doc(id)))
      : []

    // Mark sold records a sale for the units still on this loan (one sold at the till left it).
    const sale =
      action === 'mark_sold'
        ? await planStockLoanSale(tx, actor, {
            loanId,
            loan,
            units: snaps.filter((s) => s.exists && s.data()?.sellerLoanOutId === loanId),
            prices: parseLoanSalePrices(input.prices),
            paymentMethod:
              (typeof input.paymentMethod === 'string' &&
                input.paymentMethod.trim().slice(0, 40)) ||
              'Cash',
          })
        : null

    const now = FieldValue.serverTimestamp()
    const stamp: Record<StockLoanAction, Record<string, unknown>> = {
      // Names are saved with each decision so the loan says who approved it, even after renames.
      approve: { approvedAt: now, approvedBy: actor.uid, approvedByName: actor.displayName },
      reject: {
        rejectedAt: now,
        rejectedBy: actor.uid,
        rejectedByName: actor.displayName,
        rejectionReason: reason,
      },
      cancel: { cancelledAt: now, closedBy: actor.uid },
      return: { returnedAt: now, closedBy: actor.uid },
      mark_sold: {
        soldAt: now,
        closedBy: actor.uid,
        ...(sale && { soldReceiptId: sale.receiptId, soldReceiptNumber: sale.receiptNumber }),
      },
    }
    tx.update(loanRef, { status: decision.to, ...stamp[action], updatedAt: now })
    sale?.apply(tx)

    for (const snap of snaps) {
      // Only rows still on this loan: a row sold at the till already left it.
      if (!snap.exists || snap.data()?.sellerLoanOutId !== loanId) continue
      const itemUpdate =
        action === 'approve'
          ? { sellerLoanPending: FieldValue.delete(), sellerLoanOutAt: now }
          : {
              ...clearLoan,
              ...(action === 'mark_sold' && { dateOut: now, ...sale?.stamps.get(snap.id) }),
            }
      tx.update(snap.ref, { ...itemUpdate, updatedAt: now })
    }
    if (planHasFeature(actor.plan, 'activity_logs')) {
      logSaleActivity(tx, actor, {
        action: 'updated',
        entityType: 'items_batch',
        entityId: loanId,
        entityName: `${ACTIVITY_TEXT[action](String(loan.partyName || 'borrower'), lines.length)}${
          sale ? `; recorded as sale ${sale.receiptNumber}` : ''
        }`,
        details: stockLoanActivityDetails(
          loan as Record<string, unknown>,
          String(decision.to ?? loan.status ?? '').replace(/_/g, ' ')
        ),
      })
    }
    return {
      status: decision.to,
      receiptId: sale?.receiptId,
      receiptNumber: sale?.receiptNumber,
      partyName: String(loan.partyName || 'the borrower'),
      itemCount: lines.length,
      createdBy,
    }
  })

  if (action === 'approve' || action === 'reject') {
    await notifyStockLoanChange(db, actor, {
      loanId,
      event: action === 'approve' ? 'approved' : 'rejected',
      partyName: outcome.partyName,
      itemCount: outcome.itemCount,
      createdBy: outcome.createdBy,
      reason,
    })
  }
  return {
    status: outcome.status,
    ...(outcome.receiptId && {
      receiptId: outcome.receiptId,
      receiptNumber: outcome.receiptNumber,
    }),
  }
}

/** Closes an active loan; kept for the return and mark-sold routes. */
export async function closeStockLoan(
  db: Firestore,
  actor: StoreActor,
  input: Record<string, unknown>,
  outcome: 'returned' | 'sold'
) {
  return runStockLoanAction(db, actor, input, outcome === 'returned' ? 'return' : 'mark_sold')
}

/**
 * Undoes "mark sold" on a stock loan, when it was pressed by mistake. The units go back to being
 * out with the borrower (the loan is active again), so they still can't be sold or lent here
 * until they come back. Units that have since been sold at the till, lent again or put on hold
 * stop it: those moved on and need sorting out by hand. Same permission as withdrawing a sale.
 */
export async function undoStockLoanSold(
  db: Firestore,
  actor: StoreActor,
  input: Record<string, unknown>
): Promise<{ status: 'active'; restored: number }> {
  requireStockLoans(actor)
  if (!actor.isOwner && actor.permissions.receipts.withdraw !== true) {
    forbid('You don’t have permission to undo this.')
  }
  const loanId = assertId(input.loanId, 'loanId')
  const reason = normalizeReason(input.reason)
  if (!reason || reason.length < 3) bad('Say why this is being undone')
  const loanRef = actor.store.collection('sellerLoanOuts').doc(loanId)

  const outcome = await db.runTransaction(async (tx) => {
    const loanSnap = await tx.get(loanRef)
    const loan = loanSnap.data()
    if (!loan) throw createError({ statusCode: 404, message: 'Loan not found' })
    if (normalizeStockLoanStatus(loan.status) !== 'sold') {
      conflict('Only a loan marked sold can be undone.')
    }
    const lines = (Array.isArray(loan.lines) ? loan.lines : []) as Array<{
      inventoryItemId: string
      itemSummary?: string
    }>
    const ids = lines.map((l) => l.inventoryItemId).filter((id) => /^[\w-]{1,128}$/.test(id))
    const snaps = ids.length
      ? await tx.getAll(...ids.map((id) => actor.store.collection('inventoryItems').doc(id)))
      : []
    // The sale "mark sold" recorded (loans marked sold before that have none).
    const saleId = typeof loan.soldReceiptId === 'string' ? loan.soldReceiptId : ''
    const saleRef = /^[\w-]{1,128}$/.test(saleId)
      ? actor.store.collection('receipts').doc(saleId)
      : null
    const saleSnap = saleRef ? await tx.get(saleRef) : null
    const sale = saleSnap?.exists ? saleSnap.data() ?? {} : null
    if (sale) {
      const number = String(sale.receiptNumber || saleId)
      if (sale.status !== 'completed' || (Number(sale.refundedAmount) || 0) > 0) {
        conflict(
          `Sale ${number} for this loan was refunded or withdrawn since. Sort it out from Sales instead.`
        )
      }
    }

    for (const snap of snaps) {
      const name = lines.find((l) => l.inventoryItemId === snap.id)?.itemSummary || 'A product'
      if (!snap.exists) conflict(`${name} was deleted from Inventory since. Restore it first.`)
      const d = snap.data() ?? {}
      // Its own sale is fine (it is withdrawn below); any other sale means it moved on
      if (d.soldReceiptId && d.soldReceiptId !== saleId) {
        conflict(`${name} has since been sold at the till.`)
      }
      if (d.sellerLoanOutId) conflict(`${name} is out on another loan.`)
      if (d.pendingSaleReceiptId) conflict(`${name} is held on an order.`)
      if (d.inspectionHoldId) conflict(`${name} is waiting for inspection.`)
    }

    const now = FieldValue.serverTimestamp()
    tx.update(loanRef, {
      status: 'active',
      soldAt: FieldValue.delete(),
      soldReceiptId: FieldValue.delete(),
      soldReceiptNumber: FieldValue.delete(),
      soldSaleSkipped: FieldValue.delete(),
      ...(sale && { soldUndoneReceiptId: saleId }),
      soldUndoneAt: now,
      soldUndoneBy: actor.uid,
      soldUndoneByName: actor.displayName,
      soldUndoneReason: reason,
      updatedAt: now,
    })
    for (const snap of snaps) {
      tx.update(snap.ref, {
        dateOut: FieldValue.delete(),
        ...clearSoldPriceStamp(),
        sellerLoanOutId: loanId,
        sellerLoanPartyName: String(loan.partyName || ''),
        sellerLoanPartyPhone: String(loan.partyPhone || ''),
        sellerLoanOutAt: now,
        updatedAt: now,
      })
    }
    // The sale leaves every report the way a withdrawn sale does, and says why.
    if (saleRef && sale) {
      tx.update(saleRef, {
        status: 'cancelled',
        withdrawn: true,
        withdrawnAt: Timestamp.now(),
        withdrawnBy: actor.uid,
        withdrawnByName: actor.displayName,
        withdrawReason: `Stock loan sale undone (marked sold by mistake): ${reason}`,
        updatedAt: now,
      })
    }
    if (planHasFeature(actor.plan, 'activity_logs')) {
      logSaleActivity(tx, actor, {
        action: 'updated',
        entityType: 'items_batch',
        entityId: loanId,
        entityName: `Undid "sold" on stock loan to ${String(loan.partyName || 'borrower')} (${
          snaps.length
        } item(s) back on loan): ${reason}`,
        details: stockLoanActivityDetails(loan as Record<string, unknown>, 'On loan again'),
      })
    }
    return { restored: snaps.length, partyName: String(loan.partyName || 'the borrower') }
  })

  await notifyStore(actor.store, {
    ownerId: actor.ownerId,
    actorUid: actor.uid,
    type: 'receipt_edited',
    title: 'Stock loan sale undone',
    message: `${actor.displayName} undid "sold" on the loan to ${outcome.partyName}: ${reason}`,
    metadata: { loanId },
  })
  return { status: 'active', restored: outcome.restored }
}

/**
 * Records the sale for a loan marked sold before "mark sold" recorded one, so those units show
 * on the Sales page too. Dated when the loan was marked sold. Only units still sold through this
 * loan are included: one since sold at the till, or lent out again, is left out.
 */
export async function recordStockLoanSale(
  db: Firestore,
  actor: StoreActor,
  input: Record<string, unknown>
): Promise<{ receiptId: string; receiptNumber: string }> {
  requireStockLoans(actor)
  if (!toStockLoanActor(actor).canMarkSold) {
    forbid('Only the owner or a manager can record sales for loaned stock.')
  }
  const loanId = assertId(input.loanId, 'loanId')
  const prices = parseLoanSalePrices(input.prices)
  const paymentMethod =
    (typeof input.paymentMethod === 'string' && input.paymentMethod.trim().slice(0, 40)) || 'Cash'
  const loanRef = actor.store.collection('sellerLoanOuts').doc(loanId)

  const outcome = await db.runTransaction(async (tx) => {
    const loanSnap = await tx.get(loanRef)
    const loan = loanSnap.data()
    if (!loan) throw createError({ statusCode: 404, message: 'Loan not found' })
    if (normalizeStockLoanStatus(loan.status) !== 'sold') {
      conflict('Only a loan marked sold can be recorded as a sale.')
    }
    if (loan.soldReceiptId) conflict('This loan is already recorded as a sale.')
    const lines = (Array.isArray(loan.lines) ? loan.lines : []) as Array<{
      inventoryItemId: string
    }>
    const ids = lines.map((l) => l.inventoryItemId).filter((id) => /^[\w-]{1,128}$/.test(id))
    const snaps = ids.length
      ? await tx.getAll(...ids.map((id) => actor.store.collection('inventoryItems').doc(id)))
      : []
    const units = snaps.filter((snap) => {
      const d = snap.data()
      return snap.exists && d?.dateOut && !d.soldReceiptId && !d.sellerLoanOutId
    })
    if (units.length === 0) {
      conflict(
        'None of these units are still sold through this loan, so there is nothing to record.'
      )
    }
    const soldAt = loan.soldAt instanceof Timestamp ? loan.soldAt : undefined
    const sale = await planStockLoanSale(tx, actor, {
      loanId,
      loan,
      units,
      prices,
      paymentMethod,
      date: soldAt,
    })
    if (!sale) conflict('There is nothing to record.')

    const now = FieldValue.serverTimestamp()
    sale.apply(tx)
    tx.update(loanRef, {
      soldReceiptId: sale.receiptId,
      soldReceiptNumber: sale.receiptNumber,
      updatedAt: now,
    })
    for (const snap of units) {
      tx.update(snap.ref, { ...sale.stamps.get(snap.id), updatedAt: now })
    }
    if (planHasFeature(actor.plan, 'activity_logs')) {
      logSaleActivity(tx, actor, {
        action: 'updated',
        entityType: 'items_batch',
        entityId: loanId,
        entityName: `Stock loan (${String(loan.partyName || 'borrower')}): recorded as sale ${
          sale.receiptNumber
        }`,
        details: stockLoanActivityDetails(loan as Record<string, unknown>, 'sold'),
      })
    }
    return { receiptId: sale.receiptId, receiptNumber: sale.receiptNumber }
  })
  return outcome
}

/**
 * Records the missing sale for every loan of this store marked sold before "mark sold" recorded
 * one, so they all show on the Sales page without anyone having to ask. Runs quietly: a viewer who
 * can't mark loans sold, or a store without stock loans, records nothing; a loan that can't be
 * recorded (its units moved on since) is skipped.
 */
export async function recordMissingStockLoanSales(
  db: Firestore,
  actor: StoreActor
): Promise<{ recorded: number }> {
  if (!planHasFeature(actor.plan, 'seller_loans') || !toStockLoanActor(actor).canMarkSold) {
    return { recorded: 0 }
  }
  const sold = await actor.store
    .collection('sellerLoanOuts')
    .where('status', '==', 'sold')
    .limit(200)
    .get()
  let recorded = 0
  for (const doc of sold.docs) {
    const loan = doc.data()
    // Already recorded, or "nothing to record" was settled for it before.
    if (loan.soldReceiptId || loan.soldSaleSkipped) continue
    try {
      await recordStockLoanSale(db, actor, { loanId: doc.id })
      recorded += 1
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode
      if (status !== 409) throw error
      // Its units were sold at the till or lent again since: don't try it on every visit.
      await doc.ref.update({ soldSaleSkipped: true }).catch(() => undefined)
    }
  }
  return { recorded }
}
