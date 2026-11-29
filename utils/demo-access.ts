/**
 * Both demos are open to everyone: the quick look (one shop) and the full tour (every branch,
 * the guided tour). `/demo` lets the visitor choose; `/demo?start=quick|full` goes straight in.
 */

export type DemoEntry = { kind: 'chooser' } | { kind: 'enter'; variant: 'quick' | 'full' }

/**
 * What a visit to a demo page should do. `/demo` is the chooser. Pages behind it open the
 * variant this browser chose, or the quick look when it hasn't chosen yet.
 */
export function resolveDemoEntry(
  path: string,
  storedVariant: 'quick' | 'full' | null
): DemoEntry {
  if (path === '/demo' || path === '/demo/') return { kind: 'chooser' }
  return { kind: 'enter', variant: storedVariant ?? 'quick' }
}
