import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, beforeAll, afterAll, beforeEach } from 'vitest'
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import { deleteDoc, deleteField, doc, setDoc, updateDoc } from 'firebase/firestore'

const STORE = 'users/owner1/stores/s1'

/**
 * Loopholes from the December 2026 audit: every cashier counted as "trusted staff" (the default
 * seller-loan and leads grants), and sale amounts or stock markers could be changed from the app.
 */
describe('firestore.rules: staff loopholes', () => {
  let testEnv: RulesTestEnvironment

  beforeAll(async () => {
    testEnv = await initializeTestEnvironment({
      projectId: 'storv-ui-test-staff-loopholes',
      firestore: { rules: readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8') },
    })
  })

  afterAll(async () => {
    await testEnv.cleanup()
  })

  beforeEach(async () => {
    await testEnv.clearFirestore()
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore()
      await setDoc(doc(db, 'users/owner1'), {
        uid: 'owner1',
        role: 'superAdmin',
        subscription: 'storvv_medium',
      })
      await setDoc(doc(db, STORE), { ownerId: 'owner1', name: 'Main' })
      // A default cashier: no permissions map, so the legacy defaults apply (seller loans and
      // leads on, nothing else)
      await setDoc(doc(db, `${STORE}/members/cashier1`), {
        authUid: 'cashier1',
        status: 'active',
        role: 'staff',
      })
      // A manager: can edit sales by default
      await setDoc(doc(db, `${STORE}/members/manager1`), {
        authUid: 'manager1',
        status: 'active',
        role: 'manager',
      })
      await setDoc(doc(db, `${STORE}/customers/c1`), { name: 'Ada', totalSpent: 1000 })
      await setDoc(doc(db, `${STORE}/customerAccounts/a1`), { balance: 120000, balanceLedger: [] })
      await setDoc(doc(db, `${STORE}/notifications/n1`), {
        type: 'payment_received',
        source: 'payments_v2',
        title: 'Payment received',
        body: '₦50,000 by transfer',
        read: false,
      })
      await setDoc(doc(db, `${STORE}/receipts/sold`), {
        storeId: 's1',
        status: 'refunded',
        total: 50000,
        amountPaid: 50000,
        items: [{ itemId: 'i1', price: 50000, quantity: 1 }],
        stockReturnedAt: new Date(),
      })
      await setDoc(doc(db, `${STORE}/receipts/loanSale`), {
        storeId: 's1',
        status: 'completed',
        total: 20000,
        tradeLoanId: 'loan1',
      })
      await setDoc(doc(db, `${STORE}/receipts/plain`), {
        storeId: 's1',
        status: 'completed',
        total: 10000,
      })
    })
  })

  const as = (uid: string) => testEnv.authenticatedContext(uid).firestore()

  describe('customer debts', () => {
    it('nobody can delete a customer balance from the app, not even the owner', async () => {
      for (const uid of ['owner1', 'manager1', 'cashier1']) {
        await assertFails(deleteDoc(doc(as(uid), `${STORE}/customerAccounts/a1`)))
      }
    })
  })

  describe('customers', () => {
    it('a default cashier cannot delete a customer', async () => {
      await assertFails(deleteDoc(doc(as('cashier1'), `${STORE}/customers/c1`)))
    })

    it('a manager who edits sales still can', async () => {
      await assertSucceeds(deleteDoc(doc(as('manager1'), `${STORE}/customers/c1`)))
    })

    // Past tier 0 the plan is looked up too; this is the closest a write comes to the limit of
    // 1000 evaluated expressions.
    it.each([
      ['storvv_medium', 1],
      ['storvv_enterprise', 2],
    ])('a manager in a later branch on %s still can', async (subscription, planTier) => {
      await testEnv.withSecurityRulesDisabled(async (context) => {
        const db = context.firestore()
        await updateDoc(doc(db, 'users/owner1'), { subscription })
        await updateDoc(doc(db, STORE), { planTier })
        await updateDoc(doc(db, `${STORE}/members/manager1`), { planTier })
      })
      await assertSucceeds(deleteDoc(doc(as('manager1'), `${STORE}/customers/c1`)))
    })

    it('someone in a later branch whose only grant is refunds still can', async () => {
      await testEnv.withSecurityRulesDisabled(async (context) => {
        const db = context.firestore()
        await updateDoc(doc(db, 'users/owner1'), { subscription: 'storvv_enterprise' })
        await updateDoc(doc(db, STORE), { planTier: 2 })
        await updateDoc(doc(db, `${STORE}/members/cashier1`), {
          planTier: 2,
          canManageReceipts: true,
        })
      })
      await assertSucceeds(deleteDoc(doc(as('cashier1'), `${STORE}/customers/c1`)))
    })
  })

  describe('notifications', () => {
    it('staff can mark a notification read', async () => {
      await assertSucceeds(
        updateDoc(doc(as('cashier1'), `${STORE}/notifications/n1`), { read: true })
      )
    })

    it('staff cannot change what a notification says', async () => {
      for (const uid of ['cashier1', 'manager1']) {
        await assertFails(
          updateDoc(doc(as(uid), `${STORE}/notifications/n1`), { body: '₦5,000 by transfer' })
        )
      }
    })
  })

  describe('sales', () => {
    it('amounts, items and status cannot be changed from the app', async () => {
      for (const uid of ['owner1', 'manager1']) {
        const ref = doc(as(uid), `${STORE}/receipts/plain`)
        await assertFails(updateDoc(ref, { total: 1 }))
        await assertFails(updateDoc(ref, { amountPaid: 0 }))
        await assertFails(updateDoc(ref, { status: 'refunded' }))
        await assertFails(updateDoc(ref, { items: [] }))
      }
    })

    it('a refunded sale cannot be reopened to refund its stock twice', async () => {
      await assertFails(
        updateDoc(doc(as('manager1'), `${STORE}/receipts/sold`), {
          status: 'completed',
          stockReturnedAt: deleteField(),
        })
      )
    })

    it('the owner can still mark a commission paid', async () => {
      await assertSucceeds(
        updateDoc(doc(as('owner1'), `${STORE}/receipts/plain`), {
          commissionStatus: 'paid',
          commissionPaidBy: 'owner1',
        })
      )
    })

    it('no sale is deleted from the app directly; POST /api/receipts/delete does it', async () => {
      await assertFails(deleteDoc(doc(as('owner1'), `${STORE}/receipts/loanSale`)))
      await assertFails(deleteDoc(doc(as('owner1'), `${STORE}/receipts/plain`)))
    })
  })
})
