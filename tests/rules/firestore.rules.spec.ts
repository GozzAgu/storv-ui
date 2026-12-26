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
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore'

describe('firestore.rules', () => {
  let testEnv: RulesTestEnvironment

  beforeAll(async () => {
    testEnv = await initializeTestEnvironment({
      projectId: 'storv-ui-test',
      firestore: {
        rules: readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8'),
      },
    })
  })

  afterAll(async () => {
    await testEnv.cleanup()
  })

  beforeEach(async () => {
    await testEnv.clearFirestore()
  })

  async function seedOwner(
    context: Parameters<RulesTestEnvironment['withSecurityRulesDisabled']>[0] extends (
      c: infer C
    ) => unknown
      ? C
      : never,
    userId: string,
    subscription: string
  ) {
    await setDoc(doc(context.firestore(), `users/${userId}`), {
      uid: userId,
      email: `${userId}@example.com`,
      name: 'Owner',
      role: 'superAdmin',
      subscription,
      hasCompletedOnboarding: true,
      hasCompletedTutorial: false,
    })
  }

  async function seedStore(
    context: Parameters<RulesTestEnvironment['withSecurityRulesDisabled']>[0] extends (
      c: infer C
    ) => unknown
      ? C
      : never,
    userId: string,
    storeId: string
  ) {
    await setDoc(doc(context.firestore(), `users/${userId}/stores/${storeId}`), {
      ownerId: userId,
      storeId,
      name: 'Main store',
    })
  }

  it('allows super admin to read own store doc', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'users/u1/stores/s1'), {
        ownerId: 'u1',
        createdBy: 'u1',
        name: 'Main store',
      })
    })

    const db = testEnv.authenticatedContext('u1').firestore()
    await assertSucceeds(getDoc(doc(db, 'users/u1/stores/s1')))
  })

  it('denies random user from reading another owner store doc', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'users/u1/stores/s1'), { ownerId: 'u1' })
    })

    const db = testEnv.authenticatedContext('u2').firestore()
    await assertFails(getDoc(doc(db, 'users/u1/stores/s1')))
  })

  it('denies unauthenticated read of store doc', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'users/u1/stores/s1'), { ownerId: 'u1' })
    })

    const db = testEnv.unauthenticatedContext().firestore()
    await assertFails(getDoc(doc(db, 'users/u1/stores/s1')))
  })

  it('allows owner to read own user doc', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'users/u1'), {
        uid: 'u1',
        email: 'a@b.com',
        name: 'Owner',
        role: 'superAdmin',
        subscription: 'storvv_micro',
        hasCompletedOnboarding: true,
        hasCompletedTutorial: false,
      })
    })

    const db = testEnv.authenticatedContext('u1').firestore()
    await assertSucceeds(getDoc(doc(db, 'users/u1')))
  })

  it('denies other users from reading owner user doc', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'users/u1'), {
        uid: 'u1',
        email: 'a@b.com',
        name: 'Owner',
        role: 'superAdmin',
        subscription: 'storvv_micro',
        hasCompletedOnboarding: true,
        hasCompletedTutorial: false,
      })
    })

    const db = testEnv.authenticatedContext('u2').firestore()
    await assertFails(getDoc(doc(db, 'users/u1')))
  })

  it('denies even active staff from reading the owner user doc (legacy 2FA secret, billing refs)', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'users/u1'), {
        uid: 'u1',
        email: 'a@b.com',
        name: 'Owner',
        role: 'superAdmin',
        subscription: 'storvv_enterprise',
        twoFactorSecret: 'LEGACYSECRET',
        hasCompletedOnboarding: true,
        hasCompletedTutorial: false,
      })
      await setDoc(doc(context.firestore(), 'users/u1/workspaceMembers/staff1'), {
        authUid: 'staff1',
        storeId: 's1',
        status: 'active',
      })
      await setDoc(doc(context.firestore(), 'users/u1/stores/s1/members/staff1'), {
        status: 'active',
        role: 'manager',
      })
    })

    const db = testEnv.authenticatedContext('staff1').firestore()
    await assertFails(getDoc(doc(db, 'users/u1')))
  })

  it('denies inactive workspace members from reading owner user doc', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'users/u1'), {
        uid: 'u1',
        email: 'a@b.com',
        name: 'Owner',
        role: 'superAdmin',
        subscription: 'storvv_enterprise',
        hasCompletedOnboarding: true,
        hasCompletedTutorial: false,
      })
      await setDoc(doc(context.firestore(), 'users/u1/workspaceMembers/staff1'), {
        authUid: 'staff1',
        storeId: 's1',
        status: 'inactive',
      })
    })

    const db = testEnv.authenticatedContext('staff1').firestore()
    await assertFails(getDoc(doc(db, 'users/u1')))
  })

  it('denies client updates to subscription field', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'users/u1'), {
        uid: 'u1',
        email: 'a@b.com',
        name: 'Owner',
        role: 'superAdmin',
        subscription: 'storvv_micro',
        hasCompletedOnboarding: true,
        hasCompletedTutorial: false,
      })
    })

    const db = testEnv.authenticatedContext('u1').firestore()
    await assertFails(
      setDoc(doc(db, 'users/u1'), { subscription: 'storvv_enterprise' }, { merge: true })
    )
  })

  it('denies Micro plan from creating a sales lead', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_micro')
      await seedStore(context, 'u1', 's1')
    })

    const db = testEnv.authenticatedContext('u1').firestore()
    await assertFails(
      setDoc(doc(db, 'users/u1/stores/s1/salesLeads/lead1'), {
        storeId: 's1',
        customerName: 'Jane Doe',
        productName: 'iPhone 15',
        source: 'walk_in',
        status: 'new',
        estimatedValue: 0,
        createdBy: 'u1',
      })
    )
  })

  it('allows Medium plan owner to create a sales lead', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_medium')
      await seedStore(context, 'u1', 's1')
    })

    const db = testEnv.authenticatedContext('u1').firestore()
    await assertSucceeds(
      setDoc(doc(db, 'users/u1/stores/s1/salesLeads/lead1'), {
        storeId: 's1',
        customerName: 'Jane Doe',
        productName: 'iPhone 15',
        source: 'walk_in',
        status: 'new',
        estimatedValue: 0,
        createdBy: 'u1',
      })
    )
  })

  it('denies Micro plan from writing customer balance ledger docs', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_micro')
      await seedStore(context, 'u1', 's1')
    })

    const db = testEnv.authenticatedContext('u1').firestore()
    await assertFails(
      setDoc(doc(db, 'users/u1/stores/s1/customerAccounts/cust1'), {
        storeId: 's1',
        customerId: 'cust1',
        balance: 0,
      })
    )
  })

  it('denies Micro plan from writing activity logs', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_micro')
      await seedStore(context, 'u1', 's1')
    })

    const db = testEnv.authenticatedContext('u1').firestore()
    await assertFails(
      setDoc(doc(db, 'users/u1/stores/s1/activityLogs/log1'), {
        storeId: 's1',
        userId: 'u1',
        userDisplayName: 'Owner',
        action: 'created',
        entityType: 'item',
        entityId: 'item1',
        entityName: 'Widget',
      })
    )
  })

  it('denies Micro plan from creating store transfers', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_micro')
      await seedStore(context, 'u1', 's1')
    })

    const db = testEnv.authenticatedContext('u1').firestore()
    await assertFails(
      setDoc(doc(db, 'users/u1/storeTransfers/t1'), {
        createdBy: 'u1',
        fromStoreId: 's1',
        toStoreId: 's2',
      })
    )
  })

  it("does not give today's Medium transfers, but lets it read stock loans", async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_medium')
      await updateDoc(doc(context.firestore(), 'users/u1'), { planTerms: 2 })
      await seedStore(context, 'u1', 's1')
      await setDoc(doc(context.firestore(), 'users/u1/stores/s1/sellerLoanOuts/l1'), {
        storeId: 's1',
        status: 'active',
      })
    })

    const db = testEnv.authenticatedContext('u1').firestore()
    await assertFails(
      setDoc(doc(db, 'users/u1/storeTransfers/t1'), {
        createdBy: 'u1',
        fromStoreId: 's1',
        toStoreId: 's2',
      })
    )
    await assertSucceeds(getDoc(doc(db, 'users/u1/stores/s1/sellerLoanOuts/l1')))
  })

  it('lets a Medium owner from before the change request a store transfer', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_medium')
      await seedStore(context, 'u1', 's1')
    })

    const db = testEnv.authenticatedContext('u1').firestore()
    await assertSucceeds(
      setDoc(doc(db, 'users/u1/storeTransfers/t1'), {
        createdBy: 'u1',
        fromStoreId: 's1',
        toStoreId: 's2',
      })
    )
  })

  async function seedMember(
    context: Parameters<RulesTestEnvironment['withSecurityRulesDisabled']>[0] extends (
      c: infer C
    ) => unknown
      ? C
      : never,
    ownerId: string,
    storeId: string,
    memberUid: string,
    role: string,
    canManageInventory = false,
    canManageReceipts = false
  ) {
    await setDoc(
      doc(context.firestore(), `users/${ownerId}/stores/${storeId}/members/${memberUid}`),
      {
        authUid: memberUid,
        role,
        status: 'active',
        ...(canManageInventory ? { canManageInventory: true } : {}),
        ...(canManageReceipts ? { canManageReceipts: true } : {}),
      }
    )
  }

  it('allows Enterprise plan owner to create store transfers', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_enterprise')
      await seedStore(context, 'u1', 's1')
    })

    const db = testEnv.authenticatedContext('u1').firestore()
    await assertSucceeds(
      setDoc(doc(db, 'users/u1/storeTransfers/t1'), {
        createdBy: 'u1',
        fromStoreId: 's1',
        toStoreId: 's2',
      })
    )
  })

  it('only lets a client request a transfer; approvals and stock moves go through the server', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_enterprise')
      await seedStore(context, 'u1', 's1')
      await setDoc(doc(context.firestore(), 'users/u1/storeTransfers/t0'), {
        createdBy: 'u1',
        sourceStoreId: 's1',
        destinationStoreId: 's2',
        status: 'in_transit',
      })
    })
    const db = testEnv.authenticatedContext('u1').firestore()
    const request = { createdBy: 'u1', sourceStoreId: 's1', destinationStoreId: 's2' }
    await assertSucceeds(
      setDoc(doc(db, 'users/u1/storeTransfers/t1'), { ...request, status: 'pending_approval' })
    )
    // A new transfer cannot skip the receiving branch's approval or claim it was given.
    await assertFails(
      setDoc(doc(db, 'users/u1/storeTransfers/t2'), { ...request, status: 'completed' })
    )
    await assertFails(
      setDoc(doc(db, 'users/u1/storeTransfers/t3'), {
        ...request,
        status: 'pending_approval',
        receivedBy: 'u1',
      })
    )
    // Not even the owner changes a transfer directly.
    await assertFails(updateDoc(doc(db, 'users/u1/storeTransfers/t0'), { status: 'completed' }))
    await assertFails(deleteDoc(doc(db, 'users/u1/storeTransfers/t0')))
  })

  it('stops clients from forging approval notifications', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_enterprise')
      await seedStore(context, 'u1', 's1')
    })
    const db = testEnv.authenticatedContext('u1').firestore()
    for (const type of ['transfer_awaiting_receipt', 'stock_loan_approved']) {
      await assertFails(
        setDoc(doc(db, `users/u1/stores/s1/notifications/${type}`), {
          type,
          title: 'Forged',
          message: 'Forged',
          userId: 'u1',
          read: false,
        })
      )
    }
  })

  it('allows manager with canManageInventory to create inventory folder', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_medium')
      await seedStore(context, 'u1', 's1')
      await seedMember(context, 'u1', 's1', 'mgr1', 'manager', true)
    })

    const db = testEnv.authenticatedContext('mgr1').firestore()
    await assertSucceeds(
      setDoc(doc(db, 'users/u1/stores/s1/inventoryFolders/f1'), {
        storeId: 's1',
        name: 'Phones',
        createdBy: 'mgr1',
      })
    )
  })

  it('denies manager without canManageInventory from creating inventory folder', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_medium')
      await seedStore(context, 'u1', 's1')
      await seedMember(context, 'u1', 's1', 'mgr1', 'manager', false)
    })

    const db = testEnv.authenticatedContext('mgr1').firestore()
    await assertFails(
      setDoc(doc(db, 'users/u1/stores/s1/inventoryFolders/f1'), {
        storeId: 's1',
        name: 'Phones',
        createdBy: 'mgr1',
      })
    )
  })

  it('denies staff from creating inventory folder even with canManageInventory flag', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_medium')
      await seedStore(context, 'u1', 's1')
      await seedMember(context, 'u1', 's1', 'staff1', 'staff', true)
    })

    const db = testEnv.authenticatedContext('staff1').firestore()
    await assertFails(
      setDoc(doc(db, 'users/u1/stores/s1/inventoryFolders/f1'), {
        storeId: 's1',
        name: 'Phones',
        createdBy: 'staff1',
      })
    )
  })

  it('denies plain staff creating a swap-in item directly (the sale route creates it)', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_medium')
      await seedStore(context, 'u1', 's1')
      await seedMember(context, 'u1', 's1', 'staff1', 'staff', false)
    })

    const db = testEnv.authenticatedContext('staff1').firestore()
    await assertFails(
      setDoc(doc(db, 'users/u1/stores/s1/inventoryItems/swap1'), {
        storeId: 's1',
        folderId: 'f1',
        name: 'iPhone 13',
        swapIn: true,
        createdBy: 'u1',
      })
    )
  })

  it('denies plain staff creating a regular inventory item', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_medium')
      await seedStore(context, 'u1', 's1')
      await seedMember(context, 'u1', 's1', 'staff1', 'staff', false)
    })

    const db = testEnv.authenticatedContext('staff1').firestore()
    await assertFails(
      setDoc(doc(db, 'users/u1/stores/s1/inventoryItems/i1'), {
        storeId: 's1',
        folderId: 'f1',
        name: 'iPhone 13',
        createdBy: 'u1',
      })
    )
  })

  it('denies plain staff linking a swap-in item themselves (the sale route links it)', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_medium')
      await seedStore(context, 'u1', 's1')
      await seedMember(context, 'u1', 's1', 'staff1', 'staff', false)
      await setDoc(doc(context.firestore(), 'users/u1/stores/s1/inventoryItems/swap1'), {
        storeId: 's1',
        folderId: 'f1',
        name: 'iPhone 13',
        swapIn: true,
      })
    })

    const db = testEnv.authenticatedContext('staff1').firestore()
    const ref = doc(db, 'users/u1/stores/s1/inventoryItems/swap1')
    await assertFails(updateDoc(ref, { swapInReceiptId: 'r1' }))
    await assertFails(updateDoc(ref, { swapInReceiptId: 'r2' }))
    await assertFails(updateDoc(ref, { name: 'Renamed' }))
  })

  it('allows owner to update activationFunnel on own user doc', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_micro')
    })

    const db = testEnv.authenticatedContext('u1').firestore()
    await assertSucceeds(
      setDoc(
        doc(db, 'users/u1'),
        {
          activationFunnel: {
            signedUpAt: '2026-01-01T00:00:00.000Z',
            firstLoginAt: '2026-01-02T00:00:00.000Z',
          },
        },
        { merge: true }
      )
    )
  })

  it('allows store member to create inventory audit log on Micro plan', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_micro')
      await seedStore(context, 'u1', 's1')
      await seedMember(context, 'u1', 's1', 'staff1', 'staff', false)
    })

    const db = testEnv.authenticatedContext('staff1').firestore()
    await assertSucceeds(
      setDoc(doc(db, 'users/u1/stores/s1/inventoryAuditLogs/log1'), {
        storeId: 's1',
        userId: 'staff1',
        action: 'price_change',
        itemId: 'item1',
        itemName: 'Widget',
        field: 'price',
        previousValue: 100,
        newValue: 120,
        createdAt: new Date().toISOString(),
      })
    )
  })

  it('denies non-member from reading inventory audit logs', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_micro')
      await seedStore(context, 'u1', 's1')
      await setDoc(doc(context.firestore(), 'users/u1/stores/s1/inventoryAuditLogs/log1'), {
        storeId: 's1',
        userId: 'u1',
        action: 'price_change',
        itemId: 'item1',
        itemName: 'Widget',
        field: 'price',
        previousValue: 100,
        newValue: 120,
      })
    })

    const db = testEnv.authenticatedContext('u2').firestore()
    await assertFails(getDoc(doc(db, 'users/u1/stores/s1/inventoryAuditLogs/log1')))
  })

  async function seedCompletedReceipt(
    context: Parameters<RulesTestEnvironment['withSecurityRulesDisabled']>[0] extends (
      c: infer C
    ) => unknown
      ? C
      : never,
    ownerId: string,
    storeId: string,
    receiptId: string
  ) {
    await setDoc(
      doc(context.firestore(), `users/${ownerId}/stores/${storeId}/receipts/${receiptId}`),
      {
        receiptNumber: 'R-1',
        customerName: 'Jane Doe',
        customerEmail: 'jane@example.com',
        items: [{ itemId: 'i1', quantity: 1, price: 100, itemName: 'Widget' }],
        itemsCount: 1,
        total: 100,
        paymentMethod: 'cash',
        status: 'completed',
        folderId: 'f1',
        itemIds: ['i1'],
        storeId,
        createdBy: ownerId,
      }
    )
  }

  it('denies staff with the refund grant refunding directly (POST /api/sales/refund does it)', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_medium')
      await seedStore(context, 'u1', 's1')
      await seedMember(context, 'u1', 's1', 'staff1', 'staff', false, true)
      await seedCompletedReceipt(context, 'u1', 's1', 'r1')
    })

    const db = testEnv.authenticatedContext('staff1').firestore()
    await assertFails(
      updateDoc(doc(db, 'users/u1/stores/s1/receipts/r1'), {
        status: 'refunded',
        refundReason: 'Customer changed their mind',
        notes: 'Returned: Customer changed their mind',
        updatedAt: new Date().toISOString(),
      })
    )
  })

  it('denies staff without canManageReceipts from refunding a completed receipt', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_medium')
      await seedStore(context, 'u1', 's1')
      await seedMember(context, 'u1', 's1', 'staff1', 'staff', false, false)
      await seedCompletedReceipt(context, 'u1', 's1', 'r1')
    })

    const db = testEnv.authenticatedContext('staff1').firestore()
    await assertFails(
      updateDoc(doc(db, 'users/u1/stores/s1/receipts/r1'), {
        status: 'refunded',
        refundReason: 'Customer changed their mind',
        updatedAt: new Date().toISOString(),
      })
    )
  })

  it('denies staff granted canManageReceipts from changing items/total while refunding', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_medium')
      await seedStore(context, 'u1', 's1')
      await seedMember(context, 'u1', 's1', 'staff1', 'staff', false, true)
      await seedCompletedReceipt(context, 'u1', 's1', 'r1')
    })

    const db = testEnv.authenticatedContext('staff1').firestore()
    await assertFails(
      updateDoc(doc(db, 'users/u1/stores/s1/receipts/r1'), {
        status: 'refunded',
        refundReason: 'Customer changed their mind',
        total: 1,
        updatedAt: new Date().toISOString(),
      })
    )
  })

  // --- Permission-matrix ("permissions" map) path: exercises members docs that have already
  // been migrated to the new per-module grant shape, alongside the legacy-fallback tests above
  // which exercise un-migrated docs. Both paths must authorize consistently.

  async function seedMemberWithPermissions(
    context: Parameters<RulesTestEnvironment['withSecurityRulesDisabled']>[0] extends (
      c: infer C
    ) => unknown
      ? C
      : never,
    ownerId: string,
    storeId: string,
    memberUid: string,
    permissions: Record<string, Record<string, boolean>>
  ) {
    await setDoc(
      doc(context.firestore(), `users/${ownerId}/stores/${storeId}/members/${memberUid}`),
      {
        authUid: memberUid,
        status: 'active',
        permissions,
      }
    )
  }

  const FULL_PRODUCTS = { view: true, create: true, edit: true, delete: true }
  const EMPTY_PRODUCTS = { view: true, create: false, edit: false, delete: false }
  const EMPTY_RECEIPTS = { view: true, create: true, edit: false, delete: false, refund: false }

  it('permission-map: allows create when products.create is granted, with no role field at all', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_medium')
      await seedStore(context, 'u1', 's1')
      await seedMemberWithPermissions(context, 'u1', 's1', 'grantee1', {
        products: FULL_PRODUCTS,
        receipts: EMPTY_RECEIPTS,
      })
    })

    const db = testEnv.authenticatedContext('grantee1').firestore()
    await assertSucceeds(
      setDoc(doc(db, 'users/u1/stores/s1/inventoryFolders/f1'), {
        storeId: 's1',
        name: 'Phones',
        createdBy: 'grantee1',
      })
    )
  })

  it('permission-map: denies create when products.create is not granted (view-only)', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_medium')
      await seedStore(context, 'u1', 's1')
      await seedMemberWithPermissions(context, 'u1', 's1', 'viewer1', {
        products: EMPTY_PRODUCTS,
        receipts: EMPTY_RECEIPTS,
      })
    })

    const db = testEnv.authenticatedContext('viewer1').firestore()
    await assertFails(
      setDoc(doc(db, 'users/u1/stores/s1/inventoryFolders/f1'), {
        storeId: 's1',
        name: 'Phones',
        createdBy: 'viewer1',
      })
    )
  })

  it('permission-map: products actions are split per-action (create granted, delete denied)', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_medium')
      await seedStore(context, 'u1', 's1')
      await seedMemberWithPermissions(context, 'u1', 's1', 'creator1', {
        products: { view: true, create: true, edit: true, delete: false },
        receipts: EMPTY_RECEIPTS,
      })
      await setDoc(doc(context.firestore(), 'users/u1/stores/s1/inventoryFolders/f1'), {
        storeId: 's1',
        name: 'Phones',
        createdBy: 'u1',
      })
    })

    const db = testEnv.authenticatedContext('creator1').firestore()
    await assertSucceeds(
      setDoc(doc(db, 'users/u1/stores/s1/inventoryFolders/f2'), {
        storeId: 's1',
        name: 'Tablets',
        createdBy: 'creator1',
      })
    )
    await assertFails(deleteDoc(doc(db, 'users/u1/stores/s1/inventoryFolders/f1')))
  })

  it('permission-map: a receipts.refund grant no longer refunds with a client write', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_medium')
      await seedStore(context, 'u1', 's1')
      await seedMemberWithPermissions(context, 'u1', 's1', 'refunder1', {
        products: EMPTY_PRODUCTS,
        receipts: { view: true, create: true, edit: false, delete: false, refund: true },
      })
      await seedCompletedReceipt(context, 'u1', 's1', 'r1')
    })

    const db = testEnv.authenticatedContext('refunder1').firestore()
    await assertFails(
      updateDoc(doc(db, 'users/u1/stores/s1/receipts/r1'), {
        status: 'refunded',
        refundReason: 'Customer changed their mind',
        notes: 'Returned: Customer changed their mind',
        updatedAt: new Date().toISOString(),
      })
    )
  })

  it('permission-map: denies refund without receipts.refund, even with receipts.edit false', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_medium')
      await seedStore(context, 'u1', 's1')
      await seedMemberWithPermissions(context, 'u1', 's1', 'plain1', {
        products: EMPTY_PRODUCTS,
        receipts: EMPTY_RECEIPTS,
      })
      await seedCompletedReceipt(context, 'u1', 's1', 'r1')
    })

    const db = testEnv.authenticatedContext('plain1').firestore()
    await assertFails(
      updateDoc(doc(db, 'users/u1/stores/s1/receipts/r1'), {
        status: 'refunded',
        refundReason: 'Customer changed their mind',
        updatedAt: new Date().toISOString(),
      })
    )
  })

  it('sale edits: even receipts.edit holders and the owner cannot change customer details or the audit trail directly', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_medium')
      await seedStore(context, 'u1', 's1')
      await seedMemberWithPermissions(context, 'u1', 's1', 'editor1', {
        products: EMPTY_PRODUCTS,
        receipts: { view: true, create: true, edit: true, delete: false, refund: false },
      })
      await seedCompletedReceipt(context, 'u1', 's1', 'r1')
    })

    for (const uid of ['editor1', 'u1']) {
      const db = testEnv.authenticatedContext(uid).firestore()
      const ref = doc(db, 'users/u1/stores/s1/receipts/r1')
      await assertFails(updateDoc(ref, { customerName: 'Someone Else' }))
      await assertFails(updateDoc(ref, { notes: 'quietly changed' }))
      await assertFails(updateDoc(ref, { edited: false }))
      await assertFails(updateDoc(ref, { lastEditedByName: 'Owner' }))
    }
  })

  it('sale edits: the edit history is readable by store members and never writable from the app', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_medium')
      await seedStore(context, 'u1', 's1')
      await seedMemberWithPermissions(context, 'u1', 's1', 'editor2', {
        products: EMPTY_PRODUCTS,
        receipts: { view: true, create: true, edit: true, delete: false, refund: false },
      })
      await seedCompletedReceipt(context, 'u1', 's1', 'r1')
      await setDoc(doc(context.firestore(), 'users/u1/stores/s1/receipts/r1/edits/e1'), {
        reason: 'Typo in name',
        changes: [{ field: 'customerName', from: 'Jane Doe', to: 'Jane Dough' }],
      })
    })

    for (const uid of ['editor2', 'u1']) {
      const db = testEnv.authenticatedContext(uid).firestore()
      const ref = doc(db, 'users/u1/stores/s1/receipts/r1/edits/e1')
      await assertSucceeds(getDoc(ref))
      await assertFails(updateDoc(ref, { reason: 'changed' }))
      await assertFails(deleteDoc(ref))
      await assertFails(
        setDoc(doc(db, 'users/u1/stores/s1/receipts/r1/edits/e2'), { reason: 'forged' })
      )
    }
    const outsider = testEnv.authenticatedContext('stranger').firestore()
    await assertFails(getDoc(doc(outsider, 'users/u1/stores/s1/receipts/r1/edits/e1')))
  })

  it('permission-map: no member can create a receipt directly (POST /api/sales/create records sales)', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_medium')
      await seedStore(context, 'u1', 's1')
      await seedMemberWithPermissions(context, 'u1', 's1', 'plain2', {
        products: EMPTY_PRODUCTS,
        receipts: EMPTY_RECEIPTS,
      })
    })

    const db = testEnv.authenticatedContext('plain2').firestore()
    await assertFails(
      setDoc(doc(db, 'users/u1/stores/s1/receipts/r2'), {
        receiptNumber: 'R-2',
        customerName: 'Jane Doe',
        customerEmail: 'jane@example.com',
        items: [{ itemId: 'i1', quantity: 1, price: 100, itemName: 'Widget' }],
        itemsCount: 1,
        total: 100,
        paymentMethod: 'cash',
        status: 'completed',
        folderId: 'f1',
        itemIds: ['i1'],
        storeId: 's1',
        createdBy: 'plain2',
      })
    )
  })

  it('allows anonymous read of published storefront profile and listed items only', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await setDoc(doc(context.firestore(), 'storefronts/demo-shop'), {
        slug: 'demo-shop',
        isPublished: true,
        ownerUid: 'u1',
        storeId: 's1',
        displayName: 'Demo Shop',
      })
      await setDoc(doc(context.firestore(), 'storefronts/hidden-shop'), {
        slug: 'hidden-shop',
        isPublished: false,
        ownerUid: 'u1',
        storeId: 's1',
        displayName: 'Hidden',
      })
      await setDoc(doc(context.firestore(), 'storefrontListings/demo-shop/items/i1'), {
        id: 'i1',
        isListed: true,
        title: 'Phone',
        price: 100,
        availability: 'available',
        ownerUid: 'u1',
        storeId: 's1',
        sourceItemId: 'i1',
        sourceFolderId: 'f1',
        categoryPath: 'Phones',
        categoryName: 'Phones',
        attributes: [],
        searchText: 'phone',
        sortPrice: 100,
      })
      await setDoc(doc(context.firestore(), 'storefrontListings/demo-shop/items/i2'), {
        id: 'i2',
        isListed: false,
        title: 'Hidden item',
        price: 50,
        availability: 'unavailable',
        ownerUid: 'u1',
        storeId: 's1',
        sourceItemId: 'i2',
        sourceFolderId: 'f1',
        categoryPath: 'Phones',
        categoryName: 'Phones',
        attributes: [],
        searchText: 'hidden',
        sortPrice: 50,
      })
    })

    const anon = testEnv.unauthenticatedContext().firestore()
    // Shoppers read through /api/storefront, so direct reads (which would show the owner and
    // store ids) are closed even for published shops, signed in or not.
    await assertFails(getDoc(doc(anon, 'storefronts/demo-shop')))
    await assertFails(getDoc(doc(anon, 'storefronts/hidden-shop')))
    await assertFails(getDoc(doc(anon, 'storefrontListings/demo-shop/items/i1')))
    await assertFails(getDoc(doc(anon, 'storefrontListings/demo-shop/items/i2')))
    const stranger = testEnv.authenticatedContext('someone-else').firestore()
    await assertFails(getDoc(doc(stranger, 'storefronts/demo-shop')))
    await assertFails(getDoc(doc(stranger, 'storefrontListings/demo-shop/items/i1')))

    const owner = testEnv.authenticatedContext('u1').firestore()
    await assertSucceeds(getDoc(doc(owner, 'storefronts/hidden-shop')))
    await assertSucceeds(getDoc(doc(owner, 'storefrontListings/demo-shop/items/i2')))
  })

  it('denies anonymous read of private inventory even when storefront exists', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_micro')
      await seedStore(context, 'u1', 's1')
      await setDoc(doc(context.firestore(), 'users/u1/stores/s1/inventoryItems/i1'), {
        name: 'Secret',
        price: 1,
        unitCost: 999,
        serialNo: 'IMEI',
        folderId: 'f1',
        storeId: 's1',
        createdBy: 'u1',
      })
    })

    const anon = testEnv.unauthenticatedContext().firestore()
    await assertFails(getDoc(doc(anon, 'users/u1/stores/s1/inventoryItems/i1')))
  })

  it('allows store owner to write storefront config and projections', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_micro')
      await seedStore(context, 'u1', 's1')
    })

    const db = testEnv.authenticatedContext('u1').firestore()
    await assertSucceeds(
      setDoc(doc(db, 'users/u1/stores/s1/storefrontConfig/settings'), {
        enabled: true,
        slug: 'owner-shop',
        displayName: 'Owner Shop',
        listAvailableOnly: true,
        folderPublish: {},
        itemOverrides: {},
      })
    )
    await assertSucceeds(
      setDoc(doc(db, 'storefronts/owner-shop'), {
        slug: 'owner-shop',
        isPublished: true,
        ownerUid: 'u1',
        storeId: 's1',
        displayName: 'Owner Shop',
      })
    )
    await assertSucceeds(
      setDoc(doc(db, 'storefrontListings/owner-shop/items/i9'), {
        id: 'i9',
        isListed: true,
        title: 'Item',
        price: 10,
        availability: 'available',
        ownerUid: 'u1',
        storeId: 's1',
        sourceItemId: 'i9',
        sourceFolderId: 'f1',
        categoryPath: 'X',
        categoryName: 'X',
        attributes: [],
        searchText: 'item',
        sortPrice: 10,
      })
    )
  })

  it('only lets a branch publish the storefront name its own settings chose', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_micro')
      await seedStore(context, 'u1', 's1')
      await setDoc(doc(context.firestore(), 'users/u1/stores/s1/storefrontConfig/settings'), {
        enabled: true,
        slug: 'owner-shop',
      })
      await seedOwner(context, 'u2', 'storvv_micro')
    })
    const profile = (slug: string, ownerUid: string, storeId: string) => ({
      slug,
      isPublished: true,
      ownerUid,
      storeId,
      displayName: 'Shop',
    })
    const owner = testEnv.authenticatedContext('u1').firestore()
    // A brand name the branch never chose, or a reserved word
    await assertFails(
      setDoc(doc(owner, 'storefronts/victimbrand'), profile('victimbrand', 'u1', 's1'))
    )
    await assertFails(setDoc(doc(owner, 'storefronts/admin'), profile('admin', 'u1', 's1')))
    // A store that doesn't exist (a fresh sign-up squatting with a made-up store id)
    const squatter = testEnv.authenticatedContext('u2').firestore()
    await assertFails(
      setDoc(doc(squatter, 'storefronts/victimbrand'), profile('victimbrand', 'u2', 'x'))
    )
    // The name the settings chose works
    await assertSucceeds(
      setDoc(doc(owner, 'storefronts/owner-shop'), profile('owner-shop', 'u1', 's1'))
    )
  })

  it('denies listings under a storefront owned by someone else', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_micro')
      await seedStore(context, 'u1', 's1')
      await seedOwner(context, 'u2', 'storvv_micro')
      await seedStore(context, 'u2', 's2')
      await setDoc(doc(context.firestore(), 'storefronts/victim-shop'), {
        slug: 'victim-shop',
        isPublished: true,
        ownerUid: 'u1',
        storeId: 's1',
        displayName: 'Victim',
      })
      await setDoc(doc(context.firestore(), 'storefrontListings/victim-shop/items/planted'), {
        id: 'planted',
        isListed: true,
        ownerUid: 'u2',
        storeId: 's2',
      })
    })
    const listing = (ownerUid: string, storeId: string, id: string) => ({
      id,
      isListed: true,
      title: 'Item',
      price: 10,
      availability: 'available',
      ownerUid,
      storeId,
    })

    const attacker = testEnv.authenticatedContext('u2').firestore()
    await assertFails(
      setDoc(
        doc(attacker, 'storefrontListings/victim-shop/items/fake'),
        listing('u2', 's2', 'fake')
      )
    )
    await assertFails(
      setDoc(
        doc(attacker, 'storefrontListings/no-such-shop/items/fake'),
        listing('u2', 's2', 'fake')
      )
    )
    await assertFails(
      setDoc(doc(attacker, 'storefrontListings/victim-shop/items/planted'), {
        ...listing('u2', 's2', 'planted'),
        title: 'Changed',
      })
    )

    const owner = testEnv.authenticatedContext('u1').firestore()
    await assertSucceeds(
      setDoc(doc(owner, 'storefrontListings/victim-shop/items/mine'), listing('u1', 's1', 'mine'))
    )
    await assertSucceeds(deleteDoc(doc(owner, 'storefrontListings/victim-shop/items/planted')))
  })

  it('allows store members to read storefront inquiries but denies client writes', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_micro')
      await seedStore(context, 'u1', 's1')
      await setDoc(doc(context.firestore(), 'users/u1/stores/s1/storefrontInquiries/inq1'), {
        id: 'inq1',
        type: 'contact',
        status: 'pending',
        customerName: 'Ada',
        customerPhone: '+2348012345678',
        listingId: 'i1',
        listingTitle: 'Phone',
        sourceItemId: 'i1',
        storefrontSlug: 'demo',
        storeId: 's1',
        ownerUid: 'u1',
      })
    })

    const owner = testEnv.authenticatedContext('u1').firestore()
    await assertSucceeds(getDoc(doc(owner, 'users/u1/stores/s1/storefrontInquiries/inq1')))
    await assertFails(
      setDoc(doc(owner, 'users/u1/stores/s1/storefrontInquiries/inq2'), {
        id: 'inq2',
        type: 'reserve',
        status: 'pending',
        customerName: 'Bob',
        customerPhone: '+2348099999999',
        listingId: 'i1',
        listingTitle: 'Phone',
        sourceItemId: 'i1',
        storefrontSlug: 'demo',
        storeId: 's1',
        ownerUid: 'u1',
      })
    )

    const anon = testEnv.unauthenticatedContext().firestore()
    await assertFails(getDoc(doc(anon, 'users/u1/stores/s1/storefrontInquiries/inq1')))
  })

  it('allows store members to read storefront analytics but denies client writes', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await seedOwner(context, 'u1', 'storvv_micro')
      await seedStore(context, 'u1', 's1')
      await setDoc(doc(context.firestore(), 'users/u1/stores/s1/storefrontAnalytics/summary'), {
        storeViews: 3,
        productViews: 5,
      })
    })

    const owner = testEnv.authenticatedContext('u1').firestore()
    await assertSucceeds(getDoc(doc(owner, 'users/u1/stores/s1/storefrontAnalytics/summary')))
    await assertFails(
      setDoc(
        doc(owner, 'users/u1/stores/s1/storefrontAnalytics/summary'),
        { storeViews: 99 },
        { merge: true }
      )
    )

    const anon = testEnv.unauthenticatedContext().firestore()
    await assertFails(getDoc(doc(anon, 'users/u1/stores/s1/storefrontAnalytics/summary')))
  })

  // Field allowlists must also cover fields being added or removed (affectedKeys, not changedKeys).
  describe('narrow update carve-outs reject added and removed fields', () => {
    it('inventory sale: plain staff cannot mark stock sold at all', async () => {
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await seedOwner(context, 'u1', 'storvv_medium')
        await seedStore(context, 'u1', 's1')
        await seedMember(context, 'u1', 's1', 'staff1', 'staff', false)
        await setDoc(doc(context.firestore(), 'users/u1/stores/s1/inventoryItems/i1'), {
          storeId: 's1',
          folderId: 'f1',
          name: 'iPhone 13',
          price: 500,
        })
      })

      const db = testEnv.authenticatedContext('staff1').firestore()
      const ref = doc(db, 'users/u1/stores/s1/inventoryItems/i1')
      await assertFails(updateDoc(ref, { dateOut: new Date(), discountAmount: 400 }))
      await assertFails(updateDoc(ref, { dateOut: new Date(), price: deleteField() }))
      await assertFails(updateDoc(ref, { dateOut: new Date(), updatedAt: new Date() }))
    })

    it('swap-in link: plain staff cannot add other fields with the receipt link', async () => {
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await seedOwner(context, 'u1', 'storvv_medium')
        await seedStore(context, 'u1', 's1')
        await seedMember(context, 'u1', 's1', 'staff1', 'staff', false)
        await setDoc(doc(context.firestore(), 'users/u1/stores/s1/inventoryItems/swap1'), {
          storeId: 's1',
          folderId: 'f1',
          name: 'iPhone 13',
          swapIn: true,
        })
      })

      const db = testEnv.authenticatedContext('staff1').firestore()
      const ref = doc(db, 'users/u1/stores/s1/inventoryItems/swap1')
      await assertFails(updateDoc(ref, { swapInReceiptId: 'r1', discountAmount: 10 }))
    })

    it('staff refund: cannot add new fields while refunding', async () => {
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await seedOwner(context, 'u1', 'storvv_medium')
        await seedStore(context, 'u1', 's1')
        await seedMember(context, 'u1', 's1', 'staff1', 'staff', false, true)
        await seedCompletedReceipt(context, 'u1', 's1', 'r1')
      })

      const db = testEnv.authenticatedContext('staff1').firestore()
      await assertFails(
        updateDoc(doc(db, 'users/u1/stores/s1/receipts/r1'), {
          status: 'refunded',
          refundReason: 'Changed mind',
          refundedAmount: 100000,
        })
      )
    })

    it('balance payment: staff cannot record a payment with a client write', async () => {
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await seedOwner(context, 'u1', 'storvv_medium')
        await seedStore(context, 'u1', 's1')
        await seedMember(context, 'u1', 's1', 'staff1', 'staff', false)
        await setDoc(doc(context.firestore(), 'users/u1/stores/s1/receipts/r2'), {
          storeId: 's1',
          status: 'balance_due',
          total: 1000,
          amountPaid: 400,
          balanceDue: 600,
          payments: [],
          customerName: 'Jane',
        })
      })

      const db = testEnv.authenticatedContext('staff1').firestore()
      const ref = doc(db, 'users/u1/stores/s1/receipts/r2')
      await assertFails(updateDoc(ref, { amountPaid: 1000, balanceDue: 0, discount: 600 }))
      await assertFails(updateDoc(ref, { amountPaid: 1000, balanceDue: 0, total: deleteField() }))
      await assertFails(
        updateDoc(ref, {
          amountPaid: 1000,
          balanceDue: 0,
          status: 'completed',
          completedAt: new Date(),
          updatedAt: new Date(),
        })
      )
    })

    it('stock loan: POS staff cannot mark a loan sold (managers do it through the server)', async () => {
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await seedOwner(context, 'u1', 'storvv_enterprise')
        await seedStore(context, 'u1', 's1')
        await seedMember(context, 'u1', 's1', 'staff1', 'staff', false)
        await setDoc(doc(context.firestore(), 'users/u1/stores/s1/sellerLoanOuts/l1'), {
          storeId: 's1',
          status: 'active',
          lines: [{ inventoryItemId: 'i1', folderId: 'f1' }],
        })
      })

      const db = testEnv.authenticatedContext('staff1').firestore()
      const ref = doc(db, 'users/u1/stores/s1/sellerLoanOuts/l1')
      await assertFails(
        updateDoc(ref, { status: 'sold', soldAt: new Date(), updatedAt: new Date() })
      )
    })
  })

  describe('branch admins', () => {
    type Ctx = Parameters<Parameters<RulesTestEnvironment['withSecurityRulesDisabled']>[0]>[0]

    async function seedBranches(
      context: Ctx,
      opts: {
        adminGrants?: Record<string, boolean>
        status?: string
        products?: typeof FULL_PRODUCTS
        multiStoreSync?: typeof FULL_PRODUCTS
      } = {}
    ) {
      const fs = context.firestore()
      await seedOwner(context, 'u1', 'storvv_enterprise')
      await seedStore(context, 'u1', 's1')
      await seedStore(context, 'u1', 's2')
      await setDoc(doc(fs, 'users/u1/stores/s1/members/admin1'), {
        authUid: 'admin1',
        status: opts.status ?? 'active',
        admin: true,
        ...(opts.adminGrants ? { adminGrants: opts.adminGrants } : {}),
        permissions: {
          products: opts.products ?? EMPTY_PRODUCTS,
          receipts: EMPTY_RECEIPTS,
          ...(opts.multiStoreSync ? { multiStoreSync: opts.multiStoreSync } : {}),
        },
      })
      await setDoc(doc(fs, 'users/u1/stores/s1/members/staff1'), {
        authUid: 'staff1',
        status: 'active',
        permissions: { products: EMPTY_PRODUCTS, receipts: EMPTY_RECEIPTS },
      })
      await setDoc(doc(fs, 'users/u1/workspaceMembers/admin1'), {
        authUid: 'admin1',
        storeId: 's1',
        status: opts.status ?? 'active',
        admin: true,
      })
      for (const storeId of ['s1', 's2']) {
        await setDoc(doc(fs, `users/u1/stores/${storeId}/departments/d1`), {
          name: 'Sales',
          storeId,
          createdBy: 'u1',
          staffCount: 1,
        })
        await setDoc(doc(fs, `users/u1/stores/${storeId}/departments/d1/staff/st1`), {
          authUid: 'staff1',
          email: 'staff1@example.com',
          createdBy: 'u1',
          status: 'active',
        })
        await setDoc(doc(fs, `users/u1/stores/${storeId}/inventoryFolders/f1`), {
          storeId,
          name: 'Phones',
          createdBy: 'u1',
        })
      }
      await setDoc(doc(fs, 'users/u1/stores/s1/receipts/r1'), { storeId: 's1', total: 100 })
    }

    it('uses the module actions their stored matrix grants', async () => {
      await testEnv.withSecurityRulesDisabled((context) =>
        seedBranches(context, { products: FULL_PRODUCTS })
      )
      const db = testEnv.authenticatedContext('admin1').firestore()
      await assertSucceeds(
        setDoc(doc(db, 'users/u1/stores/s1/inventoryFolders/f1'), {
          storeId: 's1',
          name: 'Phones',
          createdBy: 'admin1',
        })
      )
    })

    it('loses a module action the owner turned off, despite the admin flag', async () => {
      await testEnv.withSecurityRulesDisabled((context) => seedBranches(context))
      const db = testEnv.authenticatedContext('admin1').firestore()
      await assertFails(
        setDoc(doc(db, 'users/u1/stores/s1/inventoryFolders/f1'), {
          storeId: 's1',
          name: 'Phones',
          createdBy: 'admin1',
        })
      )
    })

    it('does not get payment records from the admin flag', async () => {
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await seedBranches(context)
        await setDoc(doc(context.firestore(), 'users/u1/stores/s1/payments/p1'), {
          storeId: 's1',
          recordedBy: 'someone-else',
        })
      })
      const db = testEnv.authenticatedContext('admin1').firestore()
      await assertFails(getDoc(doc(db, 'users/u1/stores/s1/payments/p1')))
    })

    it('reads the branch roster: members, departments and staff', async () => {
      await testEnv.withSecurityRulesDisabled((context) => seedBranches(context))
      const db = testEnv.authenticatedContext('admin1').firestore()
      await assertSucceeds(getDoc(doc(db, 'users/u1/stores/s1/members/staff1')))
      await assertSucceeds(getDoc(doc(db, 'users/u1/stores/s1/departments/d1')))
      await assertSucceeds(getDoc(doc(db, 'users/u1/stores/s1/departments/d1/staff/st1')))
    })

    it('a regular member still cannot read other members', async () => {
      await testEnv.withSecurityRulesDisabled((context) => seedBranches(context))
      const db = testEnv.authenticatedContext('staff1').firestore()
      await assertFails(getDoc(doc(db, 'users/u1/stores/s1/members/admin1')))
    })

    it('a regular member can read their own staff record, so admin changes reach them live', async () => {
      await testEnv.withSecurityRulesDisabled((context) => seedBranches(context))
      const db = testEnv.authenticatedContext('staff1').firestore()
      await assertSucceeds(getDoc(doc(db, 'users/u1/stores/s1/departments/d1/staff/st1')))
    })

    it('has no access to another branch', async () => {
      await testEnv.withSecurityRulesDisabled((context) => seedBranches(context))
      const db = testEnv.authenticatedContext('admin1').firestore()
      await assertFails(getDoc(doc(db, 'users/u1/stores/s2/departments/d1')))
      await assertFails(getDoc(doc(db, 'users/u1/stores/s2/departments/d1/staff/st1')))
      await assertFails(
        setDoc(doc(db, 'users/u1/stores/s2/departments/d2'), { name: 'X', createdBy: 'u1' })
      )
    })

    it('manages departments, which stay owned by the store owner', async () => {
      await testEnv.withSecurityRulesDisabled((context) => seedBranches(context))
      const db = testEnv.authenticatedContext('admin1').firestore()
      await assertSucceeds(
        setDoc(doc(db, 'users/u1/stores/s1/departments/d2'), {
          name: 'Repairs',
          storeId: 's1',
          createdBy: 'u1',
          staffCount: 0,
        })
      )
      await assertSucceeds(
        updateDoc(doc(db, 'users/u1/stores/s1/departments/d2'), { name: 'Fixes' })
      )
      await assertFails(
        setDoc(doc(db, 'users/u1/stores/s1/departments/d3'), { name: 'Mine', createdBy: 'admin1' })
      )
      await assertFails(
        updateDoc(doc(db, 'users/u1/stores/s1/departments/d2'), { createdBy: 'admin1' })
      )
      await assertSucceeds(deleteDoc(doc(db, 'users/u1/stores/s1/departments/d2')))
    })

    it('cannot write member or staff records directly (server routes only)', async () => {
      await testEnv.withSecurityRulesDisabled((context) => seedBranches(context))
      const db = testEnv.authenticatedContext('admin1').firestore()
      await assertFails(updateDoc(doc(db, 'users/u1/stores/s1/members/staff1'), { admin: true }))
      await assertFails(
        updateDoc(doc(db, 'users/u1/stores/s1/members/staff1'), {
          'permissions.financials': { view: true },
        })
      )
      await assertFails(
        updateDoc(doc(db, 'users/u1/stores/s1/members/admin1'), {
          'adminGrants.deleteSales': true,
        })
      )
      await assertFails(
        updateDoc(doc(db, 'users/u1/stores/s1/departments/d1/staff/st1'), { position: 'Boss' })
      )
      await assertFails(
        setDoc(doc(db, 'users/u1/stores/s1/departments/d1/staff/new1'), {
          authUid: 'x',
          createdBy: 'u1',
        })
      )
    })

    it('cannot delete sales without the owner’s delete-sales grant', async () => {
      await testEnv.withSecurityRulesDisabled((context) => seedBranches(context))
      const db = testEnv.authenticatedContext('admin1').firestore()
      await assertFails(deleteDoc(doc(db, 'users/u1/stores/s1/receipts/r1')))
    })

    it('never deletes sales directly, even with the grant (the server route does it)', async () => {
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await seedBranches(context, { adminGrants: { deleteSales: true } })
        await setDoc(doc(context.firestore(), 'users/u1/stores/s1/receipts/r2'), {
          storeId: 's1',
          paymentSummary: { paid: 100 },
        })
      })
      const db = testEnv.authenticatedContext('admin1').firestore()
      await assertFails(deleteDoc(doc(db, 'users/u1/stores/s1/receipts/r1')))
      await assertFails(deleteDoc(doc(db, 'users/u1/stores/s1/receipts/r2')))
      await assertFails(
        deleteDoc(
          doc(testEnv.authenticatedContext('u1').firestore(), 'users/u1/stores/s1/receipts/r1')
        )
      )
    })

    it('loses everything once deactivated', async () => {
      await testEnv.withSecurityRulesDisabled((context) =>
        seedBranches(context, { status: 'inactive', adminGrants: { deleteSales: true } })
      )
      const db = testEnv.authenticatedContext('admin1').firestore()
      await assertFails(getDoc(doc(db, 'users/u1/stores/s1/members/staff1')))
      await assertFails(deleteDoc(doc(db, 'users/u1/stores/s1/receipts/r1')))
    })

    it('cannot read the owner’s account doc', async () => {
      await testEnv.withSecurityRulesDisabled((context) => seedBranches(context))
      const db = testEnv.authenticatedContext('admin1').firestore()
      await assertFails(getDoc(doc(db, 'users/u1')))
    })

    it('cannot request a transfer the owner left off, even with the stock-transfers extra', async () => {
      await testEnv.withSecurityRulesDisabled((context) =>
        seedBranches(context, {
          adminGrants: { stockTransfers: true },
          multiStoreSync: { view: true, create: false, edit: false, delete: false },
        })
      )
      const db = testEnv.authenticatedContext('admin1').firestore()
      await assertFails(
        setDoc(doc(db, 'users/u1/storeTransfers/t1'), {
          sourceStoreId: 's1',
          destinationStoreId: 's2',
          folderId: 'f1',
          destinationFolderId: 'f1',
          createdBy: 'admin1',
          status: 'pending_approval',
          items: [],
        })
      )
    })

    it('reads other branches’ names and categories when given the stock-transfers extra', async () => {
      await testEnv.withSecurityRulesDisabled((context) =>
        seedBranches(context, {
          adminGrants: { stockTransfers: true },
          multiStoreSync: FULL_PRODUCTS,
        })
      )
      const db = testEnv.authenticatedContext('admin1').firestore()
      await assertSucceeds(getDoc(doc(db, 'users/u1/stores/s2')))
      await assertSucceeds(getDoc(doc(db, 'users/u1/stores/s2/inventoryFolders/f1')))
      await assertSucceeds(
        setDoc(doc(db, 'users/u1/storeTransfers/t1'), {
          sourceStoreId: 's1',
          destinationStoreId: 's2',
          folderId: 'f1',
          destinationFolderId: 'f1',
          createdBy: 'admin1',
          status: 'pending_approval',
          items: [],
        })
      )
    })

    it('sees another branch’s stock for transfers but cannot change it', async () => {
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await seedBranches(context, {
          adminGrants: { stockTransfers: true },
          multiStoreSync: FULL_PRODUCTS,
        })
        await setDoc(doc(context.firestore(), 'users/u1/stores/s2/inventoryItems/i1'), {
          name: 'iPhone 13',
          folderId: 'f1',
          storeId: 's2',
          quantity: 3,
        })
      })
      const db = testEnv.authenticatedContext('admin1').firestore()
      const other = 'users/u1/stores/s2/inventoryItems'
      await assertSucceeds(getDoc(doc(db, `${other}/i1`)))
      // Stock only moves between branches when the receiving branch approves, on the server.
      await assertFails(updateDoc(doc(db, `${other}/i1`), { quantity: 99 }))
      await assertFails(deleteDoc(doc(db, `${other}/i1`)))
      await assertFails(
        setDoc(doc(db, `${other}/i2`), { name: 'Planted', folderId: 'f1', storeId: 's2' })
      )
    })

    it('cannot read another branch’s categories without the stock-transfers extra', async () => {
      await testEnv.withSecurityRulesDisabled((context) => seedBranches(context))
      const db = testEnv.authenticatedContext('admin1').firestore()
      await assertFails(getDoc(doc(db, 'users/u1/stores/s2')))
      await assertFails(getDoc(doc(db, 'users/u1/stores/s2/inventoryFolders/f1')))
    })

    it('sees transfers into and out of their branch without the stock-transfers extra, read-only', async () => {
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await seedBranches(context)
        const fs = context.firestore()
        await seedStore(context, 'u1', 's3')
        const base = { folderId: 'f1', destinationFolderId: 'f1', createdBy: 'u1', items: [] }
        await setDoc(doc(fs, 'users/u1/storeTransfers/out1'), {
          ...base,
          sourceStoreId: 's1',
          destinationStoreId: 's2',
          status: 'in_transit',
        })
        await setDoc(doc(fs, 'users/u1/storeTransfers/in1'), {
          ...base,
          sourceStoreId: 's2',
          destinationStoreId: 's1',
          status: 'pending_approval',
        })
        await setDoc(doc(fs, 'users/u1/storeTransfers/other1'), {
          ...base,
          sourceStoreId: 's2',
          destinationStoreId: 's3',
          status: 'pending_approval',
        })
      })
      const db = testEnv.authenticatedContext('admin1').firestore()
      await assertSucceeds(getDoc(doc(db, 'users/u1/storeTransfers/out1')))
      await assertSucceeds(getDoc(doc(db, 'users/u1/storeTransfers/in1')))
      await assertSucceeds(
        getDocs(
          query(collection(db, 'users/u1/storeTransfers'), where('sourceStoreId', '==', 's1'))
        )
      )
      await assertSucceeds(
        getDocs(
          query(collection(db, 'users/u1/storeTransfers'), where('destinationStoreId', '==', 's1'))
        )
      )
      // Not a transfer touching their branch.
      await assertFails(getDoc(doc(db, 'users/u1/storeTransfers/other1')))
      // Seeing is not changing.
      await assertFails(updateDoc(doc(db, 'users/u1/storeTransfers/in1'), { status: 'in_transit' }))
      await assertFails(deleteDoc(doc(db, 'users/u1/storeTransfers/out1')))
      await assertFails(
        setDoc(doc(db, 'users/u1/storeTransfers/new1'), {
          sourceStoreId: 's1',
          destinationStoreId: 's2',
          folderId: 'f1',
          destinationFolderId: 'f1',
          createdBy: 'admin1',
          status: 'pending_approval',
          items: [],
        })
      )
      // Still no access to the other branch's own records.
      await assertFails(getDoc(doc(db, 'users/u1/stores/s2')))

      // Regular staff and deactivated admins see none of it.
      const staff = testEnv.authenticatedContext('staff1').firestore()
      await assertFails(getDoc(doc(staff, 'users/u1/storeTransfers/out1')))
    })

    it('a deactivated admin loses sight of transfers', async () => {
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await seedBranches(context, { status: 'inactive' })
        await setDoc(doc(context.firestore(), 'users/u1/storeTransfers/out1'), {
          sourceStoreId: 's1',
          destinationStoreId: 's2',
          createdBy: 'u1',
          status: 'in_transit',
          items: [],
        })
      })
      const db = testEnv.authenticatedContext('admin1').firestore()
      await assertFails(getDoc(doc(db, 'users/u1/storeTransfers/out1')))
    })

    it('a regular staff member still cannot read another branch’s categories', async () => {
      await testEnv.withSecurityRulesDisabled((context) => seedBranches(context))
      const db = testEnv.authenticatedContext('staff1').firestore()
      await assertFails(getDoc(doc(db, 'users/u1/stores/s2/inventoryFolders/f1')))
    })
  })
  describe('demo walkthrough requests and activity', () => {
    beforeEach(async () => {
      await testEnv.withSecurityRulesDisabled(async (context) => {
        await setDoc(doc(context.firestore(), 'demoLeads/l1'), { name: 'Ada', phone: '+234' })
        await setDoc(doc(context.firestore(), 'demoSessions/s1'), { visitorId: 'v1' })
      })
    })

    it('no visitor or signed-in user can read, add or change them', async () => {
      for (const db of [
        testEnv.unauthenticatedContext().firestore(),
        testEnv.authenticatedContext('u1').firestore(),
      ]) {
        await assertFails(getDoc(doc(db, 'demoLeads/l1')))
        await assertFails(getDoc(doc(db, 'demoSessions/s1')))
        await assertFails(setDoc(doc(db, 'demoLeads/l2'), { name: 'Spam' }))
        await assertFails(setDoc(doc(db, 'demoSessions/s2'), { visitorId: 'v2' }))
        await assertFails(updateDoc(doc(db, 'demoLeads/l1'), { status: 'won' }))
        await assertFails(getDocs(collection(db, 'demoLeads')))
      }
    })
  })
})
