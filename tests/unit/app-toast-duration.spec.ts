import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAppToast } from '~/composables/useAppToast'

describe('useAppToast close timing', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => {
    useAppToast().clearAll()
    vi.useRealTimers()
  })

  it('closes a toast even when the second argument is not a number', () => {
    const t = useAppToast()
    // Older call style: (title, description). Must not leave the toast open forever.
    ;(t.success as (m: string, d?: unknown) => string)('Saved', 'Extra detail')
    expect(t.toasts.value).toHaveLength(1)
    vi.advanceTimersByTime(5000)
    expect(t.toasts.value).toHaveLength(0)
  })

  it('keeps the normal defaults and custom durations', () => {
    const t = useAppToast()
    t.error('Nope')
    t.info('Heads up', 2000)
    vi.advanceTimersByTime(2000)
    expect(t.toasts.value.map((x) => x.message)).toEqual(['Nope'])
    vi.advanceTimersByTime(5000)
    expect(t.toasts.value).toHaveLength(0)
  })

  it('still lets addToast keep a toast open with 0', () => {
    const t = useAppToast()
    t.addToast('Stays', 'info', 0)
    vi.advanceTimersByTime(60_000)
    expect(t.toasts.value).toHaveLength(1)
  })
})
