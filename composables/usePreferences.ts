import { ref, computed } from 'vue'
import { useUserStore } from '~/stores/user'
import { useAuthStore } from '~/stores/auth'
import { useUser } from '~/composables/useUser'
import { useFirestore } from '~/composables/useFirestore'
import { doc, getDoc } from 'firebase/firestore'
import { fetchOwnerWorkspaceContext } from '~/utils/owner-workspace-context'

export interface UserPreferences {
  currency: string // Currency code (e.g., 'USD', 'NGN', 'EUR')
  currencySymbol?: string // Symbol for the currency (e.g., '$', '₦', '€')
  baseCurrency?: string // Base currency for conversion (defaults to first currency set or USD)
  region: string // Region/Country code (e.g., 'US', 'NG', 'GB')
  language: string // Language code (e.g., 'en', 'es', 'fr')
  timezone: string // Timezone (e.g., 'America/New_York', 'Africa/Lagos')
  dateFormat: string // Date format (e.g., 'MM/DD/YYYY', 'DD/MM/YYYY')
  timeFormat: '12h' | '24h' // Time format
}

// Default preferences
const defaultPreferences: UserPreferences = {
  currency: 'USD',
  currencySymbol: '$',
  region: 'US',
  language: 'en',
  timezone: 'UTC',
  dateFormat: 'MM/DD/YYYY',
  timeFormat: '12h',
}

// Available currencies
export const currencies = [
  { code: 'USD', name: 'US Dollar', symbol: '$', region: 'US' },
  { code: 'NGN', name: 'Nigerian Naira', symbol: '₦', region: 'NG' },
  { code: 'GBP', name: 'British Pound', symbol: '£', region: 'GB' },
  { code: 'EUR', name: 'Euro', symbol: '€', region: 'EU' },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'C$', region: 'CA' },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', region: 'AU' },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥', region: 'JP' },
  { code: 'CNY', name: 'Chinese Yuan', symbol: '¥', region: 'CN' },
  { code: 'INR', name: 'Indian Rupee', symbol: '₹', region: 'IN' },
  { code: 'ZAR', name: 'South African Rand', symbol: 'R', region: 'ZA' },
  { code: 'GHS', name: 'Ghanaian Cedi', symbol: '₵', region: 'GH' },
  { code: 'KES', name: 'Kenyan Shilling', symbol: 'KSh', region: 'KE' },
]

// Available regions
export const regions = [
  { code: 'US', name: 'United States', flag: '🇺🇸' },
  { code: 'NG', name: 'Nigeria', flag: '🇳🇬' },
  { code: 'GB', name: 'United Kingdom', flag: '🇬🇧' },
  { code: 'CA', name: 'Canada', flag: '🇨🇦' },
  { code: 'AU', name: 'Australia', flag: '🇦🇺' },
  { code: 'EU', name: 'Europe', flag: '🇪🇺' },
  { code: 'GH', name: 'Ghana', flag: '🇬🇭' },
  { code: 'KE', name: 'Kenya', flag: '🇰🇪' },
  { code: 'ZA', name: 'South Africa', flag: '🇿🇦' },
  { code: 'JP', name: 'Japan', flag: '🇯🇵' },
  { code: 'CN', name: 'China', flag: '🇨🇳' },
  { code: 'IN', name: 'India', flag: '🇮🇳' },
]

/** Nuxt fills in the flag at build time; unit tests have a window but no flag. */
const isBrowser = import.meta.client ?? typeof window !== 'undefined'

// Local storage key
const PREFERENCES_KEY = 'userPreferences'
const BASE_CURRENCY_KEY = 'baseCurrency'

/**
 * Always the full amount (₦7,000,000.00): money is never shortened or rounded. `wholeNoDecimals`
 * (summary figures) leaves off ".00" when the amount has no kobo/cents, so ₦7,000,000 reads at a
 * glance; any amount with a fraction still shows both decimals. A null currency leaves the sign off.
 */
function formatCurrencyIntl(
  amount: number,
  locale: string,
  currency: string | null,
  wholeNoDecimals = false
): string {
  const isWhole = Math.round(amount * 100) % 100 === 0
  const digits = wholeNoDecimals && isWhole ? 0 : 2
  return new Intl.NumberFormat(locale, {
    ...(currency && { style: 'currency', currency }),
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(amount)
}

// Reactive preferences (initialized from localStorage or defaults)
const preferences = ref<UserPreferences>({ ...defaultPreferences })
const baseCurrency = ref<string>('USD') // Default base currency

/** The account whose own settings are in `preferences`; null while they are only defaults or a saved copy. */
const settledFor = ref<string | null>(null)
/** This device has a saved copy of the settings, with a currency in it. */
const hasSavedCurrency = ref(false)

/**
 * Load preferences from localStorage or Firestore
 */
export const usePreferences = () => {
  const authStore = useAuthStore()
  const userStore = useUserStore()

  const accountKey = () => authStore.currentUser?.uid ?? 'guest'
  const isSettled = () => settledFor.value === accountKey()
  /** The settings that came with the signed-in profile, which arrives before the page is shown. */
  const profilePreferences = computed(
    () => userStore.userData?.preferences as Partial<UserPreferences> | undefined
  )

  /**
   * False while a signed-in account's currency hasn't arrived. Money is then shown without a sign:
   * the default would put dollars on a naira shop's figures.
   */
  const currencyKnown = computed(
    () =>
      isSettled() ||
      !!profilePreferences.value?.currency ||
      hasSavedCurrency.value ||
      !authStore.currentUser
  )

  /** What the app shows: the loaded settings, or until then the profile's, or this device's copy. */
  const activePreferences = computed<UserPreferences>(() => {
    const active =
      !isSettled() && profilePreferences.value?.currency
        ? { ...defaultPreferences, ...profilePreferences.value }
        : preferences.value
    const symbol = currencies.find((c) => c.code === active.currency)?.symbol
    return {
      ...active,
      currencySymbol: currencyKnown.value ? symbol ?? active.currencySymbol : '',
    }
  })
  const activeBaseCurrency = computed(() => {
    const profile = profilePreferences.value
    if (!isSettled() && profile?.currency) return profile.baseCurrency || profile.currency
    return baseCurrency.value
  })

  // Resolve the owner user document for preferences (super admin for staff accounts).
  const getPreferencesOwnerUserId = async (): Promise<string | null> => {
    if (!authStore.currentUser) return null
    try {
      const { getQueryUserId } = await import('~/composables/useFirestorePaths')
      const ownerId = await getQueryUserId()
      return ownerId || authStore.currentUser.uid
    } catch {
      return authStore.currentUser.uid
    }
  }

  // Load base currency from localStorage
  const loadBaseCurrency = () => {
    if (isBrowser) {
      try {
        const saved = localStorage.getItem(BASE_CURRENCY_KEY)
        if (saved) {
          baseCurrency.value = saved
        } else if (preferences.value.currency) {
          // If no base currency stored, use current currency as base
          baseCurrency.value = preferences.value.currency
        }
      } catch (error) {
        console.warn('Error loading base currency from localStorage:', error)
      }
    }
  }

  // Load preferences from localStorage on init
  const loadFromLocalStorage = () => {
    if (isBrowser) {
      try {
        const saved = localStorage.getItem(PREFERENCES_KEY)
        if (saved) {
          const parsed = JSON.parse(saved)
          preferences.value = { ...defaultPreferences, ...parsed }
          hasSavedCurrency.value = !!parsed.currency

          // Set base currency if not set
          if (parsed.baseCurrency) {
            baseCurrency.value = parsed.baseCurrency
          } else if (!baseCurrency.value || baseCurrency.value === 'USD') {
            // If no base currency in prefs, use current currency or default
            baseCurrency.value = parsed.currency || 'USD'
          }
        }
        loadBaseCurrency()
      } catch (error) {
        console.warn('Error loading preferences from localStorage:', error)
      }
    }
  }

  // Load preferences from Firestore user document
  const loadFromFirestore = async () => {
    if (!authStore.currentUser) return

    try {
      // Ensure user data is loaded
      if (!userStore.userData) {
        await userStore.fetchUserData(authStore.currentUser.uid)
      }
      const ownerUserId = await getPreferencesOwnerUserId()
      if (!ownerUserId) {
        loadFromLocalStorage()
        return
      }

      // Staff read the owner's preferences through the server (users/{ownerId} is owner-only).
      const account = accountKey()
      let firestorePrefs: Partial<UserPreferences> | null = null
      if (ownerUserId !== authStore.currentUser.uid) {
        const context = await fetchOwnerWorkspaceContext()
        // The request failed: keep what we have rather than settle on the defaults
        if (!context) {
          loadFromLocalStorage()
          return
        }
        firestorePrefs = (context.preferences || null) as Partial<UserPreferences> | null
      } else {
        const db = useFirestore().getFirestoreInstance()
        if (!db) {
          loadFromLocalStorage()
          return
        }
        const ownerSnap = await getDoc(doc(db, 'users', ownerUserId))
        const ownerData = ownerSnap.exists() ? (ownerSnap.data() as any) : null
        firestorePrefs = (ownerData?.preferences || null) as Partial<UserPreferences> | null
      }

      // Signed out or switched account while this loaded
      if (accountKey() !== account) return

      if (firestorePrefs) {
        preferences.value = { ...defaultPreferences, ...firestorePrefs }

        // Set base currency from preferences or use current currency
        if (firestorePrefs.baseCurrency) {
          baseCurrency.value = firestorePrefs.baseCurrency
        } else if (firestorePrefs.currency) {
          baseCurrency.value = firestorePrefs.currency
        }

        // Sync to localStorage
        if (isBrowser) {
          localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences.value))
          localStorage.setItem(BASE_CURRENCY_KEY, baseCurrency.value)
        }
      } else {
        // No preferences in Firestore, use localStorage or defaults
        loadFromLocalStorage()
      }
      settledFor.value = account
    } catch (error) {
      console.warn('Error loading preferences from Firestore:', error)
      loadFromLocalStorage()
    }
  }

  // Save preferences to localStorage
  const saveToLocalStorage = (prefs: UserPreferences) => {
    if (isBrowser) {
      try {
        localStorage.setItem(PREFERENCES_KEY, JSON.stringify(prefs))
      } catch (error) {
        console.warn('Error saving preferences to localStorage:', error)
      }
    }
  }

  // Save only what changed: a full copy could overwrite the shop's currency with the default
  const saveToFirestore = async (updates: Partial<UserPreferences>) => {
    if (!authStore.currentUser) return
    const { isDemoModeActive } = await import('~/utils/demo-mode')
    if (isDemoModeActive()) return

    try {
      // Save preferences on owner user doc (super admin doc for staff/manager).
      const userId = await getPreferencesOwnerUserId()
      if (!userId) return

      const changes = {
        ...updates,
        ...(updates.currency && { baseCurrency: baseCurrency.value }),
      }
      const fields = Object.fromEntries(
        Object.entries(changes)
          .filter(([, value]) => value !== undefined)
          .map(([key, value]) => [`preferences.${key}`, value])
      )

      const { updateUserDocument } = useUser()
      await updateUserDocument(userId, fields)

      // Update userStore
      await userStore.fetchUserData(userId)
    } catch (error) {
      console.warn('Error saving preferences to Firestore:', error)
    }
  }

  // Update preferences
  const updatePreferences = async (updates: Partial<UserPreferences>) => {
    const oldCurrency = activePreferences.value.currency
    const known = currencyKnown.value || !!updates.currency
    baseCurrency.value = activeBaseCurrency.value
    preferences.value = { ...activePreferences.value, ...updates }
    if (known) settledFor.value = accountKey()

    // If base currency is not set, set it to the current currency (first time)
    if (!baseCurrency.value || baseCurrency.value === 'USD') {
      if (preferences.value.currency) {
        baseCurrency.value = preferences.value.currency
      }
    }

    // Not while the currency is still the default: this device would remember dollars
    if (known) {
      if (isBrowser) {
        localStorage.setItem(BASE_CURRENCY_KEY, baseCurrency.value)
      }
      saveToLocalStorage(preferences.value)
    }
    await saveToFirestore(updates)

    // If currency changed, refresh exchange rates
    if (updates.currency && updates.currency !== oldCurrency) {
      try {
        const { useCurrencyConversion } = await import('~/composables/useCurrencyConversion')
        const { refreshRates } = useCurrencyConversion()
        await refreshRates(baseCurrency.value)
      } catch (error) {
        console.warn('Error refreshing exchange rates:', error)
      }
    }
  }

  // Format currency with conversion
  const formatCurrency = (
    value: number,
    options?: {
      showSymbol?: boolean
      fromCurrency?: string
      /** Summary figures: drop ".00" on whole amounts (never rounds). */
      wholeNoDecimals?: boolean
    }
  ) => {
    if (!isBrowser) {
      // SSR fallback - just format without conversion
      const locale =
        activePreferences.value.region === 'NG'
          ? 'en-NG'
          : activePreferences.value.region === 'GB'
          ? 'en-GB'
          : activePreferences.value.region === 'EU'
          ? 'de-DE'
          : 'en-US'

      return formatCurrencyIntl(
        value,
        locale,
        activePreferences.value.currency,
        options?.wholeNoDecimals
      )
    }

    const { fromCurrency } = options || {}
    if (!currencyKnown.value) {
      return formatCurrencyIntl(value, 'en-US', fromCurrency ?? null, options?.wholeNoDecimals)
    }

    // Get the target currency (user's preference)
    const targetCurrency = activePreferences.value.currency
    const sourceCurrency = fromCurrency || activeBaseCurrency.value

    // Convert currency if needed
    let convertedValue = value

    // Only convert if currencies are different
    if (sourceCurrency !== targetCurrency) {
      try {
        // Use synchronous conversion with cached rates
        const { useCurrencyConversion } = require('~/composables/useCurrencyConversion')
        const currencyConversion = useCurrencyConversion()
        convertedValue = currencyConversion.convertCurrencySync(
          value,
          sourceCurrency,
          targetCurrency
        )
      } catch (error) {
        // If conversion fails, use original value
        console.warn('Currency conversion failed, using original value:', error)
        convertedValue = value
      }
    }

    // Format the converted value
    const locale =
      activePreferences.value.region === 'NG'
        ? 'en-NG'
        : activePreferences.value.region === 'GB'
        ? 'en-GB'
        : activePreferences.value.region === 'EU'
        ? 'de-DE'
        : 'en-US'

    return formatCurrencyIntl(convertedValue, locale, targetCurrency, options?.wholeNoDecimals)
  }

  // Format date
  const formatDate = (date: Date | string | any, options?: { includeTime?: boolean }) => {
    const { includeTime = false } = options || {}
    if (!date) return ''

    try {
      let dateObj: Date

      // Handle Firestore Timestamp
      if (date && typeof date === 'object' && typeof date.toDate === 'function') {
        dateObj = date.toDate()
      } else if (date && typeof date === 'object' && 'seconds' in date) {
        dateObj = new Date(date.seconds * 1000 + (date.nanoseconds || 0) / 1000000)
      } else if (date instanceof Date) {
        dateObj = date
      } else {
        dateObj = new Date(date)
      }

      if (isNaN(dateObj.getTime())) return ''

      // Convert to user's timezone
      const timeZone = activePreferences.value.timezone || 'UTC'
      const locale =
        activePreferences.value.language === 'en'
          ? activePreferences.value.region === 'GB'
            ? 'en-GB'
            : 'en-US'
          : activePreferences.value.language

      const dateOptions: Intl.DateTimeFormatOptions = {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        timeZone,
      }

      if (includeTime) {
        dateOptions.hour = '2-digit'
        dateOptions.minute = '2-digit'
        if (activePreferences.value.timeFormat === '24h') {
          dateOptions.hour12 = false
        }
      }

      return dateObj.toLocaleDateString(locale, dateOptions)
    } catch (error) {
      console.warn('Error formatting date:', error)
      return ''
    }
  }

  // Format time
  const formatTime = (date: Date | string | any) => {
    return formatDate(date, { includeTime: true })
  }

  /**
   * The demo shop's own settings (naira, Lagos time). Kept in memory only, so a visitor's real
   * preferences saved in this browser are never overwritten by the demo.
   */
  const applyDemoPreferences = () => {
    const demo = userStore.userData?.preferences as Partial<UserPreferences> | undefined
    if (!demo) return
    preferences.value = { ...defaultPreferences, ...demo }
    settledFor.value = accountKey()
    baseCurrency.value = demo.baseCurrency || demo.currency || baseCurrency.value
  }

  /** Local storage only - safe for Capacitor cold start (no network). */
  const initializeLocalOnly = () => {
    settledFor.value = null
    loadFromLocalStorage()
  }

  // Initialize preferences
  const initialize = async () => {
    loadFromLocalStorage()
    const { isDemoModeActive } = await import('~/utils/demo-mode')
    if (isDemoModeActive()) {
      applyDemoPreferences()
    } else {
      await loadFromFirestore()
    }

    // Initialize currency conversion with base currency
    if (isBrowser) {
      try {
        const { useCurrencyConversion } = await import('~/composables/useCurrencyConversion')
        const { initialize: initConversion } = useCurrencyConversion()
        await initConversion(baseCurrency.value || activePreferences.value.currency || 'USD')
      } catch (error) {
        console.warn('Error initializing currency conversion:', error)
      }
    }
  }

  return {
    preferences: activePreferences,
    baseCurrency: activeBaseCurrency,
    currencySymbol: computed(() => activePreferences.value.currencySymbol ?? ''),
    currencies,
    regions,
    updatePreferences,
    formatCurrency,
    formatDate,
    formatTime,
    initialize,
    initializeLocalOnly,
    applyDemoPreferences,
  }
}
