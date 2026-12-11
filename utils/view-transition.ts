import { nextTick } from 'vue'

/**
 * Smooth swaps inside the app (page to page, grid to table) with the browser's View Transitions:
 * the old content fades out while the new one fades in and rises slightly. Only the page area
 * moves; the sidebar and top bar stay still (see "View transitions" in assets/css/ds/brand.css).
 *
 * Falls back to an instant swap where the browser has no View Transitions, or the person asked
 * for reduced motion.
 */

interface ViewTransitionHandle {
  finished: Promise<void>
  ready: Promise<void>
  updateCallbackDone: Promise<void>
}

type StartViewTransition = (update: () => Promise<void> | void) => ViewTransitionHandle

/**
 * A transition that's skipped (another one started, e.g. a quick second click) rejects its
 * promises; that's expected, so keep it out of the console and error reporting.
 */
function quiet(transition: ViewTransitionHandle): Promise<void> {
  transition.ready.catch(() => undefined)
  transition.updateCallbackDone.catch(() => undefined)
  return transition.finished.catch(() => undefined)
}

function starter(): StartViewTransition | null {
  if (typeof document === 'undefined') return null
  const start = (document as Document & { startViewTransition?: StartViewTransition })
    .startViewTransition
  if (typeof start !== 'function') return null
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return null
  return start.bind(document)
}

/**
 * What moves: `page` is the whole page area (page to page); `view` is only the element marked
 * `.s-view-swap` (a list switching between grid and table), so the rest of the page stays still.
 */
export type ViewTransitionScope = 'page' | 'view'

const SCOPE_CLASS: Record<ViewTransitionScope, string> = { page: 's-vt', view: 's-vt-view' }

/** Name the moving part for the transition only, so it never changes stacking at other times. */
function markRunning(finished: Promise<void>, scope: ViewTransitionScope = 'page') {
  const root = document.documentElement
  root.classList.add(SCOPE_CLASS[scope])
  finished.finally(() => root.classList.remove(SCOPE_CLASS[scope]))
}

/** Runs `update` (a state change that re-renders part of the page) as a smooth swap. */
export function withViewTransition(update: () => void, scope: ViewTransitionScope = 'page'): void {
  const start = starter()
  if (!start) {
    update()
    return
  }
  document.documentElement.classList.add(SCOPE_CLASS[scope])
  const transition = start(async () => {
    update()
    await nextTick()
  })
  markRunning(quiet(transition), scope)
}

/**
 * For route changes: starts a transition and resolves once the browser has captured the old page,
 * so navigation can carry on. Call `done` after the new page has rendered; it also ends itself
 * after `maxWaitMs` so a slow page never leaves the screen frozen.
 */
export function beginViewTransition(maxWaitMs = 300): Promise<(() => void) | null> {
  const start = starter()
  if (!start) return Promise.resolve(null)
  document.documentElement.classList.add('s-vt')
  return new Promise((captured) => {
    const transition = start(
      () =>
        new Promise<void>((rendered) => {
          const timer = setTimeout(rendered, maxWaitMs)
          captured(() => {
            clearTimeout(timer)
            rendered()
          })
        })
    )
    markRunning(quiet(transition))
  })
}
