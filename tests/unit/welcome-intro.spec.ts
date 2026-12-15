import { describe, expect, it } from 'vitest'
import { welcomeFirstName } from '~/composables/useWelcomeIntro'

describe('welcomeFirstName', () => {
  it('uses the first word of the profile name', () => {
    expect(welcomeFirstName({ name: '  Ada Obi ', email: 'x@y.com' })).toBe('Ada')
  })

  it('falls back to the Google name, then the email', () => {
    expect(welcomeFirstName({ displayName: 'Tunde Bello' })).toBe('Tunde')
    expect(welcomeFirstName({ email: 'shop.owner@example.com' })).toBe('shop.owner')
  })

  it('returns nothing when there is no name at all', () => {
    expect(welcomeFirstName({})).toBe('')
  })
})
