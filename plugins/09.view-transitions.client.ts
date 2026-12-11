import { nextTick } from 'vue'

/**
 * Inside the app, a new page fades in instead of cutting. This is a plain CSS animation on the page
 * area only (`.s-page-enter` in assets/css/ds/brand.css), not a View Transition: those freeze the
 * whole screen while the next page renders, which stalled the side menu's highlight mid-glide.
 * The sidebar and top bar stay live and never fade.
 */
export default defineNuxtPlugin(() => {
  const router = useRouter()
  const inApp = (path: string) =>
    path.startsWith('/dashboard') || path.startsWith('/demo/dashboard')
  const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

  router.afterEach(async (to, from, failure) => {
    if (failure || to.path === from.path || !inApp(to.path) || !inApp(from.path)) return
    if (reducedMotion()) return
    await nextTick()
    const area = document.querySelector<HTMLElement>('.s-shell__content')
    if (!area) return
    // Restart the fade if the person clicks through pages quickly
    area.classList.remove('s-page-enter')
    void area.offsetWidth
    area.classList.add('s-page-enter')
    area.addEventListener('animationend', () => area.classList.remove('s-page-enter'), {
      once: true,
    })
  })
})
