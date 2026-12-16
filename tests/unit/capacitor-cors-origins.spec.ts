import { describe, it, expect } from 'vitest'
import { isCapacitorOrigin } from '~/utils/capacitor-cors-origins'

describe('capacitor cors origins', () => {
  it('allows Capacitor WebView origins', () => {
    expect(isCapacitorOrigin('capacitor://localhost')).toBe(true)
    expect(isCapacitorOrigin('ionic://localhost')).toBe(true)
    expect(isCapacitorOrigin('http://localhost')).toBe(true)
    expect(isCapacitorOrigin('https://localhost:8080')).toBe(true)
  })

  it('rejects arbitrary web origins', () => {
    expect(isCapacitorOrigin('https://evil.example')).toBe(false)
    expect(isCapacitorOrigin('https://app.storvv.com')).toBe(false)
  })

  it('rejects look-alike hosts that only start with localhost or 127.0.0.1', () => {
    expect(isCapacitorOrigin('http://localhost.evil.example')).toBe(false)
    expect(isCapacitorOrigin('https://127.0.0.1.nip.io')).toBe(false)
    expect(isCapacitorOrigin('http://localhost@evil.example')).toBe(false)
    expect(isCapacitorOrigin('capacitor://localhost.evil.example')).toBe(false)
    expect(isCapacitorOrigin('ftp://localhost')).toBe(false)
    expect(isCapacitorOrigin('not a url')).toBe(false)
  })

  it('accepts local dev on any port', () => {
    expect(isCapacitorOrigin('http://127.0.0.1:3000')).toBe(true)
    expect(isCapacitorOrigin('HTTP://LOCALHOST:3000')).toBe(true)
  })
})
