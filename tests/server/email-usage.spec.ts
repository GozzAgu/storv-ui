// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'

const store = vi.hoisted(() => new Map<string, Record<string, unknown>>())

vi.mock('~/server/utils/firebase-admin', () => {
  const ref = (path: string) => ({
    path,
    collection: (c: string) => ({ doc: (d: string) => ref(`${path}/${c}/${d}`) }),
  })
  return {
    getAdminFirestore: () => ({
      collection: (c: string) => ({ doc: (d: string) => ref(`${c}/${d}`) }),
      runTransaction: async (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          get: async (r: { path: string }) => ({
            exists: store.has(r.path),
            data: () => store.get(r.path),
          }),
          set: (r: { path: string }, v: Record<string, unknown>) =>
            store.set(r.path, { ...store.get(r.path), count: v.count }),
        }),
    }),
  }
})

const { consumeReceiptEmailAllowance, receiptEmailDailyLimit } = await import(
  '~/server/utils/email-usage'
)

describe('receipt email daily allowance', () => {
  const now = new Date('2026-12-16T10:00:00Z')

  it('counts per business per day and refuses past the limit', async () => {
    await consumeReceiptEmailAllowance('o1', 'u1', { limit: 2, now })
    await consumeReceiptEmailAllowance('o1', 'u2', { limit: 2, now })
    await expect(consumeReceiptEmailAllowance('o1', 'u1', { limit: 2, now })).rejects.toMatchObject(
      {
        statusCode: 429,
      }
    )
    expect(store.get('users/o1/emailUsage/2026-12-16')?.count).toBe(2)
  })

  it('starts fresh the next day and for other businesses', async () => {
    const tomorrow = new Date('2026-12-17T00:30:00Z')
    await expect(
      consumeReceiptEmailAllowance('o1', 'u1', { limit: 2, now: tomorrow })
    ).resolves.toEqual({ count: 1, limit: 2 })
    await expect(consumeReceiptEmailAllowance('o2', 'u9', { limit: 2, now })).resolves.toEqual({
      count: 1,
      limit: 2,
    })
  })

  it('reads the limit from the environment, ignoring bad values', () => {
    expect(receiptEmailDailyLimit({ RECEIPT_EMAIL_DAILY_LIMIT: '50' } as never)).toBe(50)
    expect(receiptEmailDailyLimit({ RECEIPT_EMAIL_DAILY_LIMIT: 'lots' } as never)).toBe(200)
    expect(receiptEmailDailyLimit({} as never)).toBe(200)
  })
})
