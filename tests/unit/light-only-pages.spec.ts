import { describe, expect, it } from 'vitest'
import { isLightOnlyAuthPath } from '~/utils/light-only-pages'

describe('isLightOnlyAuthPath', () => {
  it('keeps sign-in, sign-up, password reset and email links light', () => {
    for (const path of ['/signin', '/signup', '/forgot-password', '/auth/action', '/signin/']) {
      expect(isLightOnlyAuthPath(path)).toBe(true)
    }
  })

  it('leaves the app and demo on the visitor’s theme', () => {
    for (const path of ['/dashboard', '/demo', '/demo/dashboard', '/store/abc', '/signinx']) {
      expect(isLightOnlyAuthPath(path)).toBe(false)
    }
  })
})
