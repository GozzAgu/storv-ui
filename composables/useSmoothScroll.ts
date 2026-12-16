import { onBeforeUnmount, onMounted } from 'vue'
import type Lenis from 'lenis'
import 'lenis/dist/lenis.css'

/**
 * Eased, slightly weighted wheel and trackpad scrolling (Lenis) for the marketing site and the
 * app. Touch scrolling stays native, and people who ask for reduced motion keep the browser's
 * own scrolling.
 */
let lenis: Lenis | null = null

/** The running instance, or null (server, reduced motion, or not mounted yet). */
export function getSmoothScroll(): Lenis | null {
  return lenis
}

/** Anything that scrolls on its own, or floats above the page, keeps native scrolling. */
const NATIVE_SCROLL_SELECTOR = [
  '[data-lenis-prevent]',
  '[role="dialog"]',
  '[role="menu"]',
  '[role="listbox"]',
  '.mk-menu',
  '.s-popover',
  '.s-menu',
  '.s-hovercard',
  '.s-sidebar__nav',
  '.s-bottomnav__panel',
].join(', ')

interface SmoothScrollOptions {
  /**
   * Pause while the page underneath is locked (a dialog or the tutorial sets overflow: hidden
   * on <html> or <body>), so the wheel never scrolls what sits behind an overlay.
   */
  followScrollLocks?: boolean
  /** How quickly scrolling catches up with the wheel, 0 to 1 (default 0.1). */
  lerp?: number
  /** Distance per wheel notch (default 1). */
  wheelMultiplier?: number
}

export function useSmoothScroll(options: SmoothScrollOptions = {}) {
  let media: MediaQueryList | null = null
  let lockObserver: MutationObserver | null = null

  // Inline styles only: Lenis's own "stopped" class also hides overflow, and reading the
  // computed value would keep it stopped for good.
  function pageLocked() {
    const locked = (el: HTMLElement) =>
      el.style.overflow === 'hidden' || el.style.overflowY === 'hidden'
    return locked(document.documentElement) || locked(document.body)
  }

  function syncLock() {
    if (!lenis) return
    if (pageLocked()) lenis.stop()
    else lenis.start()
  }

  async function start() {
    if (lenis || media?.matches) return
    const { default: LenisCtor } = await import('lenis')
    if (lenis || media?.matches) return
    lenis = new LenisCtor({
      autoRaf: true,
      // Each frame closes this share of the gap to where the wheel is heading: higher is snappier
      lerp: options.lerp ?? 0.1,
      wheelMultiplier: options.wheelMultiplier ?? 1,
      allowNestedScroll: true,
      prevent: (node) => node.closest(NATIVE_SCROLL_SELECTOR) !== null,
    })
    if (options.followScrollLocks) {
      lockObserver = new MutationObserver(syncLock)
      const watch = { attributes: true, attributeFilter: ['style'] }
      lockObserver.observe(document.documentElement, watch)
      lockObserver.observe(document.body, watch)
      syncLock()
    }
  }

  function stop() {
    lockObserver?.disconnect()
    lockObserver = null
    lenis?.destroy()
    lenis = null
  }

  function onMotionChange() {
    if (media?.matches) stop()
    else void start()
  }

  onMounted(() => {
    media = window.matchMedia('(prefers-reduced-motion: reduce)')
    media.addEventListener('change', onMotionChange)
    void start()
  })

  onBeforeUnmount(() => {
    media?.removeEventListener('change', onMotionChange)
    stop()
  })

  return {
    /** Freeze page scrolling (an open menu or dialog), then let it go again. */
    lock: () => lenis?.stop(),
    unlock: () => lenis?.start(),
    /** Line up with the real scroll position at once (after the router jumps to a new page). */
    resync: () => lenis?.scrollTo(window.scrollY, { immediate: true, force: true }),
  }
}
