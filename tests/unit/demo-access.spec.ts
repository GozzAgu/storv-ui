import { beforeEach, describe, expect, it } from 'vitest'
import { canOpenDemo, resolveDemoEntry } from '~/utils/demo-access'

describe('demo access', () => {
  beforeEach(() => localStorage.clear())

  it('is closed to visitors without the private link', () => {
    expect(canOpenDemo({}, 'team-key', false)).toBe(false)
    expect(canOpenDemo({ access: 'guess' }, 'team-key', false)).toBe(false)
  })

  it('stays closed to everyone when no key is set, except local development', () => {
    expect(canOpenDemo({ access: '' }, '', false)).toBe(false)
    expect(canOpenDemo({}, '', true)).toBe(true)
  })

  it('opens with the private link and remembers this browser', () => {
    expect(canOpenDemo({ access: 'team-key' }, 'team-key', false)).toBe(true)
    expect(canOpenDemo({}, 'team-key', false)).toBe(true)
  })

  it('forgets the browser when the key is changed', () => {
    canOpenDemo({ access: 'old-key' }, 'old-key', false)
    expect(canOpenDemo({}, 'new-key', false)).toBe(false)
  })
})

describe('demo entry', () => {
  it('always shows the chooser', () => {
    expect(resolveDemoEntry('/demo', false, null)).toEqual({ kind: 'chooser' })
    expect(resolveDemoEntry('/demo/', true, 'full')).toEqual({ kind: 'chooser' })
  })

  it('opens the quick look to the public', () => {
    expect(resolveDemoEntry('/demo/dashboard', false, null)).toEqual({
      kind: 'enter',
      variant: 'quick',
    })
    expect(resolveDemoEntry('/demo/dashboard/sales', false, 'quick')).toEqual({
      kind: 'enter',
      variant: 'quick',
    })
  })

  it('keeps the full tour behind the access link', () => {
    expect(resolveDemoEntry('/demo/dashboard', false, 'full')).toEqual({ kind: 'locked' })
    expect(resolveDemoEntry('/demo/dashboard', true, 'full')).toEqual({
      kind: 'enter',
      variant: 'full',
    })
  })

  it('starts team browsers on the full tour until they choose', () => {
    expect(resolveDemoEntry('/demo/dashboard', true, null)).toEqual({
      kind: 'enter',
      variant: 'full',
    })
    expect(resolveDemoEntry('/demo/dashboard', true, 'quick')).toEqual({
      kind: 'enter',
      variant: 'quick',
    })
  })
})
