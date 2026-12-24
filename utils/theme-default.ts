import type { Theme } from '~/stores/theme'
import { isCapacitorNative } from '~/utils/capacitor-env'

/**
 * Default theme preference when the user has not chosen one yet.
 * Web opens in the light theme (the house look); the native app follows the device appearance.
 * Either way, the choice stays changeable from the account menu.
 */
export function getDefaultThemePreference(): Theme {
  return isCapacitorNative() ? 'system' : 'light'
}

export function isThemePreference(value: unknown): value is Theme {
  return value === 'light' || value === 'dark' || value === 'system'
}

export function resolveStoredThemePreference(saved: string | null): Theme {
  if (isThemePreference(saved)) return saved
  return getDefaultThemePreference()
}
