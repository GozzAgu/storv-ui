// @vitest-environment node
import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { deleteApp, initializeApp, type App } from 'firebase-admin/app'
import { getFirestore, Timestamp, type Firestore } from 'firebase-admin/firestore'
import { EXPORT_PAGE_SIZE, readDataExportPage } from '~/server/utils/data-export'
import { DATA_EXPORT_DATASETS } from '~/utils/data-export-catalog'
import { storeRef } from '~/server/utils/staff-admin'

const statusOf = (promise: Promise<unknown>) =>
  promise.then(
    () => 200,
    (e: unknown) => (e as { statusCode?: number }).statusCode
  )

describe.skipIf(!process.env.FIRESTORE_EMULATOR_HOST)('Full data export (emulator)', () => {
  let app: App
  let db: Firestore

  beforeAll(() => {
    app = initializeApp({ projectId: 'storv-ui-test-export' }, `export-${randomUUID()}`)
    db = getFirestore(app)
  })
  afterAll(() => deleteApp(app))

  async function workspace(adminGrants: Record<string, boolean> = { dataExport: true }) {
    const ownerId = `owner-${randomUUID()}`
    const adminUid = `admin-${randomUUID()}`
    await db
      .collection('users')
      .doc(ownerId)
      .set({ role: 'superAdmin', subscription: 'storvv_micro' })
    const s1 = storeRef(db, ownerId, 's1')
    await s1.set({ name: 'Ikeja' })
    await storeRef(db, ownerId, 's2').set({ name: 'Lekki' })
    const yes = { view: true, create: true, edit: true, delete: true }
    await s1
      .collection('members')
      .doc(adminUid)
      .set({
        status: 'active',
        admin: true,
        adminGrants,
        departmentId: 'd1',
        permissions: { products: yes, receipts: yes, financials: { view: false } },
      })
    const read = (dataset: string, more: Record<string, unknown> = {}, uid = ownerId) =>
      readDataExportPage(db, uid, { ownerUserId: ownerId, storeId: 's1', dataset, ...more })
    return { ownerId, adminUid, s1, read }
  }

  it('reads every kind of record for the owner, even with nothing recorded', async () => {
    const { read } = await workspace()
    for (const { key } of DATA_EXPORT_DATASETS) {
      const page = await read(key)
      expect(page.next, key).toBeNull()
      if (key !== 'stores') expect(page.records, key).toEqual([])
    }
  })

  it('returns every record across pages, including ones with no date', async () => {
    const { s1, read } = await workspace()
    const count = EXPORT_PAGE_SIZE + 25
    const batch = db.batch()
    for (let i = 0; i < count; i++) {
      batch.set(
        s1.collection('customers').doc(),
        i % 2 ? { name: `C${i}` } : { name: `C${i}`, createdAt: Timestamp.now() }
      )
    }
    await batch.commit()
    const first = await read('customers')
    const second = await read('customers', { cursor: first.next })
    expect(second.next).toBeNull()
    expect(new Set([...first.records, ...second.records].map((r) => r.name)).size).toBe(count)
  })

  it('gives the owner records their plan no longer shows', async () => {
    const { s1, read } = await workspace()
    await s1.collection('sellerLoanOuts').add({ partyName: 'Bola', createdAt: Timestamp.now() })
    expect((await read('sellerLoanOuts')).records).toHaveLength(1)
  })

  it('never sends secrets, but keeps the columns a shop named itself', async () => {
    const { ownerId, s1, read } = await workspace()
    await s1
      .collection('payments')
      .add({ amountKobo: 5, nested: { tokenHash: 'x' }, subaccountCode: 'y' })
    await s1
      .collection('inventoryItems')
      .add({ name: 'Router', Password: 'on the box', swapIn: true })
    await db.collection('paymentLinks').doc('secret-web-address').set({
      token: 'secret-web-address',
      ownerUserId: ownerId,
      storeId: 's1',
      amount: 900,
      invoiceNumber: 'INV-9',
    })
    expect((await read('payments')).records[0]).toMatchObject({ amountKobo: 5, nested: {} })
    expect((await read('payments')).records[0]).not.toHaveProperty('subaccountCode')
    expect((await read('inventoryItems')).records[0]).toMatchObject({
      Password: 'on the box',
      swapIn: true,
    })
    const links = await read('paymentLinks')
    expect(links.records[0]).toMatchObject({ receiptNumber: 'INV-9', amountKobo: 900 })
    expect(JSON.stringify(links)).not.toContain('secret-web-address')
  })

  it('includes staff from every department and changes made to sales', async () => {
    const { s1, read } = await workspace()
    for (const d of ['d1', 'd2']) {
      await s1.collection('departments').doc(d).set({ name: d })
      await s1.collection('departments').doc(d).collection('staff').add({ firstName: d })
    }
    const sale = s1.collection('receipts').doc('r1')
    await sale.set({ receiptNumber: 'INV-1', edited: true })
    await sale.collection('edits').add({ reason: 'Wrong price' })
    expect((await read('staff')).records.map((r) => r.departmentId).sort()).toEqual(['d1', 'd2'])
    expect((await read('saleEdits')).records[0]).toMatchObject({
      receiptNumber: 'INV-1',
      reason: 'Wrong price',
    })
  })

  it("leaves out the other business's private details", async () => {
    const { ownerId, read } = await workspace()
    const me = `${ownerId}__s1`
    await db.collection('tradeRequests').add({
      fromKey: 'asker_x',
      fromOwnerUid: 'asker-uid',
      recipients: [me, 'rival_y'],
      item: 'iPhone',
      status: 'open',
      replies: {
        [me]: { status: 'have', priceKobo: 100 },
        rival_y: { status: 'have', priceKobo: 90, note: 'rival note' },
      },
    })
    const { records } = await read('tradeRequests')
    expect(records[0]).toMatchObject({ direction: 'received', item: 'iPhone' })
    expect(JSON.stringify(records)).not.toMatch(/rival|asker-uid/)
  })

  it('keeps a branch admin to their own branch and what they may see', async () => {
    const { ownerId, adminUid, s1, read } = await workspace()
    await s1.collection('inventoryFolders').doc('open').set({ name: 'Open' })
    await s1
      .collection('inventoryFolders')
      .doc('closed')
      .set({ name: 'Closed', allowedDepartments: ['d2'] })
    await s1.collection('inventoryItems').add({ name: 'A', folderId: 'open' })
    await s1.collection('inventoryItems').add({ name: 'B', folderId: 'closed' })
    const names = async (key: string, uid: string) =>
      (await read(key, {}, uid)).records.map((r) => r.name).sort()
    expect(await names('inventoryItems', adminUid)).toEqual(['A'])
    expect(await names('inventoryFolders', adminUid)).toEqual(['Open'])
    expect(await names('inventoryItems', ownerId)).toEqual(['A', 'B'])

    expect(await statusOf(read('receipts', {}, adminUid))).toBe(200)
    for (const key of [
      'expenses',
      'payments',
      'tradeSales',
      'stores',
      'loyaltyMembers',
      'activityLogs',
    ]) {
      expect(await statusOf(read(key, {}, adminUid)), key).toBe(403)
    }
    expect(await statusOf(read('receipts', { storeId: 's2' }, adminUid))).toBe(403)
  })

  it('refuses admins without the extra, strangers and bad input', async () => {
    const { adminUid, read } = await workspace({ dataExport: false })
    expect(await statusOf(read('receipts', {}, adminUid))).toBe(403)
    expect(await statusOf(read('receipts', {}, 'stranger'))).toBe(403)
    expect(await statusOf(read('security'))).toBe(400)
    expect(await statusOf(read('receipts', { storeId: '../x' }))).toBe(400)
    expect(await statusOf(read('receipts', { cursor: 'a/b' }))).toBe(400)
  })
})
