import { beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'

const auth = reactive<{ currentUser: { uid: string } | null }>({ currentUser: null })
const user = reactive<{ userData: Record<string, unknown> | null; fetchUserData: () => void }>({
  userData: null,
  fetchUserData: () => {},
})
const backend = {
  owner: 'owner',
  doc: null as Record<string, unknown> | null,
  context: null as Record<string, unknown> | null,
  fails: false,
}
const updateUserDocument = vi.fn()

vi.mock('~/stores/auth', () => ({ useAuthStore: () => auth }))
vi.mock('~/stores/user', () => ({ useUserStore: () => user }))
vi.mock('~/composables/useUser', () => ({ useUser: () => ({ updateUserDocument }) }))
vi.mock('~/composables/useFirestore', () => ({
  useFirestore: () => ({ getFirestoreInstance: () => ({}) }),
}))
vi.mock('~/composables/useFirestorePaths', () => ({ getQueryUserId: async () => backend.owner }))
vi.mock('~/utils/owner-workspace-context', () => ({
  fetchOwnerWorkspaceContext: async () => backend.context,
}))
vi.mock('~/utils/demo-mode', () => ({ isDemoModeActive: () => false }))
vi.mock('~/composables/useCurrencyConversion', () => ({
  useCurrencyConversion: () => ({ initialize: async () => {}, refreshRates: async () => {} }),
}))
vi.mock('firebase/firestore', () => ({
  doc: () => ({}),
  getDoc: async () => {
    if (backend.fails) throw new Error('offline')
    return { exists: () => !!backend.doc, data: () => backend.doc }
  },
}))

const naira = { currency: 'NGN', currencySymbol: '₦', region: 'NG', baseCurrency: 'NGN' }

/** A fresh page load: the module's own state starts again. */
async function openApp() {
  vi.resetModules()
  return (await import('~/composables/usePreferences')).usePreferences()
}

beforeEach(() => {
  localStorage.clear()
  auth.currentUser = { uid: 'owner' }
  user.userData = { uid: 'owner' }
  Object.assign(backend, { owner: 'owner', doc: null, context: null, fails: false })
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

describe('usePreferences currency', () => {
  it("uses the profile's currency before settings have loaded", async () => {
    user.userData = { uid: 'owner', preferences: naira }
    const prefs = await openApp()
    expect(prefs.formatCurrency(485000)).toBe('₦485,000.00')
    expect(prefs.currencySymbol.value).toBe('₦')
  })

  it('shows no sign, rather than dollars, while the currency is unknown', async () => {
    backend.fails = true
    const prefs = await openApp()
    expect(prefs.formatCurrency(485000)).toBe('485,000.00')
    await prefs.initialize()
    expect(prefs.formatCurrency(485000)).toBe('485,000.00')
    expect(prefs.currencySymbol.value).toBe('')

    backend.fails = false
    backend.doc = { preferences: naira }
    await prefs.initialize()
    expect(prefs.formatCurrency(485000)).toBe('₦485,000.00')
  })

  it("keeps the sign off for staff when the owner's settings can't be read", async () => {
    auth.currentUser = { uid: 'staff' }
    const prefs = await openApp()
    await prefs.initialize()
    expect(prefs.formatCurrency(100)).toBe('100.00')

    backend.context = { preferences: naira }
    await prefs.initialize()
    expect(prefs.formatCurrency(100)).toBe('₦100.00')
  })

  it("uses this device's saved copy before the sign-in check", async () => {
    localStorage.setItem('userPreferences', JSON.stringify(naira))
    const prefs = await openApp()
    prefs.initializeLocalOnly()
    expect(prefs.formatCurrency(100)).toBe('₦100.00')
  })

  it('shows dollars to shops that use dollars or never chose a currency', async () => {
    backend.doc = { preferences: { currency: 'USD' } }
    const prefs = await openApp()
    await prefs.initialize()
    expect(prefs.formatCurrency(100)).toBe('$100.00')

    localStorage.clear()
    backend.doc = {}
    const fresh = await openApp()
    await fresh.initialize()
    expect(fresh.formatCurrency(100)).toBe('$100.00')
  })

  it('saves only what changed, so defaults never replace the currency', async () => {
    const prefs = await openApp()
    await prefs.updatePreferences({ timezone: 'Africa/Lagos' })
    expect(updateUserDocument).toHaveBeenCalledWith('owner', {
      'preferences.timezone': 'Africa/Lagos',
    })
    expect(localStorage.getItem('userPreferences')).toBeNull()

    await prefs.updatePreferences({ currency: 'NGN', currencySymbol: '₦', region: 'NG' })
    expect(updateUserDocument).toHaveBeenLastCalledWith('owner', {
      'preferences.currency': 'NGN',
      'preferences.currencySymbol': '₦',
      'preferences.region': 'NG',
      'preferences.baseCurrency': 'NGN',
    })
    expect(prefs.formatCurrency(100)).toBe('₦100.00')
  })

  it("does not show one account's currency to the next one signed in", async () => {
    backend.doc = { preferences: { currency: 'GBP', region: 'GB' } }
    const prefs = await openApp()
    await prefs.initialize()
    expect(prefs.formatCurrency(100)).toBe('£100.00')
    auth.currentUser = { uid: 'other' }
    user.userData = { uid: 'other', preferences: naira }
    expect(prefs.formatCurrency(100)).toBe('₦100.00')
  })
})
