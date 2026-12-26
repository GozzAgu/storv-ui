// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import { getFirestore, type Firestore } from 'firebase-admin/firestore'
import { resolveStoreActor } from '~/server/utils/sales/actor'
import { createSale, parseCreateSaleRequest } from '~/server/utils/sales/create-sale'
import { recordBalancePayment, refundSale } from '~/server/utils/sales/balance'
import { createStockLoan, runStockLoanAction } from '~/server/utils/sales/stock-loans'
import { settlePaymentLink } from '~/server/utils/payment-link-settle'
import { findWarranty } from '~/server/utils/sales/warranty'

const OWNER = 'owner1'
const STORE = 's1'
const RULES = { enabled: true, defaultTerm: '7d', categories: [{ name: 'phones', term: '12m' }] }

describe.skipIf(!process.env.FIRESTORE_EMULATOR_HOST)('warranty (emulator)', () => {
  let app: App
  let db: Firestore

  const store = () => db.collection('users').doc(OWNER).collection('stores').doc(STORE)
  const item = (id: string) => store().collection('inventoryItems').doc(id)
  const receipt = (id: string) => store().collection('receipts').doc(id)
  const actor = (uid = OWNER) => resolveStoreActor(db, uid, OWNER, STORE)
  const sale = (itemIds: string[], extra: Record<string, unknown> = {}) =>
    parseCreateSaleRequest({
      saleId: randomUUID().replace(/-/g, ''),
      lines: itemIds.map((itemId) => ({ itemId, quantity: 1 })),
      payment: { method: 'Cash' },
      ...extra,
    })
  const setWarranty = (warranty: Record<string, unknown>) =>
    db.collection('users').doc(OWNER).update({ 'storeDetails.settings.warranty': warranty })
  const termsOf = async (id: string) =>
    ((await receipt(id).get()).data()?.items as Array<{ warranty?: string }>).map((l) => l.warranty)

  beforeAll(() => {
    app = initializeApp({ projectId: 'storv-ui-test-warranty' }, `warranty-${randomUUID()}`)
    db = getFirestore(app)
  })
  afterAll(() => deleteApp(app))

  beforeEach(async () => {
    await db.recursiveDelete(db.collection('users').doc(OWNER))
    await db
      .collection('users')
      .doc(OWNER)
      .set({ role: 'superAdmin', name: 'Ada', subscription: 'storvv_enterprise' })
    await setWarranty(RULES)
    await store().set({ ownerId: OWNER, name: 'Ikeja' })
    await store()
      .collection('members')
      .doc('cashier')
      .set({ status: 'active', permissions: { receipts: { view: true, create: true } } })
    const folders = store().collection('inventoryFolders')
    await folders.doc('phones').set({ name: 'Phones', hasSerialNumbers: true })
    await folders.doc('cables').set({
      name: 'Cables',
      template: { fields: [{ name: 'quantity', type: 'number' }] },
    })
    const base = { storeId: STORE, price: 900_000 }
    await item('iphone').set({ ...base, folderId: 'phones', name: 'iPhone 15', serialNo: 'SN1' })
    await item('usb').set({ ...base, folderId: 'cables', name: 'USB-C', quantity: 10 })
  })

  it('keeps the length sold with, and any staff member can check a serial', async () => {
    const sold = sale(['iphone', 'usb'])
    await createSale(db, await actor(), sold)
    expect(await termsOf(sold.saleId)).toEqual(['12m', '7d'])

    // Changing the setting later leaves this sale alone.
    await setWarranty({ enabled: false, defaultTerm: 'none', categories: [] })
    const cashier = await actor('cashier')
    expect(await findWarranty(cashier, ' sn1 ')).toMatchObject({
      state: 'covered',
      itemName: 'iPhone 15',
      receiptId: sold.saleId,
    })
    const later = new Date(Date.now() + 400 * 86_400_000)
    expect((await findWarranty(cashier, 'SN1', later))?.state).toBe('expired')
    expect(await findWarranty(cashier, 'SN-UNKNOWN')).toBeNull()
    await expect(findWarranty(cashier, 'x')).rejects.toMatchObject({ statusCode: 400 })
  })

  it('uses the parent category, and adds nothing while it is off', async () => {
    const folders = store().collection('inventoryFolders')
    await folders.doc('top').set({ name: 'Gadgets' })
    await folders.doc('phones').update({ parentId: 'top' })
    await setWarranty({
      enabled: true,
      defaultTerm: 'none',
      categories: [{ name: 'Gadgets', term: '6m' }],
    })
    const one = sale(['iphone'])
    await createSale(db, await actor(), one)
    expect(await termsOf(one.saleId)).toEqual(['6m'])

    await setWarranty({ ...RULES, enabled: false })
    const two = sale(['usb'])
    await createSale(db, await actor(), two)
    expect(await termsOf(two.saleId)).toEqual([undefined])
  })

  it('starts when a balance is paid, ends on a refund, and follows a resale', async () => {
    const owner = await actor()
    const held = sale(['iphone'], { settlement: 'balance_due', deposit: 100_000 })
    await createSale(db, owner, held)
    expect((await findWarranty(owner, 'SN1'))?.state).toBe('awaiting_payment')
    await recordBalancePayment(db, owner, {
      receiptId: held.saleId,
      amount: 800_000,
      method: 'Cash',
    })
    expect((await findWarranty(owner, 'SN1'))?.state).toBe('covered')
    await refundSale(db, owner, { receiptId: held.saleId, reason: 'Changed mind' })
    expect((await findWarranty(owner, 'SN1'))?.state).toBe('returned')

    const again = sale(['iphone'])
    await createSale(db, owner, again)
    expect(await findWarranty(owner, 'SN1')).toMatchObject({
      state: 'covered',
      receiptId: again.saleId,
    })
  })

  it('covers units sold by a reseller and through a payment link', async () => {
    const owner = await actor()
    const loan = await createStockLoan(db, owner, { partyName: 'Bola', itemIds: ['iphone'] })
    if (loan.status === 'pending_approval') {
      await runStockLoanAction(db, owner, { loanId: loan.loanId }, 'approve')
    }
    await runStockLoanAction(db, owner, { loanId: loan.loanId, paymentMethod: 'Cash' }, 'mark_sold')
    expect(await findWarranty(owner, 'SN1')).toMatchObject({
      state: 'covered',
      customerName: 'Bola',
    })

    await item('two').set({
      storeId: STORE,
      folderId: 'phones',
      name: 'Pixel',
      serialNo: 'PX2',
      price: 5_000,
    })
    await db
      .collection('paymentLinks')
      .doc('tok')
      .set({
        ownerUserId: OWNER,
        storeId: STORE,
        amount: 500_000,
        status: 'pending',
        invoiceNumber: 'INV-1',
        items: [
          { itemId: 'two', folderId: 'phones', name: 'Pixel', quantity: 1, unitPrice: 5_000 },
        ],
      })
    await settlePaymentLink(db, 'tok', { paidAmountKobo: 500_000, reference: 'ref1' })
    expect(await findWarranty(owner, 'PX2')).toMatchObject({ state: 'covered', itemName: 'Pixel' })
  })

  it('finds a sale from before serials were kept on receipts', async () => {
    await receipt('old').set({
      receiptNumber: 'R1',
      status: 'completed',
      date: new Date('2026-01-05T10:00:00Z'),
      items: [{ itemId: 'iphone', itemName: 'iPhone 15', serialNo: 'SN1', quantity: 1 }],
    })
    await item('iphone').update({ soldReceiptId: 'old', dateOut: new Date() })
    expect(await findWarranty(await actor('cashier'), 'SN1')).toMatchObject({
      state: 'not_recorded',
      receiptNumber: 'R1',
    })
  })
})
