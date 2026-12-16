/**
 * Menus and popovers grow out of the spot that opened them and shrink back into it.
 *
 * The origin is the last pointer press when it was recent (a click or tap), otherwise the
 * centre of the anchor element (keyboard opening). It is clamped to the panel's edges, so a
 * menu below and left of its button grows from its top-right corner, one above it from the
 * bottom, and so on.
 */

type Anchor = Element | DOMRect | null | undefined

const POINTER_FRESH_MS = 800

let lastPointer: { x: number; y: number; at: number } | null = null
let listening = false

function listen() {
  if (listening || typeof window === 'undefined') return
  listening = true
  window.addEventListener(
    'pointerdown',
    (event) => {
      lastPointer = { x: event.clientX, y: event.clientY, at: performance.now() }
    },
    { capture: true, passive: true }
  )
}

listen()

function reducedMotion() {
  return (
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

function anchorPoint(anchor: Anchor): { x: number; y: number } | null {
  if (lastPointer && performance.now() - lastPointer.at < POINTER_FRESH_MS) {
    return { x: lastPointer.x, y: lastPointer.y }
  }
  if (!anchor) return null
  const rect = anchor instanceof Element ? anchor.getBoundingClientRect() : anchor
  return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
}

/** Sets the panel's transform-origin to the opening point, clamped inside the panel. */
export function setGrowOrigin(panel: HTMLElement, anchor?: Anchor) {
  const point = anchorPoint(anchor)
  if (!point) return
  const rect = panel.getBoundingClientRect()
  const x = Math.min(Math.max(point.x - rect.left, 0), rect.width)
  const y = Math.min(Math.max(point.y - rect.top, 0), rect.height)
  panel.style.transformOrigin = `${Math.round(x)}px ${Math.round(y)}px`
}

const GROW_IN: Keyframe[] = [
  { opacity: 0, transform: 'scale(0.86)', filter: 'blur(3px)' },
  { opacity: 1, transform: 'scale(1)', filter: 'blur(0)' },
]

const SHRINK_OUT: Keyframe[] = [
  { opacity: 1, transform: 'scale(1)', filter: 'blur(0)' },
  { opacity: 0, transform: 'scale(0.92)', filter: 'blur(2px)' },
]

/** Grows the panel from its opening point. Calls `done` when finished. */
export function growIn(panel: Element, anchor?: Anchor, done?: () => void) {
  const el = panel as HTMLElement
  if (typeof el.animate !== 'function') return done?.()
  setGrowOrigin(el, anchor)
  const animation = reducedMotion()
    ? el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, easing: 'linear' })
    : el.animate(GROW_IN, { duration: 260, easing: 'cubic-bezier(0.2, 0.9, 0.3, 1.08)' })
  animation.onfinish = () => done?.()
  animation.oncancel = () => done?.()
}

/** Shrinks the panel back into where it came from. Calls `done` when finished. */
export function shrinkOut(panel: Element, done?: () => void) {
  const el = panel as HTMLElement
  if (typeof el.animate !== 'function') return done?.()
  const animation = reducedMotion()
    ? el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 100, easing: 'linear' })
    : el.animate(SHRINK_OUT, { duration: 150, easing: 'cubic-bezier(0.4, 0, 1, 1)' })
  animation.onfinish = () => done?.()
  animation.oncancel = () => done?.()
}
