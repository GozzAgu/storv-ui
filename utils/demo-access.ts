/**
 * The quick look (one shop) is open to everyone. The full tour (every branch, the guided tour) is
 * for walkthrough calls: the Storvv team opens it once with the private link
 * `/demo?access=<NUXT_PUBLIC_DEMO_ACCESS_KEY>`; this browser then remembers it.
 *
 * This keeps casual visitors out, not a determined one: the key ships in the page and the demo
 * holds only sample data, so nothing private sits behind it. Without a key set, only local
 * development can open the full tour.
 */

const ACCESS_STORAGE_KEY = 'storvv-demo-access'

export function canOpenDemo(
  query: Record<string, unknown>,
  accessKey: string,
  isDev: boolean
): boolean {
  if (isDev) return true
  const key = accessKey.trim()
  if (!key) return false
  const given = Array.isArray(query.access) ? query.access[0] : query.access
  if (typeof given === 'string' && given === key) {
    try {
      localStorage.setItem(ACCESS_STORAGE_KEY, key)
    } catch {
      /* private mode: the link still works for this visit */
    }
    return true
  }
  try {
    return localStorage.getItem(ACCESS_STORAGE_KEY) === key
  } catch {
    return false
  }
}

export type DemoEntry =
  | { kind: 'chooser' }
  | { kind: 'enter'; variant: 'quick' | 'full' }
  | { kind: 'locked' }

/**
 * What a visit to a demo page should do. The chooser (`/demo`) is open to all. Pages behind it
 * open the variant this browser chose; with no choice yet, the full tour when it has access and
 * the quick look otherwise. The full tour without access goes back to the chooser.
 */
export function resolveDemoEntry(
  path: string,
  hasAccess: boolean,
  storedVariant: 'quick' | 'full' | null
): DemoEntry {
  if (path === '/demo' || path === '/demo/') return { kind: 'chooser' }
  const variant = storedVariant ?? (hasAccess ? 'full' : 'quick')
  if (variant === 'full' && !hasAccess) return { kind: 'locked' }
  return { kind: 'enter', variant }
}
