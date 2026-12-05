/** Splits notifications (newest first) into Today, Yesterday and Earlier for the panel. */
export interface NotificationGroup<T> {
  label: 'Today' | 'Yesterday' | 'Earlier'
  items: T[]
}

function startOfDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

export function groupNotificationsByDay<T extends { createdAt?: unknown }>(
  items: T[],
  now: Date = new Date()
): NotificationGroup<T>[] {
  const today = startOfDay(now)
  const yesterday = today - 86_400_000
  const groups: NotificationGroup<T>[] = [
    { label: 'Today', items: [] },
    { label: 'Yesterday', items: [] },
    { label: 'Earlier', items: [] },
  ]
  for (const item of items) {
    const raw = item.createdAt
    const date = raw instanceof Date ? raw : raw ? new Date(raw as string | number) : now
    const t = Number.isNaN(date.getTime()) ? today : date.getTime()
    const group = t >= today ? groups[0]! : t >= yesterday ? groups[1]! : groups[2]!
    group.items.push(item)
  }
  return groups.filter((g) => g.items.length > 0)
}
