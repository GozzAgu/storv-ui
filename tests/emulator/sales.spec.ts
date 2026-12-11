// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import { getFirestore, type Firestore } from 'firebase-admin/firestore'
import { resolveStoreActor } from '~/server/utils/sales/actor'
import { setApprovalPin, MAX_PIN_ATTEMPTS } from '~/server/utils/sales/approval-pin'
import {
  createSale,
  parseCreateSaleRequest,
  receiptNumberFor,
  MAX_OFFLINE_AGE_MS,
} from '~/server/utils/sales/create-sale'
import { recordRefusedOfflineSale } from '~/server/utils/sales/offline-refusal'
import { cancelBalanceDue, recordBalancePayment, refundSale } from '~/server/utils/sales/balance'
import { applyLedgerEntry } from '~/server/utils/sales/customer-ledger'
import {
  closeStockLoan,
  createStockLoan,
  runStockLoanAction,
} from '~/server/utils/sales/stock-loans'

const OWNER = 'owner1'
const STORE = 's1'
const RECEIPTS = { view: true, create: true, edit: false, delete: false, refund: false }
const NO_PRODUCTS = { view: true, create: false, edit: false, delete: false }

describe.skipIf(!process.env.FIRESTORE_EMULATOR_HOST)('server sales (emulator)', () => {
  let app: App
  let db: Firestore

  const store = () => db.collection('users').doc(OWNER).collection('stores').doc(STORE)
  const item = (id: string) => store().collection('inventoryItems').doc(id)
  const actor = (uid: string) => resolveStoreActor(db, uid, OWNER, STORE)
  const sale = (body: Record<string, unknown>) =>
    parseCreateSaleRequest({ saleId: randomUUID().replace(/-/g, ''), ...body })

  beforeAll(() => {
    app = initializeApp({ projectId: 'storv-ui-test-sales' }, `sales-${randomUUID()}`)
    db = getFirestore(app)
  })

  afterAll(async () => {
    await deleteApp(app)
  })

  beforeEach(async () => {
    await db.recursiveDelete(db.collection('users').doc(OWNER))
    await db.collection('users').doc(OWNER).set({
      uid: OWNER,
      role: 'superAdmin',
      name: 'Ada Owner',
      subscription: 'storvv_enterprise',
    })
    await store().set({ ownerId: OWNER, name: 'Ikeja' })
    const member = (uid: string, extra: Record<string, unknown>) =>
      store()
        .collection('members')
        .doc(uid)
        .set({ authUid: uid, status: 'active', ...extra })
    await member('cashier', { permissions: { products: NO_PRODUCTS, receipts: RECEIPTS } })
    await member('manager', {
      permissions: { products: NO_PRODUCTS, receipts: { ...RECEIPTS, edit: true, refund: true } },
    })
    // Branch admins: one the owner let approve stock loans, one they didn't.
    await member('loanAdmin', { admin: true, adminGrants: { stockLoanApprovals: true } })
    await member('plainAdmin', { admin: true, adminGrants: {} })
    await member('refunder', {
      permissions: { products: NO_PRODUCTS, receipts: { ...RECEIPTS, refund: true } },
    })
    await store()
      .collection('inventoryFolders')
      .doc('phones')
      .set({
        name: 'Phones',
        hasSerialNumbers: true,
        template: {
          fields: [
            { name: 'name', label: 'Product', type: 'text' },
            { name: 'serialNo', label: 'Serial', type: 'text' },
            { name: 'costPrice', label: 'Cost Price', type: 'currency' },
            { name: 'price', label: 'Unit Price', type: 'currency' },
          ],
        },
      })
    await store()
      .collection('inventoryFolders')
      .doc('cables')
      .set({
        name: 'Cables',
        template: {
          fields: [
            { name: 'name', type: 'text' },
            { name: 'quantity', type: 'number' },
          ],
        },
      })
    await item('iphone').set({
      folderId: 'phones',
      storeId: STORE,
      name: 'iPhone 15',
      serialNo: 'SN1',
      price: 900_000,
    })
    await item('usb').set({
      folderId: 'cables',
      storeId: STORE,
      name: 'USB-C',
      price: 5_000,
      quantity: 10,
    })
    await item('noprice').set({ folderId: 'cables', storeId: STORE, name: 'Mystery', quantity: 3 })
  })

  describe('createSale', () => {
    it('prices from inventory and moves the stock, whatever the client claims', async () => {
      const input = sale({
        lines: [
          { itemId: 'iphone', quantity: 1 },
          { itemId: 'usb', quantity: 3 },
        ],
        total: 1_000,
        payment: { method: 'Cash' },
      })
      const result = await createSale(db, await actor('cashier'), input)
      expect(result.receipt.total).toBe(915_000)
      expect(result.receipt.actualCreator).toBe('cashier')
      expect((await item('iphone').get()).data()?.dateOut).toBeTruthy()
      expect((await item('usb').get()).data()?.quantity).toBe(7)
    })

    it('sells at a price changed at checkout and records who changed it', async () => {
      const cashier = await actor('cashier')
      const result = await createSale(
        db,
        cashier,
        sale({ lines: [{ itemId: 'iphone', quantity: 1, unitPrice: 950_000 }] })
      )
      expect(result.receipt.total).toBe(950_000)
      expect((result.receipt.items as Array<Record<string, unknown>>)[0]).toMatchObject({
        price: 950_000,
        priceChanged: true,
        listPrice: 900_000,
        priceChangedBy: 'cashier',
      })
      const sold = (await item('iphone').get()).data()
      expect(sold).toMatchObject({
        price: 900_000,
        soldPrice: 950_000,
        listPriceAtSale: 900_000,
        priceChangedBy: 'cashier',
        soldReceiptId: result.receiptId,
      })
      expect(typeof sold?.priceChangedByName).toBe('string')

      // The Activity entry says exactly what happened.
      const logs = await store()
        .collection('activityLogs')
        .where('entityId', '==', result.receiptId)
        .get()
      const details = logs.docs[0]?.data().details
      expect(details.facts).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ label: 'Total', value: 950_000, money: true }),
          expect.objectContaining({ label: 'Prices changed', tone: 'warn' }),
        ])
      )
      expect(details.lines[0]).toMatchObject({
        name: 'iPhone 15',
        meta: expect.stringContaining('SN1'),
        qty: 1,
        amount: 950_000,
        was: 900_000,
      })
      expect(details.link.path).toBe(`/receipts?receipt=${result.receiptId}`)

      // A refund puts it back on sale at its Unit Price, with no trace of the old sale price.
      await refundSale(db, await actor('refunder'), {
        receiptId: result.receiptId,
        reason: 'Changed mind',
      })
      const back = (await item('iphone').get()).data()
      expect(back?.dateOut).toBeUndefined()
      expect(back?.soldPrice).toBeUndefined()
      expect(back?.priceChangedBy).toBeUndefined()
    })

    it('treats a lower checkout price like a discount for approval', async () => {
      const cashier = await actor('cashier')
      await expect(
        createSale(
          db,
          cashier,
          sale({ lines: [{ itemId: 'iphone', quantity: 1, unitPrice: 800_000 }] })
        )
      ).rejects.toMatchObject({ data: { code: 'APPROVAL_REQUIRED' } })
      const ok = await createSale(
        db,
        cashier,
        sale({ lines: [{ itemId: 'iphone', quantity: 1, unitPrice: 850_000 }] })
      )
      expect(ok.receipt.total).toBe(850_000)
    })

    it('keeps the inventory price when the checkout price matches it', async () => {
      const result = await createSale(
        db,
        await actor('cashier'),
        sale({ lines: [{ itemId: 'iphone', quantity: 1, unitPrice: 900_000 }] })
      )
      expect((result.receipt.items as Array<Record<string, unknown>>)[0]?.priceChanged).toBe(
        undefined
      )
      expect((await item('iphone').get()).data()).toMatchObject({ soldPrice: 900_000 })
      expect((await item('iphone').get()).data()?.listPriceAtSale).toBeUndefined()
    })

    it('stamps the changed price when a balance-due order is paid off', async () => {
      const cashier = await actor('cashier')
      const held = await createSale(
        db,
        cashier,
        sale({
          lines: [{ itemId: 'iphone', quantity: 1, unitPrice: 1_000_000 }],
          settlement: 'balance_due',
          deposit: 100_000,
        })
      )
      expect((await item('iphone').get()).data()?.soldPrice).toBeUndefined()
      await recordBalancePayment(db, cashier, {
        receiptId: held.receiptId,
        amount: 900_000,
        method: 'Cash',
      })
      expect((await item('iphone').get()).data()).toMatchObject({
        soldPrice: 1_000_000,
        listPriceAtSale: 900_000,
        priceChangedBy: 'cashier',
      })
    })

    it('refuses to sell the same serial twice', async () => {
      const cashier = await actor('cashier')
      await createSale(db, cashier, sale({ lines: [{ itemId: 'iphone', quantity: 1 }] }))
      await expect(
        createSale(db, cashier, sale({ lines: [{ itemId: 'iphone', quantity: 1 }] }))
      ).rejects.toMatchObject({ data: { code: 'ITEM_SOLD' } })
    })

    it('records an offline retry once', async () => {
      const cashier = await actor('cashier')
      const input = sale({ lines: [{ itemId: 'usb', quantity: 2 }] })
      const first = await createSale(db, cashier, input)
      const again = await createSale(db, cashier, input)
      expect(again.created).toBe(false)
      expect(again.receiptId).toBe(first.receiptId)
      expect((await item('usb').get()).data()?.quantity).toBe(8)
    })

    it('refuses unpriced items and short stock', async () => {
      const cashier = await actor('cashier')
      await expect(
        createSale(db, cashier, sale({ lines: [{ itemId: 'noprice', quantity: 1 }] }))
      ).rejects.toMatchObject({ data: { code: 'ITEM_NO_PRICE' } })
      await expect(
        createSale(db, cashier, sale({ lines: [{ itemId: 'usb', quantity: 11 }] }))
      ).rejects.toMatchObject({ data: { code: 'INSUFFICIENT_STOCK' } })
    })

    it('needs a manager PIN for a discount above 10%, and locks after repeated wrong PINs', async () => {
      const cashier = await actor('cashier')
      const discounted = () =>
        sale({
          lines: [{ itemId: 'usb', quantity: 1, discountAmount: 1_000 }],
          discountReason: 'Loyal customer',
        })
      await expect(createSale(db, cashier, discounted())).rejects.toMatchObject({
        data: { code: 'APPROVAL_REQUIRED' },
      })
      await setApprovalPin(db, OWNER, 'manager', '4826')
      const approved = await createSale(db, cashier, {
        ...discounted(),
        approval: { approverUid: 'manager', pin: '4826' },
      })
      expect(approved.receipt.total).toBe(4_000)
      expect(approved.receipt.approvedBy).toBe('manager')

      for (let i = 0; i < MAX_PIN_ATTEMPTS; i++) {
        await expect(
          createSale(db, cashier, {
            ...discounted(),
            approval: { approverUid: 'manager', pin: '1111' },
          })
        ).rejects.toMatchObject({ data: { code: 'APPROVAL_PIN_WRONG' } })
      }
      await expect(
        createSale(db, cashier, {
          ...discounted(),
          approval: { approverUid: 'manager', pin: '4826' },
        })
      ).rejects.toMatchObject({ data: { code: 'APPROVAL_PIN_LOCKED' } })
    })

    it('lets a manager give a big discount without a PIN, but not approve their own as a cashier', async () => {
      const manager = await actor('manager')
      const result = await createSale(
        db,
        manager,
        sale({
          lines: [{ itemId: 'usb', quantity: 1, discountAmount: 2_500 }],
          discountReason: 'Damaged box',
        })
      )
      expect(result.receipt.total).toBe(2_500)
      await setApprovalPin(db, OWNER, 'cashier', '7391').catch(() => undefined)
      await expect(
        createSale(db, await actor('cashier'), {
          ...sale({
            lines: [{ itemId: 'usb', quantity: 1, discountAmount: 2_500 }],
            discountReason: 'x',
          }),
          approval: { approverUid: 'cashier', pin: '7391' },
        })
      ).rejects.toMatchObject({ statusCode: 403 })
    })

    it('credits a trade-in from its cost price and creates the item, with no PIN from a cashier', async () => {
      const cashier = await actor('cashier')
      const tradeIn = () =>
        sale({
          lines: [{ itemId: 'iphone', quantity: 1 }],
          swapIn: {
            folderId: 'phones',
            fields: {
              name: 'iPhone 12',
              serialNo: 'OLD1',
              costPrice: 300_000,
              unitCost: 1,
              swapIn: false,
            },
          },
        })
      const result = await createSale(db, cashier, tradeIn())
      expect(result.receipt.approvedBy ?? null).toBeNull()
      expect(result.receipt.swapInCredit).toBe(300_000)
      expect(result.receipt.total).toBe(600_000)
      const swapped = (await item(result.swapInItemId!).get()).data()
      expect(swapped).toMatchObject({
        swapIn: true,
        unitCost: 300_000,
        swapInReceiptId: result.receiptId,
      })
      expect(swapped?.price).toBeUndefined()
      expect(result.unpricedSwapInName).toMatch(/phone 12/i)
    })

    it('credits a trade-in from a profit-tracking category’s "Cost price" (unitCost)', async () => {
      await store()
        .collection('inventoryFolders')
        .doc('buses')
        .set({
          name: 'Coach Buses',
          hasSerialNumbers: true,
          trackProfit: true,
          template: {
            fields: [
              { name: 'name', label: 'Product', type: 'text' },
              { name: 'engineNumber', label: 'Engine Number', type: 'text' },
              { name: 'price', label: 'Unit Price', type: 'currency' },
              { name: 'unitCost', label: 'Cost price', type: 'currency' },
            ],
          },
        })
      const result = await createSale(
        db,
        await actor(OWNER),
        sale({
          lines: [{ itemId: 'iphone', quantity: 1 }],
          swapIn: {
            folderId: 'buses',
            fields: { name: 'Coach Bus', engineNumber: '322', price: '', unitCost: '300000' },
          },
        })
      )
      expect(result.receipt.swapInCredit).toBe(300_000)
      expect(result.receipt.total).toBe(600_000)
      const swapped = (await item(result.swapInItemId!).get()).data()
      expect(swapped).toMatchObject({ name: 'Coach Bus', engineNumber: '322', unitCost: 300_000 })
      expect(swapped?.price).toBeUndefined()
    })

    it('refuses a trade-in worth more than the sale', async () => {
      await expect(
        createSale(
          db,
          await actor('owner1'),
          sale({
            lines: [{ itemId: 'usb', quantity: 1 }],
            swapIn: { folderId: 'phones', fields: { name: 'Old phone', costPrice: 50_000 } },
          })
        )
      ).rejects.toMatchObject({ statusCode: 400 })
    })

    it('keeps commissions to the owner and admins with the commission extra', async () => {
      await expect(
        createSale(
          db,
          await actor('cashier'),
          sale({ lines: [{ itemId: 'usb', quantity: 1 }], commission: { amount: 500 } })
        )
      ).rejects.toMatchObject({ statusCode: 403 })
      const owned = await createSale(
        db,
        await actor(OWNER),
        sale({
          lines: [{ itemId: 'usb', quantity: 1 }],
          commission: { amount: 500, owedToName: 'Agent' },
        })
      )
      expect(owned.receipt).toMatchObject({
        total: 5_000,
        commissionAmount: 500,
        commissionExcluded: true,
        commissionStatus: 'owed',
      })
    })

    it('refuses offline sales older than three days and dates others when they happened', async () => {
      const cashier = await actor('cashier')
      const old = new Date(Date.now() - MAX_OFFLINE_AGE_MS - 60_000).toISOString()
      await expect(
        createSale(
          db,
          cashier,
          sale({
            lines: [{ itemId: 'usb', quantity: 1 }],
            offlineReplay: true,
            clientCreatedAt: old,
          })
        )
      ).rejects.toMatchObject({ data: { code: 'OFFLINE_SALE_TOO_OLD' } })
      const hourAgo = new Date(Date.now() - 3_600_000).toISOString()
      const result = await createSale(
        db,
        cashier,
        sale({
          lines: [{ itemId: 'usb', quantity: 1 }],
          offlineReplay: true,
          clientCreatedAt: hourAgo,
        })
      )
      expect(result.receipt.recordedOffline).toBe(true)
    })

    it('dates a live sale now, whatever time the client sends', async () => {
      const cashier = await actor('cashier')
      const dayAgo = new Date(Date.now() - 24 * 3_600_000).toISOString()
      const result = await createSale(
        db,
        cashier,
        sale({ lines: [{ itemId: 'usb', quantity: 1 }], clientCreatedAt: dayAgo, clientTotal: 1 })
      )
      const date = (result.receipt.date as { toMillis(): number }).toMillis()
      expect(Math.abs(date - Date.now())).toBeLessThan(60_000)
      expect(result.receipt.recordedOffline).toBeUndefined()
      expect(result.receipt.priceChangedOffline).toBeUndefined()
    })

    it('flags an offline sale whose price changed before it synced', async () => {
      const cashier = await actor('cashier')
      const hourAgo = new Date(Date.now() - 3_600_000).toISOString()
      const same = await createSale(
        db,
        cashier,
        sale({
          lines: [{ itemId: 'usb', quantity: 1 }],
          offlineReplay: true,
          clientCreatedAt: hourAgo,
          clientTotal: 5_000,
        })
      )
      expect(same.receipt.priceChangedOffline).toBeUndefined()

      await item('usb').update({ price: 6_000 })
      const changed = await createSale(
        db,
        cashier,
        sale({
          lines: [{ itemId: 'usb', quantity: 1 }],
          offlineReplay: true,
          clientCreatedAt: hourAgo,
          clientTotal: 5_000,
        })
      )
      expect(changed.receipt.total).toBe(6_000)
      expect(changed.receipt.priceChangedOffline).toBe(true)
      expect(changed.receipt.clientTotal).toBe(5_000)
    })

    it('numbers receipts from the sale ID, so two sales in the same moment never share one', async () => {
      const cashier = await actor('cashier')
      const now = Date.now()
      const a = await createSale(
        db,
        cashier,
        sale({ lines: [{ itemId: 'usb', quantity: 1 }] }),
        now
      )
      const b = await createSale(
        db,
        cashier,
        sale({ lines: [{ itemId: 'usb', quantity: 1 }] }),
        now
      )
      expect(a.receipt.receiptNumber).toBe(receiptNumberFor(a.receiptId))
      expect(a.receipt.receiptNumber).toMatch(/^REC-[A-Z0-9]{8}$/)
      expect(a.receipt.receiptNumber).not.toBe(b.receipt.receiptNumber)
    })
  })

  describe('refused offline sales', () => {
    const notes = () =>
      store().collection('notifications').where('type', '==', 'offline_sale_refused').get()

    it('leaves the store one note per refused sale, naming whether the seller is still active', async () => {
      const refusal = {
        ownerUserId: OWNER,
        storeId: STORE,
        saleId: 'sale-out-of-stock',
        message: 'Not enough USB-C cable in stock.',
        code: 'INSUFFICIENT_STOCK',
        summary: '3 items · ₦15,000',
        clientCreatedAt: new Date().toISOString(),
      }
      expect(await recordRefusedOfflineSale(db, { ...refusal, authUid: 'cashier' })).toBe(true)
      expect(await recordRefusedOfflineSale(db, { ...refusal, authUid: 'cashier' })).toBe(false)
      let snap = await notes()
      expect(snap.size).toBe(1)
      const note = snap.docs[0]!.data()
      expect(note.userId).toBe(OWNER)
      expect(note.source).toBe('server')
      expect(note.message).toContain('3 items · ₦15,000')
      expect(note.message).toContain('Not enough USB-C cable in stock.')
      expect(note.metadata.code).toBe('INSUFFICIENT_STOCK')

      await store().collection('members').doc('cashier').update({ status: 'removed' })
      await recordRefusedOfflineSale(db, {
        ...refusal,
        saleId: 'sale-after-removal',
        authUid: 'cashier',
      })
      snap = await notes()
      expect(snap.size).toBe(2)
      expect(snap.docs.map((d) => d.data().message).join(' ')).toContain('no longer active')
    })

    it('ignores someone who was never on the team', async () => {
      expect(
        await recordRefusedOfflineSale(db, {
          authUid: 'stranger',
          ownerUserId: OWNER,
          storeId: STORE,
          saleId: 'spam',
          message: 'x',
          code: null,
        })
      ).toBe(false)
      expect((await notes()).size).toBe(0)
    })
  })

  describe('balance due, cancel and refund', () => {
    it('holds stock, takes payments under the cashier’s name, and releases stock when paid', async () => {
      const cashier = await actor('cashier')
      const held = await createSale(
        db,
        cashier,
        sale({
          lines: [{ itemId: 'iphone', quantity: 1 }],
          settlement: 'balance_due',
          deposit: 100_000,
        })
      )
      expect((await item('iphone').get()).data()).toMatchObject({
        pendingSaleReceiptId: held.receiptId,
      })
      await expect(
        recordBalancePayment(db, cashier, {
          receiptId: held.receiptId,
          amount: 900_000,
          method: 'Cash',
        })
      ).rejects.toMatchObject({ statusCode: 400 })
      const paid = await recordBalancePayment(db, cashier, {
        receiptId: held.receiptId,
        amount: 800_000,
        method: 'Transfer',
      })
      expect(paid.completed).toBe(true)
      const iphone = (await item('iphone').get()).data()
      expect(iphone?.dateOut).toBeTruthy()
      expect(iphone?.pendingSaleReceiptId).toBeUndefined()
      const receipt = (await store().collection('receipts').doc(held.receiptId).get()).data()
      expect(receipt?.payments.at(-1)).toMatchObject({ amount: 800_000, recordedBy: 'cashier' })
    })

    it('only lets the refund grant cancel an order, and frees its items', async () => {
      const held = await createSale(
        db,
        await actor('cashier'),
        sale({
          lines: [{ itemId: 'iphone', quantity: 1 }],
          settlement: 'balance_due',
          deposit: 50_000,
        })
      )
      await expect(
        cancelBalanceDue(db, await actor('cashier'), { receiptId: held.receiptId })
      ).rejects.toMatchObject({ statusCode: 403 })
      await cancelBalanceDue(db, await actor('refunder'), {
        receiptId: held.receiptId,
        reason: 'Changed mind',
      })
      expect((await item('iphone').get()).data()?.pendingSaleReceiptId).toBeUndefined()
    })

    it('returns stock on refund once', async () => {
      const sold = await createSale(
        db,
        await actor('cashier'),
        sale({ lines: [{ itemId: 'usb', quantity: 4 }] })
      )
      const refunder = await actor('refunder')
      await refundSale(db, refunder, { receiptId: sold.receiptId, reason: 'Faulty' })
      await refundSale(db, refunder, { receiptId: sold.receiptId, reason: 'Faulty' })
      expect((await item('usb').get()).data()?.quantity).toBe(10)
    })
  })

  describe('customer balances', () => {
    it('signs amounts by type, refuses overpayment, and keeps adjustments for managers', async () => {
      const cashier = await actor('cashier')
      const charged = await applyLedgerEntry(db, cashier, {
        customerName: 'Bola',
        phone: '08031234567',
        type: 'charge',
        amount: -20_000,
      })
      expect(charged.accountBalance).toBe(20_000)
      await expect(
        applyLedgerEntry(db, cashier, {
          customerName: 'Bola',
          phone: '08031234567',
          type: 'payment',
          amount: 25_000,
        })
      ).rejects.toMatchObject({ statusCode: 400 })
      await expect(
        applyLedgerEntry(db, cashier, {
          customerName: 'Bola',
          phone: '08031234567',
          type: 'adjustment',
          amount: -20_000,
        })
      ).rejects.toMatchObject({ statusCode: 403 })
      const paid = await applyLedgerEntry(db, cashier, {
        customerName: 'Bola',
        phone: '08031234567',
        type: 'payment',
        amount: 20_000,
      })
      expect(paid.accountBalance).toBe(0)
      expect(paid.entry.createdBy).toBe('cashier')
    })

    it('keeps the whole history of a long-standing account', async () => {
      const old = Array.from({ length: 60 }, (_, i) => ({
        id: `old${i}`,
        type: 'charge',
        amount: 100,
      }))
      await store().collection('customerAccounts').doc('phone:08030000000').set({
        contactKey: 'phone:08030000000',
        customerName: 'Tolu',
        accountBalance: 6_000,
        balanceLedger: old,
      })
      await applyLedgerEntry(db, await actor('cashier'), {
        customerName: 'Tolu',
        phone: '08030000000',
        type: 'payment',
        amount: 1_000,
      })
      const ledger = (
        await store().collection('customerAccounts').doc('phone:08030000000').get()
      ).data()?.balanceLedger
      expect(ledger).toHaveLength(61)
      expect(ledger[0].id).toBe('old0')
    })
  })

  describe('stock loans', () => {
    const loanDoc = (id: string) => store().collection('sellerLoanOuts').doc(id)

    it('holds a staff loan for approval, then only lets managers mark it sold', async () => {
      const cashier = await actor('cashier')
      const { loanId, status } = await createStockLoan(db, cashier, {
        partyName: 'Reseller',
        itemIds: ['iphone'],
      })
      expect(status).toBe('pending_approval')
      // Reserved while it waits: nobody can lend it twice.
      expect((await item('iphone').get()).data()).toMatchObject({
        sellerLoanOutId: loanId,
        sellerLoanPending: true,
      })
      await expect(
        createStockLoan(db, cashier, { partyName: 'Other', itemIds: ['iphone'] })
      ).rejects.toMatchObject({ statusCode: 409 })

      // Approvers were told; the requester was not.
      const feed = await store()
        .collection('notifications')
        .where('type', '==', 'stock_loan_awaiting_approval')
        .get()
      expect(feed.docs[0]?.data().recipientUids).toEqual([OWNER, 'loanAdmin'])

      // Not out yet, so it cannot be sold or returned, and only an approver can release it.
      await expect(
        closeStockLoan(db, await actor('manager'), { loanId }, 'sold')
      ).rejects.toMatchObject({ statusCode: 409 })
      for (const uid of ['cashier', 'manager', 'plainAdmin']) {
        await expect(
          runStockLoanAction(db, await actor(uid), { loanId }, 'approve')
        ).rejects.toMatchObject({ statusCode: 403 })
      }
      await runStockLoanAction(db, await actor('loanAdmin'), { loanId }, 'approve')
      expect((await loanDoc(loanId).get()).data()).toMatchObject({
        status: 'active',
        approvedBy: 'loanAdmin',
        approvedByName: expect.any(String),
      })
      expect((await item('iphone').get()).data()?.sellerLoanPending).toBeUndefined()
      // A second approval of the same loan is refused, not repeated.
      await expect(
        runStockLoanAction(db, await actor('owner1'), { loanId }, 'approve')
      ).rejects.toMatchObject({ statusCode: 409 })

      await expect(closeStockLoan(db, cashier, { loanId }, 'sold')).rejects.toMatchObject({
        statusCode: 403,
      })
      await closeStockLoan(db, await actor('manager'), { loanId }, 'sold')
      const iphone = (await item('iphone').get()).data()
      expect(iphone?.dateOut).toBeTruthy()
      expect(iphone?.sellerLoanOutId).toBeUndefined()
    })

    it('lets an approver lend straight away, and rejecting a request frees the stock', async () => {
      const own = await createStockLoan(db, await actor('loanAdmin'), {
        partyName: 'Trusted reseller',
        itemIds: ['iphone'],
      })
      expect(own.status).toBe('active')
      expect((await loanDoc(own.loanId).get()).data()).toMatchObject({ autoApproved: true })
      await closeStockLoan(db, await actor('loanAdmin'), { loanId: own.loanId }, 'returned')

      const { loanId } = await createStockLoan(db, await actor('cashier'), {
        partyName: 'New reseller',
        itemIds: ['iphone'],
      })
      const owner = await actor(OWNER)
      await expect(runStockLoanAction(db, owner, { loanId }, 'reject')).rejects.toMatchObject({
        statusCode: 400,
      })
      await runStockLoanAction(db, owner, { loanId, reason: 'Owes for the last loan' }, 'reject')
      expect((await loanDoc(loanId).get()).data()).toMatchObject({
        status: 'rejected',
        rejectionReason: 'Owes for the last loan',
        rejectedBy: OWNER,
        rejectedByName: 'Ada Owner',
      })
      const iphone = (await item('iphone').get()).data()
      expect(iphone?.sellerLoanOutId).toBeUndefined()
      expect(iphone?.sellerLoanPending).toBeUndefined()
    })
  })
})
