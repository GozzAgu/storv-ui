import { useAuthStore } from '~/stores/auth'
import { useThemeStore } from '~/stores/theme'
import { isLightOnlyAuthPath } from '~/utils/light-only-pages'

export default defineNuxtPlugin(() => {
  if (import.meta.client) {
    // Sign-in and sign-up are light like the site: mark them before the first theme is applied
    if (isLightOnlyAuthPath(window.location.pathname)) {
      document.documentElement.dataset.lightOnly = '1'
    }
    useThemeStore().initTheme()
  }
})
