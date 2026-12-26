import { onBeforeUnmount, onMounted, watch, type Ref } from 'vue'
import { useMarketingMotion } from '~/composables/useMarketingMotion'

interface ScrollGlideOptions {
  /** Where the effect should be for the current scroll position. */
  target: () => number
  /** Paint the effect at this value. */
  draw: (value: number) => void
  /** Seconds to close about two thirds of the gap: higher is silkier. */
  glide: number
  /** Stop once this close to the target. */
  settle: number
}

/**
 * Follows the scroll with momentum: each frame closes part of the gap to where the page is, so
 * wheel ticks melt into one glide that eases to a stop. Runs only while `el` is on screen (or
 * nearly) and moving, and not at all when motion is reduced.
 */
export function useScrollGlide(el: Ref<HTMLElement | null>, options: ScrollGlideOptions) {
  const { still } = useMarketingMotion()
  let value = 0
  let lastTime = 0
  let frame = 0
  let onScreen = false
  let observer: IntersectionObserver | null = null

  function tick(time: number) {
    // Timed, not per frame, so it glides the same on slow and fast screens
    const seconds = Math.min(Math.max(time - lastTime, 0) / 1000, 0.25)
    lastTime = time
    const target = options.target()
    value += (target - value) * (1 - Math.exp(-seconds / options.glide))
    const settled = Math.abs(target - value) <= options.settle
    if (settled) value = target
    options.draw(value)
    frame = settled ? 0 : requestAnimationFrame(tick)
  }

  function wake() {
    if (frame || !onScreen || still.value) return
    lastTime = performance.now()
    frame = requestAnimationFrame(tick)
  }

  function rest() {
    cancelAnimationFrame(frame)
    frame = 0
  }

  /** Level with the page at once, with no glide. */
  function snap() {
    value = options.target()
    options.draw(value)
  }

  onMounted(() => {
    snap()
    observer = new IntersectionObserver(
      ([entry]) => {
        onScreen = !!entry?.isIntersecting
        if (onScreen) snap()
        else rest()
      },
      { rootMargin: '20% 0px' }
    )
    if (el.value) observer.observe(el.value)
    window.addEventListener('scroll', wake, { passive: true })
    window.addEventListener('resize', wake, { passive: true })
  })

  watch(still, (now) => (now ? rest() : wake()), { flush: 'post' })

  onBeforeUnmount(() => {
    rest()
    observer?.disconnect()
    window.removeEventListener('scroll', wake)
    window.removeEventListener('resize', wake)
  })

  return { snap }
}
