import { describe, expect, it } from 'vitest'
import { csvCell, csvRow } from '~/utils/csv'

describe('csvCell', () => {
  it('keeps plain text and numbers as they are', () => {
    expect(csvCell('iPhone 13 128GB')).toBe('"iPhone 13 128GB"')
    expect(csvCell(485000)).toBe('485000')
    expect(csvCell(null)).toBe('')
  })

  it('keeps commas, quotes and line breaks inside the column', () => {
    expect(csvCell('Case, black')).toBe('"Case, black"')
    expect(csvCell('The "Pro" one')).toBe('"The ""Pro"" one"')
  })

  it.each(['=HYPERLINK("http://x","Click")', '+2348000', '-1+1', '@SUM(A1)', '\tcmd'])(
    'stops %s running as a spreadsheet formula',
    (value) => {
      expect(csvCell(value).startsWith(`"'`)).toBe(true)
    }
  )
})

describe('csvRow', () => {
  it('joins cells and ends the line', () => {
    expect(csvRow(['Ada', 'ada@example.com', 2, 750000])).toBe('"Ada","ada@example.com",2,750000\n')
  })
})
