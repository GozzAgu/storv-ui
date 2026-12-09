// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import { FieldValue, Timestamp, getFirestore, type Firestore } from 'firebase-admin/firestore'
import { resolveStoreActor } from '~/server/utils/sales/actor'
import { setApprovalPin } from '~/server/utils/sales/approval-pin'
import { createSale, parseCreateSaleRequest } from '~/server/utils/sales/create-sale'
import { correctSalePrice, settleCorrection } from '~/server/utils/sales/correct-price'
import { WITHDRAW_WINDOW_MS, withdrawSale } from '~/server/utils/sales/withdraw'
import { refundSale } from '~/server/utils/sales/balance'
import { removeItems } from '~/server/utils/stock-removals'
import {
  closeStockLoan,
  createStockLoan,
  undoStockLoanSold,
  recordMissingStockLoanSales,
} from '~/server/utils/sales/stock-loans'

const OWNER = 'owner1'
const STORE = 's1'
const RECEIPTS = {
  view: true,
  create: true,
  edit: false,
  delete: false,
  refund: false,
  correctPrice: false,
  withdraw: false,
}
const NO_PRODUCTS = { view: true, create: false, edit: false, delete: false }

describe.skipIf(!process.env.FIRESTORE_EMULATOR_HOST)(
  'price corrections and withdrawals (emulator)',
  () => {
    let app: App
    let db: Firestore

    const store = () => db.collection('users').doc(OWNER).collection('stores').doc(STORE)
    const item = (id: string) => store().collection('inventoryItems').doc(id)
    const receipt = async (id: string) =>
      (await store().collection('receipts').doc(id).get()).data()!
    const actor = (uid: string) => resolveStoreActor(db, uid, OWNER, STORE)
    const sell = async (lines: Array<{ itemId: string; quantity: number }>, uid = 'cashier') =>
      createSale(
        db,
        await actor(uid),
        parseCreateSaleRequest({
          saleId: randomUUID().replace(/-/g, ''),
          lines,
          payment: { method: 'Cash' },
          customer: { name: 'Ada Okafor' },
        })
      )

    beforeAll(() => {
      app = initializeApp({ projectId: 'storv-ui-test-corrections' }, `corrections-${randomUUID()}`)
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
      const member = (uid: string, receipts: Record<string, boolean>) =>
        store()
          .collection('members')
          .doc(uid)
          .set({
            authUid: uid,
            status: 'active',
            permissions: { products: NO_PRODUCTS, receipts: { ...RECEIPTS, ...receipts } },
          })
      await member('cashier', {})
      await member('fixer', { correctPrice: true })
      await member('withdrawer', { withdraw: true })
      await member('manager', { edit: true, refund: true })
      await store()
        .collection('inventoryFolders')
        .doc('phones')
        .set({
          name: 'Phones',
          hasSerialNumbers: true,
          template: {
            fields: [
              { name: 'name', type: 'text' },
              { name: 'serialNo', type: 'text' },
              { name: 'price', type: 'currency' },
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
              { name: 'stock', type: 'number' },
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
      // Counts kept in `stock`, not `quantity`, to prove the category's own field is used
      await item('usb').set({
        folderId: 'cables',
        storeId: STORE,
        name: 'USB-C',
        price: 5_000,
        stock: 10,
      })
      await store()
        .collection('customers')
        .doc('c1')
        .set({ name: 'Ada Okafor', totalSpent: 0, totalOrders: 0, receipts: [] })
    })

    async function linkCustomer(receiptId: string, totalSpent: number) {
      await store()
        .collection('customers')
        .doc('c1')
        .update({ receipts: [receiptId], totalSpent, totalOrders: 1 })
    }

    describe('correcting a price', () => {
      it('only lets staff with the permission correct a price, and needs a reason', async () => {
        const { receiptId } = await sell([{ itemId: 'usb', quantity: 2 }])
        const lines = [{ index: 0, price: 5_500 }]
        for (const uid of ['cashier', 'manager']) {
          await expect(
            correctSalePrice(db, await actor(uid), { receiptId, lines, reason: 'Typo' })
          ).rejects.toMatchObject({ statusCode: 403 })
        }
        await expect(
          correctSalePrice(db, await actor('fixer'), { receiptId, lines, reason: '' })
        ).rejects.toMatchObject({ data: { code: 'REASON_REQUIRED' } })
      })

      it('raises a price, works out the new total and keeps the extra to collect', async () => {
        const { receiptId } = await sell([{ itemId: 'usb', quantity: 2 }])
        await linkCustomer(receiptId, 10_000)
        const out = await correctSalePrice(db, await actor('fixer'), {
          receiptId,
          lines: [{ index: 0, price: 6_000 }],
          reason: 'Typed 5,000 instead of 6,000',
        })
        expect(out).toMatchObject({ total: 12_000, correctionDue: 2_000 })
        const r = await receipt(receiptId)
        expect(r).toMatchObject({
          status: 'completed',
          total: 12_000,
          amountPaid: 10_000,
          correctionDue: 2_000,
          priceCorrected: true,
          editCount: 1,
        })
        expect(r.items[0]).toMatchObject({ price: 6_000, priceBeforeCorrection: 5_000 })
        const edits = await store().collection('receipts').doc(receiptId).collection('edits').get()
        expect(edits.docs[0]?.data()).toMatchObject({
          kind: 'price_correction',
          totalFrom: 10_000,
          totalTo: 12_000,
          editedBy: 'fixer',
        })
        expect((await store().collection('customers').doc('c1').get()).data()?.totalSpent).toBe(
          12_000
        )
        // Stock is untouched by a price correction
        expect((await item('usb').get()).data()?.stock).toBe(8)

        await settleCorrection(db, await actor('fixer'), { receiptId, method: 'Transfer' })
        const settled = await receipt(receiptId)
        expect(settled.amountPaid).toBe(12_000)
        expect(settled.correctionDue).toBeUndefined()
        expect(settled.payments.at(-1)).toMatchObject({
          amount: 2_000,
          kind: 'correction_collected',
        })
      })

      it('needs a manager PIN for a cut above the staff limit, and moves the unit’s sold price', async () => {
        const { receiptId } = await sell([{ itemId: 'iphone', quantity: 1 }])
        const fixer = await actor('fixer')
        const lines = [{ index: 0, price: 700_000 }]
        await expect(
          correctSalePrice(db, fixer, { receiptId, lines, reason: 'Agreed a lower price' })
        ).rejects.toMatchObject({ data: { code: 'APPROVAL_REQUIRED' } })

        await setApprovalPin(db, OWNER, 'manager', '4826')
        const out = await correctSalePrice(db, fixer, {
          receiptId,
          lines,
          reason: 'Agreed a lower price',
          approval: { approverUid: 'manager', pin: '4826' },
        })
        expect(out).toMatchObject({ total: 700_000, correctionDue: -200_000 })
        expect((await item('iphone').get()).data()?.soldPrice).toBe(700_000)
        const feed = await store()
          .collection('notifications')
          .where('title', '==', 'Price lowered on a sale')
          .get()
        expect(feed.size).toBe(1)
      })

      it('refuses refunded sales and corrections the deposit already covers', async () => {
        const { receiptId } = await sell([{ itemId: 'usb', quantity: 1 }])
        await store().collection('receipts').doc(receiptId).update({ status: 'refunded' })
        await expect(
          correctSalePrice(db, await actor('owner1'), {
            receiptId,
            lines: [{ index: 0, price: 4_000 }],
            reason: 'Typo',
          })
        ).rejects.toMatchObject({ data: { code: 'NOT_CORRECTABLE' } })
      })
    })

    describe('withdrawing a sale marked sold by mistake', () => {
      it('only lets staff with the permission withdraw, and asks whether the customer paid', async () => {
        const { receiptId } = await sell([{ itemId: 'iphone', quantity: 1 }])
        for (const uid of ['cashier', 'manager', 'fixer']) {
          await expect(
            withdrawSale(db, await actor(uid), {
              receiptId,
              reason: 'Wrong IMEI',
              moneyTaken: false,
            })
          ).rejects.toMatchObject({ statusCode: 403 })
        }
        await expect(
          withdrawSale(db, await actor('withdrawer'), { receiptId, reason: 'Wrong IMEI' })
        ).rejects.toMatchObject({ statusCode: 400 })
      })

      it('puts every item back where it came from and leaves the sale out of reports', async () => {
        const { receiptId } = await sell([
          { itemId: 'iphone', quantity: 1 },
          { itemId: 'usb', quantity: 3 },
        ])
        await linkCustomer(receiptId, 915_000)
        expect((await item('usb').get()).data()?.stock).toBe(7)

        const out = await withdrawSale(db, await actor('withdrawer'), {
          receiptId,
          reason: 'Scanned the wrong IMEI',
          moneyTaken: false,
        })
        expect(out).toMatchObject({ status: 'withdrawn', returned: 4, refundDue: 0 })
        const phone = (await item('iphone').get()).data()
        expect(phone?.dateOut).toBeUndefined()
        expect(phone?.soldReceiptId).toBeUndefined()
        expect((await item('usb').get()).data()?.stock).toBe(10)

        const r = await receipt(receiptId)
        expect(r).toMatchObject({
          status: 'cancelled',
          withdrawn: true,
          withdrawnByName: expect.any(String),
        })
        expect(r.correctionDue).toBeUndefined()
        const customer = (await store().collection('customers').doc('c1').get()).data()
        expect(customer).toMatchObject({ totalSpent: 0, totalOrders: 0 })

        // Nothing is put back twice
        await expect(
          withdrawSale(db, await actor('withdrawer'), {
            receiptId,
            reason: 'Again',
            moneyTaken: false,
          })
        ).rejects.toMatchObject({ data: { code: 'NOT_WITHDRAWABLE' } })
      })

      it('withdraws some items, works out the new total and what to give back', async () => {
        const { receiptId } = await sell([
          { itemId: 'iphone', quantity: 1 },
          { itemId: 'usb', quantity: 2 },
        ])
        const out = await withdrawSale(db, await actor('withdrawer'), {
          receiptId,
          reason: 'Cables were not taken',
          lineIndexes: [1],
          moneyTaken: true,
        })
        expect(out).toMatchObject({ status: 'partly_withdrawn', returned: 2, refundDue: 10_000 })
        const r = await receipt(receiptId)
        expect(r).toMatchObject({
          status: 'completed',
          total: 900_000,
          amountPaid: 910_000,
          correctionDue: -10_000,
        })
        expect(r.items).toHaveLength(1)
        expect(r.withdrawnItems[0]).toMatchObject({
          itemId: 'usb',
          quantity: 2,
          withdrawnReason: 'Cables were not taken',
        })
        expect((await item('usb').get()).data()?.stock).toBe(10)
        expect((await item('iphone').get()).data()?.dateOut).toBeTruthy()
      })

      it('brings back a product deleted since the sale from its saved copy', async () => {
        // A sold phone can’t be deleted, but a bulk row can: it still had stock left
        const { receiptId } = await sell([{ itemId: 'usb', quantity: 2 }])
        await removeItems(db, await actor('owner1'), {
          itemIds: ['usb'],
          reason: 'entered_by_mistake',
        })
        expect((await item('usb').get()).exists).toBe(false)

        await withdrawSale(db, await actor('owner1'), {
          receiptId,
          reason: 'Never sold',
          moneyTaken: false,
        })
        const back = (await item('usb').get()).data()
        expect(back).toMatchObject({ name: 'USB-C', folderId: 'cables', stock: 10 })
        const removals = await store().collection('stockRemovals').get()
        expect(removals.docs.every((d) => d.data().restoredAt)).toBe(true)
      })

      it('refuses when the unit was sold again, and after 24 hours for staff', async () => {
        const first = await sell([{ itemId: 'usb', quantity: 1 }])
        await store()
          .collection('receipts')
          .doc(first.receiptId)
          .update({ date: Timestamp.fromMillis(Date.now() - WITHDRAW_WINDOW_MS - 60_000) })
        await expect(
          withdrawSale(db, await actor('withdrawer'), {
            receiptId: first.receiptId,
            reason: 'Old mistake',
            moneyTaken: false,
          })
        ).rejects.toMatchObject({ data: { code: 'WITHDRAW_WINDOW_PASSED' } })
        // The owner can still do it
        await withdrawSale(db, await actor('owner1'), {
          receiptId: first.receiptId,
          reason: 'Old mistake',
          moneyTaken: false,
        })

        const sale = await sell([{ itemId: 'iphone', quantity: 1 }])
        await item('iphone').update({ soldReceiptId: 'another-sale' })
        await expect(
          withdrawSale(db, await actor('withdrawer'), {
            receiptId: sale.receiptId,
            reason: 'Wrong one',
            moneyTaken: false,
          })
        ).rejects.toMatchObject({ data: { code: 'SOLD_AGAIN' } })
      })
    })

    describe('undoing "sold" on a stock loan', () => {
      it('puts the units back out on loan', async () => {
        const owner = await actor('owner1')
        const { loanId } = await createStockLoan(db, owner, {
          partyName: 'Reseller',
          itemIds: ['iphone'],
        })
        const sold = await closeStockLoan(
          db,
          owner,
          { loanId, prices: { iphone: 850_000 }, paymentMethod: 'Transfer' },
          'sold'
        )
        expect((await item('iphone').get()).data()).toMatchObject({
          dateOut: expect.anything(),
          soldPrice: 850_000,
          soldReceiptId: sold.receiptId,
        })
        // Recorded as a sale to the borrower, so it shows on the Sales page.
        const saleRef = store().collection('receipts').doc(String(sold.receiptId))
        expect((await saleRef.get()).data()).toMatchObject({
          source: 'stock_loan',
          sellerLoanOutId: loanId,
          customerName: 'Reseller',
          status: 'completed',
          total: 850_000,
          paymentMethod: 'Transfer',
          receiptNumber: sold.receiptNumber,
          items: [
            expect.objectContaining({ itemId: 'iphone', price: 850_000, listPrice: 900_000 }),
          ],
        })
        // It is undone from the loan, not withdrawn from Sales.
        await expect(
          withdrawSale(db, await actor('withdrawer'), {
            receiptId: String(sold.receiptId),
            reason: 'Wrong',
            moneyTaken: false,
          })
        ).rejects.toMatchObject({ data: { code: 'STOCK_LOAN_SALE' } })

        await expect(
          undoStockLoanSold(db, await actor('cashier'), { loanId, reason: 'Pressed by mistake' })
        ).rejects.toMatchObject({ statusCode: 403 })
        await undoStockLoanSold(db, await actor('withdrawer'), {
          loanId,
          reason: 'Pressed by mistake',
        })

        const loan = (await store().collection('sellerLoanOuts').doc(loanId).get()).data()
        expect(loan).toMatchObject({ status: 'active', soldUndoneReason: 'Pressed by mistake' })
        expect(loan?.soldReceiptId).toBeUndefined()
        const phone = (await item('iphone').get()).data()
        expect(phone?.dateOut).toBeUndefined()
        expect(phone?.soldReceiptId).toBeUndefined()
        expect(phone?.sellerLoanOutId).toBe(loanId)
        // The recorded sale leaves the totals, saying why.
        expect((await saleRef.get()).data()).toMatchObject({
          status: 'cancelled',
          withdrawn: true,
          withdrawReason: expect.stringContaining('Pressed by mistake'),
        })
      })
    })

    describe('loans marked sold before sales were recorded', () => {
      it('get their sale recorded automatically, once', async () => {
        const owner = await actor('owner1')
        const { loanId } = await createStockLoan(db, owner, {
          partyName: 'Reseller',
          itemIds: ['iphone'],
        })
        const sold = await closeStockLoan(db, owner, { loanId }, 'sold')
        // As the old code left it: sold, with no sale anywhere.
        await store().collection('receipts').doc(String(sold.receiptId)).delete()
        const loanRef = store().collection('sellerLoanOuts').doc(loanId)
        await loanRef.update({
          soldReceiptId: FieldValue.delete(),
          soldReceiptNumber: FieldValue.delete(),
        })
        await item('iphone').update({
          soldReceiptId: FieldValue.delete(),
          soldPrice: FieldValue.delete(),
        })

        // Staff who can't mark loans sold change nothing.
        expect(await recordMissingStockLoanSales(db, await actor('cashier'))).toEqual({
          recorded: 0,
        })
        expect(await recordMissingStockLoanSales(db, owner)).toEqual({ recorded: 1 })

        const loan = (await loanRef.get()).data()
        expect(loan?.soldReceiptId).toBeTruthy()
        const sale = (await store().collection('receipts').doc(loan?.soldReceiptId).get()).data()
        expect(sale).toMatchObject({
          source: 'stock_loan',
          status: 'completed',
          total: 900_000,
          customerName: 'Reseller',
          createdBy: OWNER,
          storeId: STORE,
        })
        expect((await item('iphone').get()).data()?.soldReceiptId).toBe(loan?.soldReceiptId)
        // Already recorded: a second visit adds nothing.
        expect(await recordMissingStockLoanSales(db, owner)).toEqual({ recorded: 0 })
      })
    })

    describe('partial refund', () => {
      it('returns some lines, lowers the total and keeps the sale', async () => {
        const { receiptId } = await sell([
          { itemId: 'iphone', quantity: 1 },
          { itemId: 'usb', quantity: 3 },
        ])
        const ref = store().collection('receipts').doc(receiptId)
        const items = (await ref.get()).data()?.items as Array<{ itemId: string }>
        const usbIndex = items.findIndex((l) => l.itemId === 'usb')

        // More money back than the lines are worth is refused.
        await expect(
          refundSale(db, await actor('manager'), {
            receiptId,
            lines: [{ index: usbIndex, quantity: 2 }],
            amount: 20_000,
          })
        ).rejects.toMatchObject({ statusCode: 400 })

        const result = await refundSale(db, await actor('manager'), {
          receiptId,
          lines: [{ index: usbIndex, quantity: 2 }],
          refundMethod: 'Cash',
        })
        expect(result.status).toBe('partly_refunded')
        const after = (await ref.get()).data()
        expect(after).toMatchObject({
          status: 'completed',
          total: 905_000,
          refundedAmount: 10_000,
          refundedItems: [expect.objectContaining({ itemId: 'usb', quantity: 2 })],
        })
        expect(after?.items).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ itemId: 'iphone' }),
            expect.objectContaining({ itemId: 'usb', quantity: 1 }),
          ])
        )
        expect((await item('usb').get()).data()?.stock).toBe(9)
        // A sale with a refund can no longer be withdrawn.
        await expect(
          withdrawSale(db, await actor('withdrawer'), {
            receiptId,
            reason: 'Rang it up wrong',
            moneyTaken: false,
          })
        ).rejects.toMatchObject({ data: { code: 'HAS_REFUND' } })

        // Refunding what's left finishes the sale off.
        const rest = await refundSale(db, await actor('manager'), { receiptId, reason: 'All back' })
        expect(rest.status).toBe('refunded')
        expect((await ref.get()).data()).toMatchObject({ status: 'refunded' })
        expect((await item('iphone').get()).data()?.dateOut).toBeUndefined()
        expect((await item('usb').get()).data()?.stock).toBe(10)
      })
    })
  }
)
