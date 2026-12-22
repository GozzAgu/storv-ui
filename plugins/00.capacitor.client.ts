import { Capacitor } from '@capacitor/core'
import { setCapacitorNativeAppState } from '~/composables/useCapacitorNativeApp'
import { isCapacitorNative, markCapacitorDocument } from '~/utils/capacitor-env'
import {
  isCapacitorMarketingRoot,
  redirectCapacitorRootToSignIn,
} from '~/utils/capacitor-root-path'
import { startNativeKeyboardHandling } from '~/composables/useNativeKeyboardInset'
import { hideNativeSplash, startNativeStatusBar } from '~/composables/useNativeAppChrome'
import { stripNativeWebFontLinks } from '~/utils/capacitor-native-perf'
import { startTableScrollAxisLock } from '~/utils/native-scroll-axis-lock'
function detectNativeShell(): boolean {
  if (import.meta.server) return false
  try {
    if (Capacitor.isNativePlatform()) return true
  } catch {
    /* ignore */
  }
  if (isCapacitorNative()) return true
  return document.documentElement.classList.contains('capacitor-native')
}

/**
 * Capacitor shell: reveal document, force /signin (not marketing /), keep router guard.
 */
export default defineNuxtPlugin({
  name: 'capacitor-native',
  enforce: 'pre',
  setup(nuxtApp) {
    if (import.meta.server) return

    const native = detectNativeShell()
    setCapacitorNativeAppState(native)
    if (!native) return

    markCapacitorDocument()
    stripNativeWebFontLinks()
    void startNativeKeyboardHandling()
    startTableScrollAxisLock()

    // Status bar follows the theme, and the launch splash hides once the shell has painted.
    // Deferred to app:mounted so Pinia and the theme store are ready.
    nuxtApp.hook('app:mounted', () => {
      startNativeStatusBar()
      void hideNativeSplash()
    })

    if (redirectCapacitorRootToSignIn()) return

    const router = useRouter()

    router.beforeEach((to) => {
      if (isCapacitorMarketingRoot(to.path)) {
        return '/signin'
      }
    })

    nuxtApp.hook('page:finish', () => {
      if (isCapacitorMarketingRoot(router.currentRoute.value.path)) {
        void router.replace('/signin')
      }
    })

    markCapacitorDocument()
    setTimeout(markCapacitorDocument, 0)
  },
})
