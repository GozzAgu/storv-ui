import { describe, expect, it } from 'vitest'
import {
  cleanShopRuleText,
  earlierWordings,
  isShopRuleReminderDue,
  rulesToConfirm,
  shopRuleConfirmationId,
  shopRuleReaders,
  shopRuleReminderMinutes,
  validateShopRuleText,
  type ShopRule,
  type ShopRuleConfirmation,
} from '~/types/shop-rules'
import { buildShellMoreSections, buildShellNavSections } from '~/utils/shell-nav'
import { shopRuleErrorMessage } from '~/utils/shop-rule-error'
import { DASHBOARD_NAV_DEFINITIONS, filterDashboardNavItems } from '~/utils/dashboard-nav-filter'

const rule = (extra: Partial<ShopRule> = {}): ShopRule => ({
  id: 'r1',
  text: 'No refund after 7 days.',
  version: 1,
  active: true,
  createdByName: 'Ada',
  createdAt: '2026-12-01T09:00:00.000Z',
  updatedByName: '',
  updatedAt: null,
  ...extra,
})

const confirmed = (uid: string, version = 1, text = 'No refund after 7 days.') =>
  ({
    id: shopRuleConfirmationId('r1', version, uid),
    ruleId: 'r1',
    version,
    text,
    staffUid: uid,
    staffName: `Name ${uid}`,
    confirmedAt: '2026-12-02T09:00:00.000Z',
  } satisfies ShopRuleConfirmation)

const staff = [
  { uid: 'b', name: 'Bola' },
  { uid: 'a', name: 'Amaka' },
  { uid: 'c', name: 'Chidi' },
]

describe('shop rules', () => {
  it('asks each person only for rules they have not confirmed', () => {
    const rules = [rule(), rule({ id: 'r2' }), rule({ id: 'r3', active: false })]
    expect(rulesToConfirm(rules, [confirmed('a')], 'a').map((r) => r.id)).toEqual(['r2'])
    expect(rulesToConfirm(rules, [confirmed('a')], 'b').map((r) => r.id)).toEqual(['r1', 'r2'])
  })

  it('asks again when the wording changes', () => {
    const changed = rule({ version: 2, text: 'No refund after 3 days.' })
    expect(rulesToConfirm([changed], [confirmed('a')], 'a')).toHaveLength(1)
    expect(shopRuleReaders(changed, [confirmed('a')], staff)[0]).toMatchObject({
      name: 'Amaka',
      confirmedAt: null,
      outdated: true,
    })
  })

  it('lists who has not confirmed first, and keeps people who left', () => {
    const readers = shopRuleReaders(rule(), [confirmed('b'), confirmed('gone')], staff)
    expect(readers.map((r) => r.name)).toEqual(['Amaka', 'Chidi', 'Bola', 'Name gone'])
    expect(readers.at(-1)).toMatchObject({ left: true })
  })

  it('keeps earlier wordings with who confirmed them', () => {
    const now = rule({ version: 3, text: 'New' })
    const history = earlierWordings(now, [
      confirmed('a', 1, 'First'),
      confirmed('a', 2, 'Second'),
      confirmed('b', 1, 'First'),
      confirmed('b', 3, 'New'),
    ])
    expect(history.map((h) => [h.text, h.confirmations.length])).toEqual([
      ['Second', 1],
      ['First', 2],
    ])
  })

  it('checks the text', () => {
    expect(cleanShopRuleText('  No \n refund ')).toBe('No refund')
    expect(validateShopRuleText('   ')).toBeTruthy()
    expect(validateShopRuleText('x'.repeat(301))).toBeTruthy()
    expect(validateShopRuleText('No refund')).toBeNull()
  })

  it('reminds at once, then at the interval, and never when switched off', () => {
    const now = Date.UTC(2026, 11, 25, 12)
    const minutesAgo = (n: number) => now - n * 60_000
    expect(isShopRuleReminderDue(60, null, now)).toBe(true)
    expect(isShopRuleReminderDue(60, minutesAgo(59), now)).toBe(false)
    expect(isShopRuleReminderDue(60, minutesAgo(60), now)).toBe(true)
    expect(isShopRuleReminderDue(60, now + 1, now)).toBe(true)
    expect(isShopRuleReminderDue(0, null, now)).toBe(false)
  })

  it('falls back to every day for a missing or unknown interval', () => {
    expect(shopRuleReminderMinutes(undefined)).toBe(1440)
    expect(shopRuleReminderMinutes(1)).toBe(1440)
    expect(shopRuleReminderMinutes(0)).toBe(0)
    expect(shopRuleReminderMinutes(30)).toBe(30)
  })

  it('carries the unread number into the sidebar and the phone menu', () => {
    const items = [
      {
        name: 'Shop rules',
        href: '/dashboard/shop-rules',
        iconKey: 'shop-rules' as const,
        badge: 2,
      },
    ]
    for (const sections of [buildShellNavSections(items), buildShellMoreSections(items)]) {
      expect(sections.flatMap((s) => s.items)[0]?.badge).toBe(2)
    }
  })

  it('blames the connection only when it is the connection', () => {
    expect(shopRuleErrorMessage({ code: 'unavailable' })).toContain('connection')
    expect(shopRuleErrorMessage({ code: 'permission-denied' })).toContain('permission-denied')
    expect(shopRuleErrorMessage(new TypeError('x'))).toContain('TypeError')
  })

  it('is in the menu for owners and for staff with no permissions', () => {
    for (const isSuperAdmin of [true, false]) {
      const names = filterDashboardNavItems(DASHBOARD_NAV_DEFINITIONS, {
        isSuperAdmin,
        isManager: false,
        canUseFeature: () => true,
        canViewModule: () => false,
      }).map((item) => item.name)
      expect(names).toContain('Shop rules')
    }
  })
})
