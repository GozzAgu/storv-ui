import { describe, expect, it } from 'vitest'
import {
  TABLE_PAGE_SIZES,
  defaultTablePageSize,
  normaliseTablePageSize,
} from '~/utils/table-page-size'

describe('table page sizes', () => {
  it('shows 25 rows on everyday tables and 50 on logs by default', () => {
    expect(defaultTablePageSize()).toBe(25)
    expect(defaultTablePageSize('log')).toBe(50)
    expect(TABLE_PAGE_SIZES.list).toEqual([25, 50, 100])
    expect(TABLE_PAGE_SIZES.log).toEqual([50, 100])
  })

  it('keeps a saved size only when it is still an option', () => {
    expect(normaliseTablePageSize('50')).toBe(50)
    expect(normaliseTablePageSize('100', 'log')).toBe(100)
    expect(normaliseTablePageSize('25', 'log')).toBe(50)
    expect(normaliseTablePageSize('500')).toBe(25)
    expect(normaliseTablePageSize(null)).toBe(25)
  })
})
