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
  Timestamp,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  setDoc,
  updateDoc,
} from 'firebase/firestore'

const DAY = 86_400_000

describe('firestore.rules: view only past the plan (planTier)', () => {
  let testEnv: RulesTestEnvironment

  beforeAll(async () => {
    testEnv = await initializeTestEnvironment({
      projectId: 'storv-ui-plan-tiers',
      firestore: { rules: readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8') },
    })
  })

  afterAll(async () => {
    await testEnv.cleanup()
  })

  beforeEach(async () => {
    await testEnv.clearFirestore()
  })

  async function seed(owner: Record<string, unknown> = { subscription: 'storvv_micro' }) {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      const db = context.firestore()
      await setDoc(doc(db, 'users/u1'), { uid: 'u1', role: 'superAdmin', ...owner })
      await setDoc(doc(db, 'users/u1/stores/s1'), { ownerId: 'u1', name: 'Ikeja', planTier: 0 })
      await setDoc(doc(db, 'users/u1/stores/s2'), { ownerId: 'u1', name: 'Lekki', planTier: 1 })
      await setDoc(doc(db, 'users/u1/stores/s3'), { ownerId: 'u1', name: 'Old store' })
      for (const [uid, planTier] of [
        ['staff1', 0],
        ['staff3', 2],
      ] as const) {
        await setDoc(doc(db, `users/u1/stores/s1/members/${uid}`), {
          authUid: uid,
          storeId: 's1',
          status: 'active',
          role: 'staff',
          planTier,
        })
      }
    })
  }

  // A plan-gated client write (sales themselves are server-recorded now).
  const sale = (uid: string, storeId: string, id = 'c1') =>
    setDoc(
      doc(
        testEnv.authenticatedContext(uid).firestore(),
        `users/u1/stores/${storeId}/customers/${id}`
      ),
      { storeId, name: 'Ada', createdBy: uid }
    )

  it('lets the owner sell in a store the plan covers, not in one past it', async () => {
    await seed()
    await assertSucceeds(sale('u1', 's1'))
    await assertFails(sale('u1', 's2'))
  })

  it('unlocks the moment the owner upgrades', async () => {
    await seed({ subscription: 'storvv_medium' })
    await assertSucceeds(sale('u1', 's2'))
  })

  it('covers a second store on Medium only for owners who had it before the change', async () => {
    await seed({ subscription: 'storvv_medium', planTerms: 2 })
    await assertSucceeds(sale('u1', 's1'))
    await assertFails(sale('u1', 's2'))
    await assertSucceeds(sale('staff1', 's1', 'c2'))
    await seed({ subscription: 'storvv_enterprise', planTerms: 2 })
    await assertSucceeds(sale('u1', 's2', 'c3'))
  })

  it('does not let an owner change their plan terms', async () => {
    await seed({ subscription: 'storvv_medium', planTerms: 2 })
    const db = testEnv.authenticatedContext('u1').firestore()
    await assertFails(updateDoc(doc(db, 'users/u1'), { planTerms: 1 }))
    await assertFails(updateDoc(doc(db, 'users/u1'), { planTerms: deleteField() }))
  })

  it('treats a running trial as Enterprise, and an ended one as Micro', async () => {
    await seed({
      subscription: 'storvv_micro',
      trialEndsAt: Timestamp.fromMillis(Date.now() + 10 * DAY),
    })
    await assertSucceeds(sale('u1', 's2'))
    await seed({
      subscription: 'storvv_micro',
      trialEndsAt: Timestamp.fromMillis(Date.now() - DAY),
    })
    await assertFails(sale('u1', 's2', 'c2'))
  })

  it('leaves stores without a saved tier alone', async () => {
    await seed()
    await assertSucceeds(sale('u1', 's3'))
  })

  it('does not unfreeze a branch past the plan when its store doc is deleted', async () => {
    await seed()
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'users/u1/stores/s2/members/staff2'), {
        authUid: 'staff2',
        storeId: 's2',
        status: 'active',
        role: 'manager',
        planTier: 0,
      })
    })
    await assertFails(sale('staff2', 's2'))
    await assertSucceeds(
      deleteDoc(doc(testEnv.authenticatedContext('u1').firestore(), 'users/u1/stores/s2'))
    )
    await assertFails(sale('u1', 's2'))
    await assertFails(sale('staff2', 's2', 'c2'))
  })

  it('stops staff past the staff count, keeps the rest', async () => {
    await seed({ subscription: 'storvv_medium' })
    await assertSucceeds(sale('staff1', 's1'))
    await assertFails(sale('staff3', 's1', 'c2'))
    await seed({ subscription: 'storvv_enterprise' })
    await assertSucceeds(sale('staff3', 's1', 'c3'))
  })

  it('still lets everyone look', async () => {
    await seed()
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'users/u1/stores/s2/receipts/old'), {
        storeId: 's2',
        total: 500,
      })
    })
    await assertSucceeds(
      getDoc(doc(testEnv.authenticatedContext('u1').firestore(), 'users/u1/stores/s2/receipts/old'))
    )
  })

  it('does not let the owner change a tier, but other store edits still work', async () => {
    await seed()
    const db = testEnv.authenticatedContext('u1').firestore()
    await assertFails(updateDoc(doc(db, 'users/u1/stores/s2'), { planTier: 0 }))
    await assertSucceeds(updateDoc(doc(db, 'users/u1/stores/s2'), { name: 'Lekki Phase 1' }))
  })

  it('leaves branches and memberships to the server, which enforces the plan limits', async () => {
    await seed()
    const db = testEnv.authenticatedContext('u1').firestore()
    // A client-made branch or membership has no tier and would count as within plan.
    await assertFails(setDoc(doc(db, 'users/u1/stores/s5'), { ownerId: 'u1', name: 'New' }))
    await assertFails(
      setDoc(doc(db, 'users/u1/stores/s1/members/extra'), { authUid: 'extra', status: 'active' })
    )
    await assertFails(updateDoc(doc(db, 'users/u1/stores/s1/members/staff3'), { status: 'active' }))
    await assertFails(deleteDoc(doc(db, 'users/u1/stores/s1/members/staff3')))
  })
})
