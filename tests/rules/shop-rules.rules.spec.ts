import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing'
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore'

const STORE = 'users/owner1/stores/s1'
const RULES = `${STORE}/shopRules`
const CONFIRMATIONS = `${STORE}/shopRuleConfirmations`
const TEXT = 'No refund after 7 days.'

const newRule = (createdBy: string, extra: Record<string, unknown> = {}) => ({
  storeId: 's1',
  text: TEXT,
  version: 1,
  active: true,
  createdBy,
  createdByName: 'Someone',
  createdAt: serverTimestamp(),
  ...extra,
})

const confirmation = (staffUid: string, extra: Record<string, unknown> = {}) => ({
  storeId: 's1',
  ruleId: 'r1',
  version: 1,
  text: TEXT,
  staffUid,
  staffName: 'Someone',
  confirmedAt: serverTimestamp(),
  ...extra,
})

const stamp = (updatedBy: string) => ({
  updatedBy,
  updatedByName: 'Someone',
  updatedAt: serverTimestamp(),
})

describe('firestore.rules: shop rules', () => {
  let testEnv: RulesTestEnvironment
  const as = (uid: string) => testEnv.authenticatedContext(uid).firestore()

  beforeAll(async () => {
    testEnv = await initializeTestEnvironment({
      projectId: 'storv-ui-test-shop-rules',
      firestore: { rules: readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8') },
    })
  })
  afterAll(() => testEnv.cleanup())

  beforeEach(async () => {
    await testEnv.clearFirestore()
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore()
      await setDoc(doc(db, 'users/owner1'), { uid: 'owner1', role: 'superAdmin' })
      // Same fields as POST /api/workspace/stores/create, plus the server's planTier
      await setDoc(doc(db, STORE), {
        ownerId: 'owner1',
        name: 'Main',
        description: '',
        address: '',
        phone: '',
        email: '',
        isActive: true,
        planTier: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      const members: Array<[string, Record<string, unknown>]> = [
        ['admin1', { status: 'active', admin: true }],
        ['staff1', { status: 'active' }],
        ['staff2', { status: 'active' }],
        ['gone1', { status: 'inactive' }],
      ]
      for (const [uid, data] of members) {
        await setDoc(doc(db, `${STORE}/members/${uid}`), { authUid: uid, role: 'staff', ...data })
      }
      const { createdAt: _createdAt, ...stored } = newRule('owner1')
      await setDoc(doc(db, `${RULES}/r1`), { ...stored, createdAt: new Date() })
      await setDoc(doc(db, `${RULES}/off1`), { ...stored, active: false, createdAt: new Date() })
      await setDoc(doc(db, `${CONFIRMATIONS}/r1_1_staff2`), {
        ...confirmation('staff2'),
        confirmedAt: new Date(),
      })
    })
  })

  it('lets the owner and a branch admin add rules, nobody else', async () => {
    await assertSucceeds(setDoc(doc(as('owner1'), `${RULES}/n1`), newRule('owner1')))
    await assertSucceeds(setDoc(doc(as('admin1'), `${RULES}/n2`), newRule('admin1')))
    await assertFails(setDoc(doc(as('staff1'), `${RULES}/n3`), newRule('staff1')))
    await assertFails(setDoc(doc(as('stranger'), `${RULES}/n4`), newRule('stranger')))
    await assertFails(setDoc(doc(as('owner1'), `${RULES}/n5`), newRule('admin1')))
    await assertFails(
      setDoc(doc(as('owner1'), `${RULES}/n6`), newRule('owner1', { text: 'x'.repeat(301) }))
    )
  })

  it('lets everyone active on the branch read rules', async () => {
    await assertSucceeds(getDocs(collection(as('staff1'), RULES)))
    await assertFails(getDocs(collection(as('gone1'), RULES)))
    await assertFails(getDocs(collection(as('stranger'), RULES)))
  })

  it('needs a new version for new wording, and only then', async () => {
    const ref = doc(as('owner1'), `${RULES}/r1`)
    await assertFails(updateDoc(ref, { text: 'New', ...stamp('owner1') }))
    await assertFails(updateDoc(ref, { version: 2, ...stamp('owner1') }))
    await assertSucceeds(updateDoc(ref, { text: 'New', version: 2, ...stamp('owner1') }))
    await assertSucceeds(updateDoc(ref, { active: false, ...stamp('owner1') }))
    await assertFails(
      updateDoc(doc(as('staff1'), `${RULES}/r1`), { active: true, ...stamp('staff1') })
    )
  })

  it('lets only the owner set how often staff are reminded', async () => {
    const change = { shopRuleReminderMinutes: 60, updatedAt: serverTimestamp() }
    await assertSucceeds(updateDoc(doc(as('owner1'), STORE), change))
    await assertFails(updateDoc(doc(as('admin1'), STORE), change))
    await assertFails(updateDoc(doc(as('staff1'), STORE), change))
  })

  it('never deletes a rule', async () => {
    await assertFails(deleteDoc(doc(as('owner1'), `${RULES}/r1`)))
  })

  it('lets staff confirm for themselves, in the exact current wording', async () => {
    const db = as('staff1')
    const ref = doc(db, `${CONFIRMATIONS}/r1_1_staff1`)
    await assertFails(setDoc(ref, confirmation('staff1', { text: 'Refunds any time' })))
    await assertFails(setDoc(ref, confirmation('staff1', { confirmedAt: new Date(0) })))
    await assertFails(setDoc(ref, confirmation('staff2')))
    await assertFails(
      setDoc(doc(db, `${CONFIRMATIONS}/r1_2_staff1`), confirmation('staff1', { version: 2 }))
    )
    await assertFails(setDoc(doc(db, `${CONFIRMATIONS}/other`), confirmation('staff1')))
    await assertFails(
      setDoc(doc(db, `${CONFIRMATIONS}/off1_1_staff1`), confirmation('staff1', { ruleId: 'off1' }))
    )
    await assertSucceeds(setDoc(ref, confirmation('staff1')))
  })

  it('stops the owner, former staff and strangers confirming for anyone', async () => {
    const id = `${CONFIRMATIONS}/r1_1_staff1`
    await assertFails(setDoc(doc(as('owner1'), id), confirmation('staff1')))
    await assertFails(
      setDoc(doc(as('gone1'), `${CONFIRMATIONS}/r1_1_gone1`), confirmation('gone1'))
    )
    await assertFails(
      setDoc(doc(as('stranger'), `${CONFIRMATIONS}/r1_1_stranger`), confirmation('stranger'))
    )
  })

  it('never changes or deletes a confirmation, even for the owner', async () => {
    for (const uid of ['owner1', 'admin1', 'staff2']) {
      const ref = doc(as(uid), `${CONFIRMATIONS}/r1_1_staff2`)
      await assertFails(updateDoc(ref, { staffName: 'Changed' }))
      await assertFails(deleteDoc(ref))
    }
  })

  it('shows everyone’s confirmations to the owner and admins, and staff only their own', async () => {
    await assertSucceeds(getDocs(collection(as('owner1'), CONFIRMATIONS)))
    await assertSucceeds(getDocs(collection(as('admin1'), CONFIRMATIONS)))
    await assertFails(getDocs(collection(as('staff1'), CONFIRMATIONS)))
    await assertSucceeds(
      getDocs(query(collection(as('staff1'), CONFIRMATIONS), where('staffUid', '==', 'staff1')))
    )
    await assertFails(
      getDocs(query(collection(as('staff1'), CONFIRMATIONS), where('staffUid', '==', 'staff2')))
    )
  })
})
