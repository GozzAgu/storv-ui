export const DEMO_USER_UID = 'storvv-demo-user'
export const DEMO_STORE_LAGOS = 'demo_store_lagos'
export const DEMO_STORE_ABUJA = 'demo_store_abuja'
export const DEMO_STORE_PH = 'demo_store_ph'

/** @deprecated Use active store from demo state */
export const DEMO_STORE_ID = DEMO_STORE_LAGOS

export const DEMO_SESSION_KEY = 'storvv-demo-session'
export const DEMO_STORAGE_KEY = 'storvv-demo-v2'
export const DEMO_SAVED_SEARCHES_KEY = 'storvv-demo-saved-searches'

/** True when the current route is under `/demo` (including `/demo/dashboard`). */
export function isDemoRoutePath(path: string): boolean {
  return path === '/demo' || path.startsWith('/demo/')
}

/** The tab's demo session flag alone (not the current path). */
export function hasDemoSessionFlag(): boolean {
  if (import.meta.server) return false
  try {
    return sessionStorage.getItem(DEMO_SESSION_KEY) === '1'
  } catch {
    return false
  }
}

/** Active demo session (set while browsing demo dashboard). */
export function isDemoModeActive(): boolean {
  if (import.meta.server) return false
  try {
    if (sessionStorage.getItem(DEMO_SESSION_KEY) === '1') return true
  } catch {
    /* ignore */
  }
  // The /demo chooser itself isn't a demo session; only the pages behind it are
  const path = typeof window !== 'undefined' ? window.location.pathname : ''
  if (isDemoRoutePath(path) && path !== '/demo' && path !== '/demo/') {
    return true
  }
  return false
}

export function markDemoSessionActive() {
  if (!import.meta.client) return
  try {
    sessionStorage.setItem(DEMO_SESSION_KEY, '1')
  } catch {
    /* ignore */
  }
}

export function clearDemoSession() {
  if (!import.meta.client) return
  try {
    sessionStorage.removeItem(DEMO_SESSION_KEY)
    localStorage.removeItem('currentStoreId')
  } catch {
    /* ignore */
  }
}

export function toDemoDashboardPath(path: string): string {
  if (!path.startsWith('/dashboard')) return path
  return path.replace(/^\/dashboard/, '/demo/dashboard')
}

/**
 * Two ways into the demo:
 * - `quick`: one shop (Lagos) on the free plan, open to everyone, no tour.
 * - `full`: every branch and feature with the guided tour, for the private access link.
 */
export type DemoVariant = 'quick' | 'full'

export const DEMO_VARIANT_KEY = 'storvv-demo-variant'

/** The variant this browser last chose, if any. */
export function getStoredDemoVariant(): DemoVariant | null {
  if (import.meta.server) return null
  try {
    const value = localStorage.getItem(DEMO_VARIANT_KEY)
    return value === 'quick' || value === 'full' ? value : null
  } catch {
    return null
  }
}

export function setStoredDemoVariant(variant: DemoVariant) {
  if (import.meta.server) return
  try {
    localStorage.setItem(DEMO_VARIANT_KEY, variant)
  } catch {
    /* private mode: the choice lasts for this visit */
  }
}
