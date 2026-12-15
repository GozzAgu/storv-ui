/**
 * Public pages outside the marketing layout that stay light like the site, so a visitor who taps
 * "Start free" on the white site never lands on a dark form. The app keeps the visitor's theme.
 */
export const LIGHT_ONLY_AUTH_PATHS = ['/signin', '/signup', '/forgot-password', '/auth/action']

export function isLightOnlyAuthPath(path: string): boolean {
  const clean = path.replace(/\/+$/, '') || '/'
  return LIGHT_ONLY_AUTH_PATHS.includes(clean)
}
