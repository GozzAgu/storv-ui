import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it, beforeAll, afterAll, beforeEach } from 'vitest'
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  collection,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore'

const STORE = 'users/owner1/stores/s1'
const EXPENSES = `${STORE}/expenses`
const RECURRING = `${STORE}/recurringExpenses`

const finance = (view: boolean, manage: boolean) => ({
  financials: { view, create: manage, edit: manage, delete: manage },
})

function recurring(createdBy: string, extra: Record<string, unknown> = {}) {
  return {
    storeId: 's1',
    category: 'rent',
    amount: 250000,
    note: 'Shop rent',
    dayOfMonth: 1,
    startMonth: '2026-10',
    endMonth: '',
    createdBy,
    createdByName: 'Someone',
    createdAt: serverTimestamp(),
    ...extra,
  }
}

function expense(createdBy: string, extra: Record<string, unknown> = {}) {
  return {
    storeId: 's1',
    category: 'rent',
    amount: 150000,
    spentOn: '2026-12-01',
    note: 'December rent',
    createdBy,
    createdByName: 'Someone',
    createdAt: serverTimestamp(),
    ...extra,
  }
}

describe('firestore.rules: business expenses', () => {
  let testEnv: RulesTestEnvironment

  beforeAll(async () => {
    testEnv = await initializeTestEnvironment({
      projectId: 'storv-ui-test-expenses',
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
      await setDoc(doc(db, 'users/owner1'), { uid: 'owner1', role: 'superAdmin' })
      await setDoc(doc(db, STORE), { ownerId: 'owner1', name: 'Main' })
      await setDoc(doc(db, `${STORE}/members/viewer1`), {
        authUid: 'viewer1',
        status: 'active',
        role: 'staff',
        permissions: finance(true, false),
      })
      await setDoc(doc(db, `${STORE}/members/bookkeeper1`), {
        authUid: 'bookkeeper1',
        status: 'active',
        role: 'staff',
        permissions: finance(true, true),
      })
      await setDoc(doc(db, `${STORE}/members/cashier1`), {
        authUid: 'cashier1',
        status: 'active',
        role: 'staff',
      })
      await setDoc(doc(db, `${STORE}/members/gone1`), {
        authUid: 'gone1',
        status: 'inactive',
        role: 'staff',
        permissions: finance(true, true),
      })
      await setDoc(doc(db, `${EXPENSES}/e1`), {
        storeId: 's1',
        category: 'salaries',
        amount: 80000,
        spentOn: '2026-11-28',
        note: '',
        createdBy: 'owner1',
        createdByName: 'Ada',
        createdAt: new Date(),
      })
      await setDoc(doc(db, `${RECURRING}/r1`), {
        ...recurring('owner1'),
        createdAt: new Date(),
      })
    })
  })

  const db = (uid: string) => testEnv.authenticatedContext(uid).firestore()

  it('lets the owner and staff with the financial figures grant read expenses', async () => {
    await assertSucceeds(getDocs(collection(db('owner1'), EXPENSES)))
    await assertSucceeds(getDoc(doc(db('viewer1'), `${EXPENSES}/e1`)))
  })

  it('hides expenses from staff without the grant, inactive staff and strangers', async () => {
    await assertFails(getDoc(doc(db('cashier1'), `${EXPENSES}/e1`)))
    await assertFails(getDoc(doc(db('gone1'), `${EXPENSES}/e1`)))
    await assertFails(getDoc(doc(db('stranger'), `${EXPENSES}/e1`)))
    await assertFails(getDoc(doc(testEnv.unauthenticatedContext().firestore(), `${EXPENSES}/e1`)))
  })

  it('lets the owner and a bookkeeper record an expense in their own name', async () => {
    await assertSucceeds(setDoc(doc(db('owner1'), `${EXPENSES}/new1`), expense('owner1')))
    await assertSucceeds(setDoc(doc(db('bookkeeper1'), `${EXPENSES}/new2`), expense('bookkeeper1')))
  })

  it('refuses expenses from view-only staff, or recorded in someone else’s name', async () => {
    await assertFails(setDoc(doc(db('viewer1'), `${EXPENSES}/new1`), expense('viewer1')))
    await assertFails(setDoc(doc(db('cashier1'), `${EXPENSES}/new1`), expense('cashier1')))
    await assertFails(setDoc(doc(db('bookkeeper1'), `${EXPENSES}/new1`), expense('owner1')))
  })

  it('refuses bad expense data', async () => {
    const bad: Array<Record<string, unknown>> = [
      { amount: 0 },
      { amount: -500 },
      { amount: '5000' },
      { amount: 1e13 },
      { category: 'yacht' },
      { spentOn: '1/12/2026' },
      { storeId: 's2' },
      { note: 'x'.repeat(301) },
      { createdAt: new Date('2020-01-01') },
      { approved: true },
      { updatedBy: 'owner1' },
    ]
    for (const [i, extra] of bad.entries()) {
      await assertFails(setDoc(doc(db('owner1'), `${EXPENSES}/bad${i}`), expense('owner1', extra)))
    }
  })

  it('lets a bookkeeper edit an expense, stamped with their name, but not who created it', async () => {
    await assertSucceeds(
      updateDoc(doc(db('bookkeeper1'), `${EXPENSES}/e1`), {
        amount: 85000,
        updatedBy: 'bookkeeper1',
        updatedByName: 'Tunde',
        updatedAt: serverTimestamp(),
      })
    )
    await assertFails(
      updateDoc(doc(db('bookkeeper1'), `${EXPENSES}/e1`), {
        amount: 85000,
        updatedBy: 'owner1',
        updatedAt: serverTimestamp(),
      })
    )
    await assertFails(
      updateDoc(doc(db('bookkeeper1'), `${EXPENSES}/e1`), {
        createdBy: 'bookkeeper1',
        updatedBy: 'bookkeeper1',
        updatedAt: serverTimestamp(),
      })
    )
    await assertFails(
      updateDoc(doc(db('viewer1'), `${EXPENSES}/e1`), {
        amount: 1,
        updatedBy: 'viewer1',
        updatedAt: serverTimestamp(),
      })
    )
  })

  it('lets only the owner and staff with delete remove an expense', async () => {
    await assertFails(deleteDoc(doc(db('viewer1'), `${EXPENSES}/e1`)))
    await assertFails(deleteDoc(doc(db('cashier1'), `${EXPENSES}/e1`)))
    await assertSucceeds(deleteDoc(doc(db('bookkeeper1'), `${EXPENSES}/e1`)))
  })

  describe('monthly repeating expenses', () => {
    it('follows the same view grant as expenses', async () => {
      await assertSucceeds(getDocs(collection(db('owner1'), RECURRING)))
      await assertSucceeds(getDoc(doc(db('viewer1'), `${RECURRING}/r1`)))
      await assertFails(getDoc(doc(db('cashier1'), `${RECURRING}/r1`)))
      await assertFails(getDoc(doc(db('gone1'), `${RECURRING}/r1`)))
      await assertFails(getDoc(doc(db('stranger'), `${RECURRING}/r1`)))
    })

    it('lets the owner and a bookkeeper set one up, but not view-only staff', async () => {
      await assertSucceeds(setDoc(doc(db('owner1'), `${RECURRING}/n1`), recurring('owner1')))
      await assertSucceeds(
        setDoc(doc(db('bookkeeper1'), `${RECURRING}/n2`), recurring('bookkeeper1'))
      )
      await assertFails(setDoc(doc(db('viewer1'), `${RECURRING}/n3`), recurring('viewer1')))
      await assertFails(setDoc(doc(db('bookkeeper1'), `${RECURRING}/n4`), recurring('owner1')))
    })

    it('refuses bad months, days and amounts', async () => {
      const bad = [
        { startMonth: '2026-13' },
        { startMonth: '2026-1' },
        { endMonth: '2026-09' }, // before it started
        { dayOfMonth: 0 },
        { dayOfMonth: 32 },
        { dayOfMonth: 1.5 },
        { amount: 0 },
        { category: 'holiday' },
        { surprise: true },
      ]
      for (const [i, extra] of bad.entries()) {
        await assertFails(
          setDoc(doc(db('owner1'), `${RECURRING}/bad${i}`), recurring('owner1', extra))
        )
      }
    })

    it('lets a bookkeeper stop one, and only delete with the delete grant', async () => {
      await assertSucceeds(
        updateDoc(doc(db('bookkeeper1'), `${RECURRING}/r1`), {
          endMonth: '2026-12',
          updatedBy: 'bookkeeper1',
          updatedByName: 'Tunde',
          updatedAt: serverTimestamp(),
        })
      )
      await assertFails(
        updateDoc(doc(db('viewer1'), `${RECURRING}/r1`), {
          endMonth: '2026-12',
          updatedBy: 'viewer1',
          updatedAt: serverTimestamp(),
        })
      )
      await assertFails(deleteDoc(doc(db('viewer1'), `${RECURRING}/r1`)))
      await assertSucceeds(deleteDoc(doc(db('owner1'), `${RECURRING}/r1`)))
    })
  })
})
