/** "25 Dec 2026, 14:05": the time matters when someone says they were never told. */
export function formatRuleTime(value: string | null): string {
  if (!value) return ''
  return new Date(value).toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

/** "25 Dec 2026": for narrow screens, where the time would be cut off. */
export function formatRuleDate(value: string | null): string {
  if (!value) return ''
  return new Date(value).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}
