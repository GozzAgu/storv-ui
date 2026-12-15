import { onBeforeMount, onUnmounted } from 'vue'
import { useThemeStore } from '~/stores/theme'

/**
 * Keeps a public page light whatever the phone or browser prefers, like the marketing site:
 * marks <html> so the theme store skips dark, and asks browsers not to auto-darken it.
 * Leaving the page (for the app) hands the visitor's own theme back.
 */
export function useLightOnlyPage() {
  useHead({
    meta: [
      { name: 'color-scheme', content: 'only light' },
      { name: 'darkreader-lock', content: 'true' },
    ],
  })

  const set = (on: boolean) => {
    const html = document.documentElement
    if (on) html.dataset.lightOnly = '1'
    else delete html.dataset.lightOnly
    useThemeStore().applyTheme()
    // Recolour the app's own theme-color tag; a second tag here would take it away on leaving
    if (on) document.getElementById('theme-color-meta')?.setAttribute('content', '#ffffff')
  }

  if (import.meta.client) set(true)
  onBeforeMount(() => set(true))
  onUnmounted(() => set(false))
}
