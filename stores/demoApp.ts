import { defineStore } from 'pinia'
import type { Receipt } from '~/stores/receipts'
import type {
  DemoCustomer,
  DemoItem,
  DemoReceipt,
  DemoReceiptLine,
  DemoState,
  DemoStoreRecord,
} from '~/types/demo'
import { DEMO_STORAGE_KEY, getStoredDemoVariant, type DemoVariant } from '~/utils/demo-mode'
import { sanitizeDemoDisplayDashes } from '~/utils/demo-display-text'
import { createDemoSeedState, demoId, nextDemoReceiptNumber } from '~/utils/demo-seed'
import { normalizeEntityName } from '~/utils/capitalize-text'
import { roundMoney } from '~/utils/receipt-balance'
import { splitRefundLines } from '~/utils/receipt-refunds'

function normalizeDemoState(state: DemoState): DemoState {
  for (const store of state.stores) {
    store.name = sanitizeDemoDisplayDashes(store.name)
    if (store.address) {
      store.address = sanitizeDemoDisplayDashes(store.address)
    }
  }
  state.version = 9
  for (const store of state.stores) {
    for (const folder of store.folders) {
      if (folder.parentId === undefined) {
        folder.parentId = null
      }
      const hasChildren = store.folders.some((entry) => entry.parentId === folder.id)
      if (hasChildren) {
        folder.usesSubcategories = true
      } else if (folder.usesSubcategories === undefined) {
        folder.usesSubcategories = false
      }
    }
  }
  return state
}

function isValidDemoState(value: unknown): value is DemoState {
  const state = value as DemoState
  return (
    (state?.version === 2 ||
      state?.version === 3 ||
      state?.version === 4 ||
      state?.version === 5 ||
      state?.version === 6 ||
      state?.version === 7 ||
      state?.version === 8 ||
      state?.version === 9) &&
    Array.isArray(state.stores) &&
    state.stores.length > 0
  )
}

/** The variant this browser chose; the full demo when none was chosen yet. */
function wantedVariant(): DemoVariant {
  return getStoredDemoVariant() ?? 'full'
}

function loadState(): DemoState {
  const variant = wantedVariant()
  if (!import.meta.client) return createDemoSeedState(variant)
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY)
    if (!raw) return createDemoSeedState(variant)
    const parsed = JSON.parse(raw) as DemoState
    // A saved demo from the other variant starts over; the same variant keeps the visitor's work
    if (!isValidDemoState(parsed) || parsed.version < 9 || (parsed.variant ?? 'full') !== variant) {
      const fresh = createDemoSeedState(variant)
      saveState(fresh)
      return fresh
    }
    const namesBefore = parsed.stores.map((s) => s.name).join('\0')
    const state = normalizeDemoState(parsed)
    const namesAfter = state.stores.map((s) => s.name).join('\0')
    if (parsed.version < 9 || namesBefore !== namesAfter) {
      saveState(state)
    }
    return state
  } catch {
    return createDemoSeedState(variant)
  }
}

function saveState(state: DemoState) {
  if (!import.meta.client) return
  localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(state))
}

function resolveCurrentStore(state: DemoState): DemoStoreRecord {
  return state.stores.find((s) => s.id === state.currentStoreId) ?? state.stores[0]!
}

export const useDemoAppStore = defineStore('demoApp', {
  state: () => ({
    hydrated: false,
    state: createDemoSeedState() as DemoState,
  }),

  getters: {
    currentStore(): DemoStoreRecord {
      return resolveCurrentStore(this.state)
    },

    folders(): DemoStoreRecord['folders'] {
      return this.currentStore.folders
    },
    items(): DemoItem[] {
      return this.currentStore.items
    },
    customers(): DemoStoreRecord['customers'] {
      return this.currentStore.customers
    },
    receipts(): DemoReceipt[] {
      return this.currentStore.receipts
    },
    storeName(): string {
      return this.currentStore.name
    },
    currencySymbol(): string {
      return this.state.currencySymbol
    },
    allReceipts(): DemoReceipt[] {
      return this.state.stores.flatMap((store) => store.receipts)
    },

    availableItems(): DemoItem[] {
      return this.currentStore.items.filter((i) => i.quantity - i.sold > 0)
    },

    completedReceipts(): DemoReceipt[] {
      return this.currentStore.receipts.filter((r) => r.status === 'completed')
    },

    todaySales(): number {
      const today = new Date().toDateString()
      return this.completedReceipts
        .filter((r) => new Date(r.date).toDateString() === today)
        .reduce((sum, r) => sum + r.total, 0)
    },

    monthSales(): number {
      const now = new Date()
      return this.completedReceipts
        .filter((r) => {
          const d = new Date(r.date)
          return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
        })
        .reduce((sum, r) => sum + r.total, 0)
    },

    totalStockValue(): number {
      return this.currentStore.items.reduce(
        (sum, i) => sum + Math.max(0, i.quantity - i.sold) * i.price,
        0
      )
    },

    lowStockItems(): DemoItem[] {
      return this.currentStore.items.filter((i) => {
        const left = i.quantity - i.sold
        return left > 0 && left <= 3
      })
    },
  },

  actions: {
    hydrate() {
      if (this.hydrated && import.meta.client) return
      this.state = loadState()
      this.hydrated = true
    },

    persist() {
      saveState(this.state)
    },

    reset() {
      this.state = createDemoSeedState(wantedVariant())
      this.persist()
    },

    /** Load the saved demo again, e.g. after the variant changed. */
    reload() {
      this.state = loadState()
      this.hydrated = import.meta.client
    },

    setCurrentStore(storeId: string) {
      if (!this.state.stores.some((s) => s.id === storeId)) {
        throw new Error('Store not found')
      }
      this.state.currentStoreId = storeId
      this.persist()
    },

    addStore(payload: { name: string; address?: string; phone?: string }) {
      const id = demoId('store')
      const record: DemoStoreRecord = {
        id,
        name: normalizeEntityName(payload.name) || payload.name.trim() || 'New branch',
        address: payload.address?.trim() || '',
        folders: [],
        items: [],
        customers: [],
        receipts: [],
      }
      this.state.stores.push(record)
      this.persist()
      return id
    },

    updateStoreRecord(storeId: string, updates: { name?: string; address?: string }) {
      const store = this.getStore(storeId)
      if (!store) throw new Error('Store not found')
      if (updates.name !== undefined) {
        store.name = normalizeEntityName(updates.name) || updates.name.trim() || store.name
      }
      if (updates.address !== undefined) {
        store.address = updates.address.trim()
      }
      this.persist()
    },

    removeStoreRecord(storeId: string) {
      if (this.state.stores.length <= 1) {
        throw new Error('Keep at least one branch in the demo.')
      }
      this.state.stores = this.state.stores.filter((s) => s.id !== storeId)
      if (this.state.currentStoreId === storeId) {
        this.state.currentStoreId = this.state.stores[0]!.id
      }
      this.persist()
    },

    getStore(storeId: string) {
      return this.state.stores.find((s) => s.id === storeId)
    },

    itemsInFolder(folderId: string) {
      return this.currentStore.items.filter((i) => i.folderId === folderId)
    },

    stockLeft(item: DemoItem) {
      return Math.max(0, item.quantity - item.sold)
    },

    findOrCreateCustomer(name: string, phone?: string) {
      const trimmed = normalizeEntityName(name) || name.trim() || 'Walk-in Customer'
      const existing = this.currentStore.customers.find(
        (c) => c.name.toLowerCase() === trimmed.toLowerCase() && (!phone || c.phone === phone)
      )
      if (existing) return existing
      const customer: DemoCustomer = {
        id: demoId('cust'),
        storeId: this.state.currentStoreId,
        name: trimmed,
        phone: phone?.trim() || undefined,
        totalOrders: 0,
        totalSpent: 0,
      }
      this.currentStore.customers.push(customer)
      return customer
    },

    addFolder(payload: {
      name: string
      parentId?: string | null
      usesSubcategories?: boolean
      type?: string
    }) {
      const parentId = payload.parentId?.trim() ? payload.parentId.trim() : null
      if (parentId) {
        const parent = this.currentStore.folders.find((f) => f.id === parentId)
        if (!parent) throw new Error('Parent category not found.')
        if (parent.parentId) {
          throw new Error(
            'Subcategories cannot be nested further. Choose a top-level category as parent.'
          )
        }
        const itemsInParent = this.currentStore.items.filter((i) => i.folderId === parentId)
        if (itemsInParent.length > 0) {
          throw new Error(
            'This category already has products. Move or delete them before adding subcategories.'
          )
        }
      }

      const folder = {
        id: demoId('folder'),
        name: normalizeEntityName(payload.name) || payload.name.trim() || 'New Folder',
        storeId: this.state.currentStoreId,
        parentId,
        ...(payload.usesSubcategories === true && !parentId ? { usesSubcategories: true } : {}),
        ...(payload.type ? { type: payload.type } : {}),
      }
      this.currentStore.folders.push(folder)
      this.persist()
      return folder.id
    },

    /**
     * A held customer return was inspected. Its units are still counted as sold here: back on
     * sale releases them; to the supplier removes them from stock for good.
     */
    decideHeldUnits(itemId: string, units: number, action: 'restock' | 'supplier') {
      const item = this.currentStore.items.find((i) => i.id === itemId)
      if (!item) throw new Error('Item not found')
      const n = Math.min(units, item.sold)
      item.sold -= n
      if (action === 'supplier') item.quantity = Math.max(item.sold, item.quantity - n)
      this.persist()
    },

    /** Units back from a supplier (repaired or replaced). Ignored if the product is gone. */
    addStock(itemId: string, units: number) {
      const item = this.currentStore.items.find((i) => i.id === itemId)
      if (!item) return
      item.quantity += units
      this.persist()
    },

    /** Takes units out of stock for good (a supplier return). Never below what has been sold. */
    removeStock(itemId: string, units: number) {
      const item = this.currentStore.items.find((i) => i.id === itemId)
      if (!item) throw new Error('Item not found')
      const left = item.quantity - item.sold
      if (units > left) throw new Error(`Only ${left} of ${item.name} in stock`)
      item.quantity -= units
      this.persist()
    },

    deleteInventoryItem(itemId: string) {
      const idx = this.currentStore.items.findIndex((i) => i.id === itemId)
      if (idx >= 0) {
        this.currentStore.items.splice(idx, 1)
        this.persist()
      }
    },

    deleteFolder(folderId: string) {
      const childIds = this.currentStore.folders
        .filter((f) => f.parentId === folderId)
        .map((f) => f.id)
      for (const childId of childIds) {
        this.deleteFolder(childId)
      }
      this.currentStore.folders = this.currentStore.folders.filter((f) => f.id !== folderId)
      this.currentStore.items = this.currentStore.items.filter((i) => i.folderId !== folderId)
      this.persist()
    },

    addInventoryItem(payload: {
      folderId: string
      name: string
      price: number
      quantity: number
      sku?: string
      unitCost?: number
      swapIn?: boolean
    }) {
      const item: DemoItem = {
        id: demoId('item'),
        folderId: payload.folderId,
        storeId: this.state.currentStoreId,
        name: normalizeEntityName(payload.name) || payload.name.trim(),
        price: Math.max(0, payload.price),
        quantity: Math.max(0, Math.floor(payload.quantity)),
        sold: 0,
        sku: payload.sku?.trim() || undefined,
        ...(payload.unitCost !== undefined && { unitCost: payload.unitCost }),
        ...(payload.swapIn && { swapIn: true }),
      }
      this.currentStore.items.push(item)
      this.persist()
      return item
    },

    completeSale(payload: {
      lines: DemoReceiptLine[]
      customerName: string
      customerPhone?: string
      paymentMethod: string
      folderId: string
    }) {
      if (!payload.lines.length) {
        throw new Error('Add at least one item to the sale.')
      }

      for (const line of payload.lines) {
        const item = this.currentStore.items.find((i) => i.id === line.itemId)
        if (!item) throw new Error('An item in the cart is no longer available.')
        const left = item.quantity - item.sold
        if (line.quantity > left) {
          throw new Error(`Not enough stock for ${item.name}. Only ${left} left.`)
        }
      }

      const total = payload.lines.reduce((sum, l) => sum + l.price * l.quantity, 0)
      const customer = this.findOrCreateCustomer(payload.customerName, payload.customerPhone)
      customer.totalOrders += 1
      customer.totalSpent += total

      for (const line of payload.lines) {
        const item = this.currentStore.items.find((i) => i.id === line.itemId)!
        item.sold += line.quantity
      }

      const receipt: DemoReceipt = {
        id: demoId('rcpt'),
        storeId: this.state.currentStoreId,
        receiptNumber: nextDemoReceiptNumber(this.allReceipts),
        customerName: customer.name,
        customerPhone: customer.phone,
        date: new Date().toISOString(),
        items: payload.lines.map((l) => ({ ...l })),
        total,
        paymentMethod: payload.paymentMethod,
        status: 'completed',
        folderId: payload.folderId,
      }
      this.currentStore.receipts.unshift(receipt)
      this.persist()
      return receipt
    },

    /**
     * Demo balance payment: same checks as the server (amount above zero, no more than what is
     * owed), then the sale completes once nothing is left. Stock was already counted as sold.
     */
    recordBalancePayment(receiptId: string, amount: number, method: string) {
      const receipt = this.allReceipts.find((r) => r.id === receiptId)
      if (!receipt) throw new Error('Receipt not found')
      if (receipt.status !== 'balance_due') throw new Error('This sale has no balance to pay.')
      const owed = roundMoney(receipt.balanceDue ?? receipt.total - (receipt.amountPaid ?? 0))
      const paid = roundMoney(amount)
      if (!(paid > 0)) throw new Error('Payment amount must be greater than zero')
      if (paid > owed) throw new Error('Payment is more than the balance due.')
      receipt.amountPaid = roundMoney((receipt.amountPaid ?? 0) + paid)
      receipt.balanceDue = roundMoney(owed - paid)
      receipt.payments = [
        ...(receipt.payments ?? []),
        { amount: paid, method, paidAt: new Date().toISOString() },
      ]
      const completed = receipt.balanceDue <= 0
      if (completed) {
        receipt.status = 'completed'
        receipt.paymentMethod = method
      }
      this.persist()
      return { amountPaid: receipt.amountPaid, balanceDue: receipt.balanceDue, completed }
    },

    importDashboardReceipt(
      receiptData: Omit<Receipt, 'id' | 'createdAt' | 'updatedAt' | 'createdBy'>
    ) {
      const receipt: DemoReceipt = {
        id: demoId('rcpt'),
        storeId: receiptData.storeId || this.state.currentStoreId,
        receiptNumber: receiptData.receiptNumber,
        customerName:
          normalizeEntityName(receiptData.customerName) || receiptData.customerName.trim(),
        customerPhone: receiptData.customerPhone,
        date: new Date(receiptData.date || Date.now()).toISOString(),
        items: receiptData.items.map((line) => ({
          itemId: line.itemId,
          itemName: line.itemName,
          quantity: line.quantity,
          price: line.price,
        })),
        total: receiptData.total,
        paymentMethod: receiptData.paymentMethod,
        status: receiptData.status === 'refunded' ? 'refunded' : 'completed',
        folderId: receiptData.folderId,
      }
      const store = this.getStore(receipt.storeId) ?? this.currentStore
      store.receipts.unshift(receipt)
      this.persist()
      return receipt.id
    },

    applySaleLines(lines: { itemId: string; quantitySold: number }[]) {
      for (const line of lines) {
        const item = this.state.stores.flatMap((s) => s.items).find((i) => i.id === line.itemId)
        if (!item) throw new Error(`Item not found: ${line.itemId}`)
        const left = item.quantity - item.sold
        if (line.quantitySold > left) {
          throw new Error(`Insufficient stock for ${item.name}`)
        }
        item.sold += line.quantitySold
      }
      this.persist()
    },

    syncCustomerFromReceipt(
      receiptId: string,
      receiptData: {
        customerName: string
        customerEmail?: string
        customerPhone?: string
        total: number
      }
    ) {
      const customer = this.findOrCreateCustomer(
        receiptData.customerName,
        receiptData.customerPhone
      )
      customer.totalOrders += 1
      customer.totalSpent += receiptData.total
      if (receiptData.customerEmail) customer.email = receiptData.customerEmail
      this.persist()
      return customer.id
    },

    /**
     * Partial refund: the chosen units go back on sale (except `heldItemIds`), the sale keeps the
     * rest with its total lowered by `amount`. Same result as the server's partial refund.
     */
    partlyRefundReceipt(
      receiptId: string,
      input: {
        picks: ReadonlyArray<{ index: number; quantity: number }>
        amount: number
        method: string
        reason: string
        heldItemIds?: readonly string[]
      }
    ) {
      const receipt = this.currentStore.receipts.find((r) => r.id === receiptId)
      if (!receipt || receipt.status !== 'completed') return
      const { returned, remaining } = splitRefundLines(receipt.items, input.picks)
      if (returned.length === 0) return
      const held = new Set(input.heldItemIds ?? [])
      for (const line of returned) {
        if (held.has(line.itemId)) continue
        const item = this.currentStore.items.find((i) => i.id === line.itemId)
        if (item) item.sold = Math.max(0, item.sold - line.quantity)
      }
      const at = new Date().toISOString()
      const amount = roundMoney(input.amount)
      receipt.items = remaining
      receipt.total = roundMoney(Math.max(0, receipt.total - amount))
      if (typeof receipt.amountPaid === 'number') {
        receipt.amountPaid = roundMoney(Math.max(0, receipt.amountPaid - amount))
      }
      receipt.refundedItems = [
        ...(receipt.refundedItems ?? []),
        ...returned.map((l) => ({
          ...l,
          refundedAt: at,
          ...(input.reason && { refundReason: input.reason }),
        })),
      ]
      receipt.refunds = [
        ...(receipt.refunds ?? []),
        {
          at,
          byName: 'you',
          amount,
          linesValue: roundMoney(returned.reduce((sum, l) => sum + l.price * l.quantity, 0)),
          method: input.method,
          ...(input.reason && { reason: input.reason }),
          items: returned.map((l) => ({ name: l.itemName, quantity: l.quantity })),
        },
      ]
      receipt.refundedAmount = roundMoney((receipt.refundedAmount ?? 0) + amount)
      const customer = this.currentStore.customers.find((c) => c.name === receipt.customerName)
      if (customer) customer.totalSpent = Math.max(0, customer.totalSpent - amount)
      this.persist()
    },

    /** Refund: lines go back on sale, except `heldItemIds`, which wait for inspection. */
    refundReceipt(receiptId: string, heldItemIds: readonly string[] = []) {
      const receipt = this.currentStore.receipts.find((r) => r.id === receiptId)
      if (!receipt || receipt.status === 'refunded') return

      const held = new Set(heldItemIds)
      for (const line of receipt.items) {
        if (held.has(line.itemId)) continue
        const item = this.currentStore.items.find((i) => i.id === line.itemId)
        if (item) item.sold = Math.max(0, item.sold - line.quantity)
      }

      const customer = this.currentStore.customers.find((c) => c.name === receipt.customerName)
      if (customer) {
        customer.totalOrders = Math.max(0, customer.totalOrders - 1)
        customer.totalSpent = Math.max(0, customer.totalSpent - receipt.total)
      }

      receipt.status = 'refunded'
      this.persist()
    },
  },
})
