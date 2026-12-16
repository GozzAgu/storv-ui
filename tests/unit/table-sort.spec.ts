import { describe, expect, it } from 'vitest'
import { compareSortValues, sortableTime } from '~/utils/table-sort'

const sortBy = (values: unknown[], order: 'asc' | 'desc') =>
  [...values].sort((a, b) => compareSortValues(a, b, order))

describe('compareSortValues', () => {
  it('sorts numbers and numeric strings as numbers', () => {
    expect(sortBy([485000, '265000', 8500], 'asc')).toEqual([8500, '265000', 485000])
    expect(sortBy([485000, '265000', 8500], 'desc')).toEqual([485000, '265000', 8500])
  })

  it('sorts text naturally and ignores case', () => {
    expect(sortBy(['Item 10', 'item 2', 'Item 1'], 'asc')).toEqual(['Item 1', 'item 2', 'Item 10'])
  })

  it('keeps empty cells last in both directions', () => {
    expect(sortBy([null, 3, '', 1], 'asc')).toEqual([1, 3, null, ''])
    expect(sortBy([null, 3, undefined, 1], 'desc')).toEqual([3, 1, null, undefined])
  })

  it('sorts Firestore-style timestamps by time', () => {
    const t = (s: number) => ({ seconds: s, nanoseconds: 0 })
    expect(sortBy([t(30), t(10), t(20)], 'asc')).toEqual([t(10), t(20), t(30)])
  })
})

describe('sortableTime', () => {
  it('reads the shapes dates are stored in', () => {
    expect(sortableTime({ seconds: 5 })).toBe(5000)
    expect(sortableTime('Timestamp(seconds=7, nanoseconds=0)')).toBe(7000)
    expect(sortableTime(new Date(9))).toBe(9)
    expect(sortableTime('')).toBeNull()
  })
})
