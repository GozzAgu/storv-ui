import { describe, expect, it } from 'vitest'
import { groupNotificationsByDay } from '~/utils/notification-groups'

type Item = { id: string; createdAt?: Date }

describe('groupNotificationsByDay', () => {
  const now = new Date(2026, 11, 5, 15, 0)

  it('groups into Today, Yesterday and Earlier, skipping empty groups', () => {
    const groups = groupNotificationsByDay<Item>(
      [
        { id: 'a', createdAt: new Date(2026, 11, 5, 9, 0) },
        { id: 'b', createdAt: new Date(2026, 11, 4, 22, 0) },
        { id: 'c', createdAt: new Date(2026, 10, 30) },
      ],
      now
    )
    expect(groups.map((g) => [g.label, g.items.map((i) => i.id)])).toEqual([
      ['Today', ['a']],
      ['Yesterday', ['b']],
      ['Earlier', ['c']],
    ])
  })

  it('treats a missing date as today', () => {
    expect(groupNotificationsByDay<Item>([{ id: 'x' }], now)[0]!.label).toBe('Today')
  })
})
