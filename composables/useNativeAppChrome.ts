import { isCapacitorNative } from '~/utils/capacitor-env'

/**
 * Native status bar + launch splash for the Capacitor shell. No-ops on web or without the plugins.
 * Both are called once from plugins/00.capacitor.client.ts after the app has mounted.
 */

/**
 * Keep the status bar legible: light content on a dark background, dark content on a light one.
 * Follows the `dark` class on <html> — the painted theme — so it tracks explicit light/dark, the
 * `system` setting, and the auth/marketing pages that force light regardless of preference.
 */
export function startNativeStatusBar() {
  if (import.meta.server || !isCapacitorNative()) return
  const root = document.documentElement
  let last: boolean | null = null

  async function apply(dark: boolean) {
    if (dark === last) return
    last = dark
    try {
      const { StatusBar, Style } = await import('@capacitor/status-bar')
      // Capacitor's names are counterintuitive: Style.Dark means light text (for a dark background),
      // Style.Light means dark text (for a light background).
      await StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light })
    } catch {
      /* plugin unavailable (web) */
    }
  }

  const sync = () => void apply(root.classList.contains('dark'))
  sync()
  new MutationObserver(sync).observe(root, { attributes: true, attributeFilter: ['class'] })
}

/** Hide the launch splash once the web shell has painted (launchAutoHide is off, so we control it). */
export async function hideNativeSplash() {
  if (import.meta.server || !isCapacitorNative()) return
  try {
    const { SplashScreen } = await import('@capacitor/splash-screen')
    await SplashScreen.hide()
  } catch {
    /* plugin unavailable (web) */
  }
}
