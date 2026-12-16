/**
 * Origins used by Capacitor / Ionic WebViews when the UI is a static shell, plus local dev.
 * Matched exactly on scheme and host (any port), never by prefix: a prefix check would also
 * accept look-alikes such as http://localhost.evil.example or https://127.0.0.1.nip.io.
 */
const CAPACITOR_SCHEMES = new Set(['capacitor:', 'ionic:'])
const LOCAL_WEB_SCHEMES = new Set(['http:', 'https:'])
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1'])

export function isCapacitorOrigin(origin: string): boolean {
  let url: URL
  try {
    url = new URL(origin.trim().toLowerCase())
  } catch {
    return false
  }
  // An Origin header is scheme://host[:port] only.
  if (url.username || url.password || (url.pathname && url.pathname !== '/') || url.search) {
    return false
  }
  if (CAPACITOR_SCHEMES.has(url.protocol)) return url.hostname === 'localhost' && !url.port
  return LOCAL_WEB_SCHEMES.has(url.protocol) && LOCAL_HOSTS.has(url.hostname)
}
