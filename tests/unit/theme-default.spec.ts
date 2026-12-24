import { describe, expect, it, vi, afterEach } from 'vitest'
import {
  getDefaultThemePreference,
  isThemePreference,
  resolveStoredThemePreference,
} from '~/utils/theme-default'
import * as capacitorEnv from '~/utils/capacitor-env'

describe('theme default', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('accepts valid theme preferences', () => {
    expect(isThemePreference('light')).toBe(true)
    expect(isThemePreference('dark')).toBe(true)
    expect(isThemePreference('system')).toBe(true)
    expect(isThemePreference('auto')).toBe(false)
  })

  it('defaults to light on web when nothing is saved', () => {
    vi.spyOn(capacitorEnv, 'isCapacitorNative').mockReturnValue(false)
    expect(getDefaultThemePreference()).toBe('light')
    expect(resolveStoredThemePreference(null)).toBe('light')
  })

  it('defaults to system (device preference) on native when nothing is saved', () => {
    vi.spyOn(capacitorEnv, 'isCapacitorNative').mockReturnValue(true)
    expect(getDefaultThemePreference()).toBe('system')
    expect(resolveStoredThemePreference(null)).toBe('system')
  })

  it('keeps an explicitly saved preference regardless of platform', () => {
    expect(resolveStoredThemePreference('light')).toBe('light')
    expect(resolveStoredThemePreference('dark')).toBe('dark')
    expect(resolveStoredThemePreference('system')).toBe('system')
  })
})
