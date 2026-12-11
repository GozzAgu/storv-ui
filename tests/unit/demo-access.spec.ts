import { describe, expect, it } from 'vitest'
import { resolveDemoEntry } from '~/utils/demo-access'

describe('demo entry', () => {
  it('shows the chooser at /demo', () => {
    expect(resolveDemoEntry('/demo', null)).toEqual({ kind: 'chooser' })
    expect(resolveDemoEntry('/demo/', 'full')).toEqual({ kind: 'chooser' })
  })

  it('opens both demos to everyone', () => {
    expect(resolveDemoEntry('/demo/dashboard', 'quick')).toEqual({
      kind: 'enter',
      variant: 'quick',
    })
    expect(resolveDemoEntry('/demo/dashboard/sales', 'full')).toEqual({
      kind: 'enter',
      variant: 'full',
    })
  })

  it('starts on the quick look when nothing was chosen yet', () => {
    expect(resolveDemoEntry('/demo/dashboard', null)).toEqual({ kind: 'enter', variant: 'quick' })
  })
})
