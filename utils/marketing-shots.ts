/**
 * App screenshots on the marketing site (public/marketing/app, made by
 * `npm run marketing:screenshots`).
 *
 * The version goes on every URL, so browsers and CDNs drop old copies as soon as the
 * screens are re-captured. Change it whenever the images are replaced.
 */
export const APP_SHOT_VERSION = '2026-12-02b'

export type AppShotName =
  | 'overview'
  | 'inventory'
  | 'sales'
  | 'customers'
  | 'branches'
  | 'team'
  | 'tradeins'

export function appShot(name: AppShotName): string {
  return `/marketing/app/${name}.webp?v=${APP_SHOT_VERSION}`
}
