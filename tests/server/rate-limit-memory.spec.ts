// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest'

const kvState = vi.hoisted(() => ({ fail: false, allowed: true }))
vi.mock('~/server/utils/rate-limit-kv', () => ({
  kv: {
    checkLimit: async () => {
      if (kvState.fail) throw new Error('upstash down')
      return kvState.allowed
    },
  },
}))

const rl = await import('~/server/utils/rate-limit')

const event = (ip: string) =>
  ({ node: { req: { socket: { remoteAddress: ip } } }, headers: new Headers() } as never)

describe('rate limiter fallback', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    kvState.fail = false
    kvState.allowed = true
  })

  it('forgets expired windows and caps how many clients it remembers', async () => {
    for (let i = 0; i < rl.MAX_MEMORY_BUCKETS + 50; i++) {
      await rl.assertRateLimit(event(`10.0.${i >> 8}.${i & 255}`), {
        id: 't:cap',
        limit: 5,
        windowMs: 60_000,
      })
    }
    expect(rl.memoryBucketCount()).toBeLessThanOrEqual(rl.MAX_MEMORY_BUCKETS)
    rl.pruneMemoryBuckets(Date.now() + 120_000, true)
    expect(rl.memoryBucketCount()).toBe(0)
  })

  it('still limits when the shared store is down, instead of failing every request', async () => {
    vi.stubEnv('KV_REST_API_URL', 'https://kv.example')
    vi.stubEnv('KV_REST_API_TOKEN', 'token')
    kvState.fail = true
    const opts = { id: 't:kvdown', limit: 2, windowMs: 60_000 }
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await rl.assertRateLimit(event('1.1.1.1'), opts)
    await rl.assertRateLimit(event('1.1.1.1'), opts)
    await expect(rl.assertRateLimit(event('1.1.1.1'), opts)).rejects.toMatchObject({
      statusCode: 429,
    })
  })

  it('refuses money routes in production when the shared store is down', async () => {
    vi.stubEnv('KV_REST_API_URL', 'https://kv.example')
    vi.stubEnv('KV_REST_API_TOKEN', 'token')
    vi.stubEnv('VERCEL_ENV', 'production')
    kvState.fail = true
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await expect(
      rl.assertRateLimit(event('2.2.2.2'), {
        id: 't:money',
        limit: 5,
        windowMs: 60_000,
        requireDistributed: true,
      })
    ).rejects.toMatchObject({ statusCode: 503 })
  })

  it('passes a real 429 from the shared store through', async () => {
    vi.stubEnv('KV_REST_API_URL', 'https://kv.example')
    vi.stubEnv('KV_REST_API_TOKEN', 'token')
    kvState.allowed = false
    await expect(
      rl.assertRateLimit(event('3.3.3.3'), { id: 't:kv429', limit: 5, windowMs: 60_000 })
    ).rejects.toMatchObject({ statusCode: 429 })
  })
})
