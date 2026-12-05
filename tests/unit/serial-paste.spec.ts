import { describe, expect, it } from 'vitest'
import { splitPastedSerials } from '~/utils/serial-paste'

describe('splitPastedSerials', () => {
  it('splits a pasted column of serials, one per line', () => {
    expect(splitPastedSerials('SN001\nSN002\r\nSN003\n')).toEqual(['SN001', 'SN002', 'SN003'])
  })

  it('splits on commas and tabs and drops blanks and spaces', () => {
    expect(splitPastedSerials(' A1 , A2,,\tA3 ')).toEqual(['A1', 'A2', 'A3'])
  })

  it('keeps a single value as one serial', () => {
    expect(splitPastedSerials('35 291108 482914 7')).toEqual(['35 291108 482914 7'])
  })
})
