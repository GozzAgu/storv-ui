import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'

type Listener = {
  query: { path: string; ordered: boolean; filters: string[] }
  onNext: (snap: unknown) => void
  onError: (error: { code?: string; message?: string }) => void
  unsubscribe: ReturnType<typeof vi.fn>
}
const listeners: Listener[] = []
const getDocs = vi.fn()
const currentUser = { uid: 'u1' }
let storeId = 'store1'

vi.mock('firebase/firestore', () => ({
  collection: vi.fn(),
  doc: vi.fn(),
  setDoc: vi.fn(),
  getDoc: vi.fn(),
  getDocs,
  updateDoc: vi.fn(),
  deleteDoc: vi.fn(),
  where: vi.fn((field: string) => `where:${field}`),
  orderBy: vi.fn(() => 'orderBy'),
  query: vi.fn((ref: { path: string }, ...constraints: unknown[]) => ({
    path: ref.path,
    ordered: constraints.includes('orderBy'),
    filters: constraints.filter((c) => String(c).startsWith('where:')),
  })),
  serverTimestamp: vi.fn(),
  Timestamp: { fromDate: (d: Date) => d },
  onSnapshot: vi.fn((q: Listener['query'], onNext, onError) => {
    const unsubscribe = vi.fn()
    listeners.push({ query: q, onNext, onError, unsubscribe })
    return unsubscribe
  }),
}))
vi.mock('~/composables/useFirestore', () => ({
  useFirestore: () => ({ getFirestoreInstance: () => ({}) }),
}))
vi.mock('~/composables/useFirestorePaths', () => ({
  getReceiptsCollection: (_db: unknown, owner: string, store: string) => ({
    path: `users/${owner}/stores/${store}/receipts`,
  }),
  getReceiptDocument: vi.fn(),
  getQueryUserId: async () => 'owner',
}))
vi.mock('~/composables/useCurrentStore', () => ({ getCurrentStoreId: async () => storeId }))
vi.mock('~/stores/auth', () => ({ useAuthStore: () => ({ currentUser }) }))
vi.mock('~/stores/user', () => ({ useUserStore: () => ({ userData: { role: 'superAdmin' } }) }))
vi.mock('~/stores/staff', () => ({ useStaffStore: () => ({}) }))
vi.mock('~/stores/customers', () => ({ useCustomersStore: () => ({}) }))
vi.mock('~/stores/notifications', () => ({ useNotificationsStore: () => ({}) }))
vi.mock('~/composables/usePermissions', () => ({ usePermissions: () => ({}) }))
vi.mock('~/composables/usePreferences', () => ({ usePreferences: () => ({}) }))
vi.mock('~/composables/useLoyalty', () => ({ useLoyalty: () => ({}) }))
vi.mock('~/utils/demo-mode', () => ({ isDemoModeActive: () => false }))

function snapshot(ids: string[], extra: Record<string, unknown> = {}) {
  return {
    docs: ids.map((id, i) => ({
      id,
      data: () => ({
        createdBy: 'owner',
        items: [],
        total: 100,
        date: new Date(2026, 0, i + 1),
        ...extra,
      }),
    })),
  }
}

const all = { scope: 'all' } as const

async function receiptsStore() {
  const { useReceiptsStore, stopLiveReceipts } = await import('~/stores/receipts')
  return { store: useReceiptsStore(), stopLiveReceipts }
}

/** Let the store's awaits run until it has opened its listener. */
async function settle() {
  for (let i = 0; i < 20; i++) await Promise.resolve()
  await new Promise((resolve) => setTimeout(resolve, 0))
}

describe('receipts live listener', () => {
  beforeEach(() => {
    vi.resetModules()
    setActivePinia(createPinia())
    listeners.length = 0
    getDocs.mockReset()
    storeId = 'store1'
  })

  it('opens one listener and serves later fetches, forced or not, from it', async () => {
    const { store, stopLiveReceipts } = await receiptsStore()
    const first = store.fetchReceipts(all)
    await settle()
    expect(listeners).toHaveLength(1)
    expect(listeners[0]!.query).toEqual({
      path: 'users/owner/stores/store1/receipts',
      ordered: true,
      filters: ['where:createdBy'],
    })

    listeners[0]!.onNext(snapshot(['a', 'b']))
    await first
    expect(store.receipts.map((r) => r.id)).toEqual(['b', 'a'])

    await store.fetchReceipts(all)
    await store.fetchReceipts({ force: true, scope: 'all' })
    expect(listeners).toHaveLength(1)
    expect(getDocs).not.toHaveBeenCalled()
    stopLiveReceipts()
  })

  it('keeps a sale commission on the receipt the list shows', async () => {
    const { store, stopLiveReceipts } = await receiptsStore()
    const first = store.fetchReceipts(all)
    await settle()
    listeners[0]!.onNext(
      snapshot(['a'], {
        total: 630_000,
        commissionAmount: 15_000,
        commissionExcluded: true,
        commissionStatus: 'owed',
        commissionOwedToName: 'Agent',
      })
    )
    await first
    const sale = store.receipts[0]!
    expect(sale.commissionAmount).toBe(15_000)
    expect(sale.commissionExcluded).toBe(true)
    expect(sale.commissionStatus).toBe('owed')
    expect(sale.commissionOwedToName).toBe('Agent')
    expect(sale.total).toBe(630_000)
    stopLiveReceipts()
  })

  it('pushes later changes into the list without another fetch', async () => {
    const { store, stopLiveReceipts } = await receiptsStore()
    const first = store.fetchReceipts(all)
    await settle()
    listeners[0]!.onNext(snapshot(['a']))
    await first

    listeners[0]!.onNext(snapshot(['a', 'b', 'c']))
    expect(store.receipts).toHaveLength(3)
    stopLiveReceipts()
  })

  it('restores the list from the listener when something cleared it', async () => {
    const { store, stopLiveReceipts } = await receiptsStore()
    const first = store.fetchReceipts(all)
    await settle()
    listeners[0]!.onNext(snapshot(['a', 'b']))
    await first

    store.receipts = []
    await store.fetchReceipts(all)
    expect(store.receipts).toHaveLength(2)
    expect(listeners).toHaveLength(1)
    stopLiveReceipts()
  })

  it('moves the listener when the store changes', async () => {
    const { store, stopLiveReceipts } = await receiptsStore()
    const first = store.fetchReceipts(all)
    await settle()
    listeners[0]!.onNext(snapshot(['a']))
    await first

    storeId = 'store2'
    const second = store.fetchReceipts(all)
    await settle()
    expect(listeners).toHaveLength(2)
    expect(listeners[0]!.unsubscribe).toHaveBeenCalledOnce()
    expect(listeners[1]!.query.path).toBe('users/owner/stores/store2/receipts')
    listeners[1]!.onNext(snapshot(['x']))
    await second
    expect(store.receipts.map((r) => r.id)).toEqual(['x'])

    // A late snapshot from the old store's listener must not overwrite the new list
    listeners[0]!.onNext(snapshot(['a', 'b']))
    expect(store.receipts.map((r) => r.id)).toEqual(['x'])
    stopLiveReceipts()
  })

  it('falls back to an unordered listener when the index is missing', async () => {
    const { store, stopLiveReceipts } = await receiptsStore()
    const first = store.fetchReceipts(all)
    await settle()
    listeners[0]!.onError({ code: 'failed-precondition', message: 'needs an index' })
    expect(listeners).toHaveLength(2)
    expect(listeners[1]!.query.ordered).toBe(false)

    listeners[1]!.onNext(snapshot(['a', 'b']))
    await first
    expect(store.receipts.map((r) => r.id)).toEqual(['b', 'a'])
    expect(store.error).toBeNull()
    stopLiveReceipts()
  })

  it('stops listening on sign-out and listens afresh next time', async () => {
    const { store, stopLiveReceipts } = await receiptsStore()
    const first = store.fetchReceipts(all)
    await settle()
    listeners[0]!.onNext(snapshot(['a']))
    await first

    stopLiveReceipts()
    expect(listeners[0]!.unsubscribe).toHaveBeenCalledOnce()

    const again = store.fetchReceipts(all)
    await settle()
    expect(listeners).toHaveLength(2)
    listeners[1]!.onNext(snapshot(['a']))
    await again
    stopLiveReceipts()
  })

  it('loads recent sales plus open balances by default, and merges them', async () => {
    const { store, stopLiveReceipts } = await receiptsStore()
    const first = store.fetchReceipts()
    await settle()
    expect(listeners).toHaveLength(2)
    expect(listeners[0]!.query.filters).toEqual(['where:createdBy', 'where:createdAt'])
    expect(listeners[1]!.query.filters).toEqual(['where:createdBy', 'where:status'])

    listeners[0]!.onNext(snapshot(['a', 'b']))
    listeners[1]!.onNext(snapshot(['old', 'b'], { status: 'balance_due' }))
    await first
    expect(store.receipts.map((r) => r.id).sort()).toEqual(['a', 'b', 'old'])
    // The windowed copy wins for a sale in both lists
    expect(store.receipts.find((r) => r.id === 'b')!.status).toBe('completed')
    stopLiveReceipts()
  })

  it('widens to the whole history when a screen asks for it, then keeps it', async () => {
    const { loadedReceiptsScope } = await import('~/stores/receipts')
    const { store, stopLiveReceipts } = await receiptsStore()
    const first = store.fetchReceipts()
    await settle()
    listeners[0]!.onNext(snapshot(['a']))
    listeners[1]!.onNext(snapshot([]))
    await first
    expect(loadedReceiptsScope()).toBe('recent')

    const wide = store.fetchReceipts(all)
    await settle()
    expect(listeners).toHaveLength(3)
    expect(listeners[0]!.unsubscribe).toHaveBeenCalledOnce()
    expect(listeners[1]!.unsubscribe).toHaveBeenCalledOnce()
    expect(listeners[2]!.query.filters).toEqual(['where:createdBy'])
    listeners[2]!.onNext(snapshot(['a', 'z']))
    await wide
    expect(loadedReceiptsScope()).toBe('all')

    // A later narrow request is served by the wider listener
    await store.fetchReceipts()
    expect(listeners).toHaveLength(3)
    expect(store.receipts).toHaveLength(2)
    stopLiveReceipts()
  })
})
