/** Says what actually went wrong, so a refused save isn't blamed on the internet. */
export function shopRuleErrorMessage(error: unknown): string {
  const code = String((error as { code?: unknown } | null)?.code ?? '').replace(/^firestore\//, '')
  if (code === 'unavailable' || code === 'deadline-exceeded') {
    return "We couldn't reach Storvv. Check your connection and try again."
  }
  if (code === 'permission-denied') {
    return "Your account wasn't allowed to do that. Refresh the page and try again. (permission-denied)"
  }
  const reason = code || (error instanceof Error ? error.name : '') || 'unknown'
  return `Something went wrong. Refresh the page and try again. (${reason})`
}
