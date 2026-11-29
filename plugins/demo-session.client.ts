import {
  clearDemoSession,
  getStoredDemoVariant,
  isDemoRoutePath,
  markDemoSessionActive,
  toDemoDashboardPath,
} from '~/utils/demo-mode'
import { enterDemoVariant, initDemoAuth, syncDemoToPinia } from '~/utils/demo-bridge'
import { canOpenDemo, resolveDemoEntry } from '~/utils/demo-access'

/**
 * Demo routes share the same theme system as the signed-in dashboard.
 * Only toggle a document hook for optional demo-specific CSS. never force dark/light here,
 * or navigation fights `useThemeStore().applyTheme()` and the theme flips between pages.
 */
function applyDemoDocumentTheme(active: boolean) {
  if (!import.meta.client) return
  const html = document.documentElement
  const wasActive = html.classList.contains('demo-dashboard')
  html.classList.toggle('demo-dashboard', active)

  if (wasActive === active) return

  if (!active) {
    const themeStore = useThemeStore()
    if (themeStore.initialized) {
      themeStore.applyTheme()
    } else {
      html.classList.remove('dark')
      html.style.colorScheme = ''
    }
  }
}

export default defineNuxtPlugin(() => {
  const router = useRouter()
  const demoAccessKey = String(useRuntimeConfig().public.demoAccessKey || '')

  if (import.meta.client) {
    applyDemoDocumentTheme(isDemoRoutePath(window.location.pathname))
  }

  router.beforeEach(async (to) => {
    if (isDemoRoutePath(to.path)) {
      // Also remembers an access key passed as ?access=…
      const hasAccess = canOpenDemo(to.query, demoAccessKey, import.meta.dev)

      const entry = resolveDemoEntry(to.path, hasAccess, getStoredDemoVariant())
      // The chooser is open to everyone and isn't part of a demo session itself
      if (entry.kind === 'chooser') {
        applyDemoDocumentTheme(false)
        return
      }
      // The quick look is public; the full tour needs the access link
      if (entry.kind === 'locked') {
        return { path: '/demo', query: { locked: '1' }, replace: true }
      }
      if (getStoredDemoVariant() !== entry.variant) enterDemoVariant(entry.variant)

      applyDemoDocumentTheme(true)
      markDemoSessionActive()
      initDemoAuth()
      await syncDemoToPinia()
      return
    }

    applyDemoDocumentTheme(false)

    if (to.path.startsWith('/dashboard') && !to.path.startsWith('/demo/dashboard')) {
      try {
        if (sessionStorage.getItem('storvv-demo-session') === '1') {
          return {
            path: toDemoDashboardPath(to.path),
            query: to.query,
            hash: to.hash,
          }
        }
      } catch {
        /* ignore */
      }
    }

    if (!isDemoRoutePath(to.path) && !to.path.startsWith('/demo/dashboard')) {
      const fromDemo = router.options.history.state?.back
      if (typeof fromDemo === 'string' && isDemoRoutePath(fromDemo)) {
        clearDemoSession()
      }
    }
  })
})
