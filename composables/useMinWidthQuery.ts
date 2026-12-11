import { ref, onMounted, onUnmounted } from 'vue'

/**
 * Client-only `matchMedia('(min-width: Xpx)')`. False on SSR / before mount.
 * Use 1024 for Tailwind `lg`.
 */
export function useMinWidthQuery(minWidthPx: number, options: { readNow?: boolean } = {}) {
  // readNow: read the width during setup on the client (only for client-rendered pages, where
  // there is no server HTML to mismatch), so route handling at setup sees the real width.
  const matches = ref(
    options.readNow === true &&
      import.meta.client &&
      window.matchMedia(`(min-width: ${minWidthPx}px)`).matches
  )
  let mq: MediaQueryList | null = null
  let onChange: (() => void) | null = null

  onMounted(() => {
    mq = window.matchMedia(`(min-width: ${minWidthPx}px)`)
    onChange = () => {
      matches.value = mq!.matches
    }
    onChange()
    mq.addEventListener('change', onChange)
  })

  onUnmounted(() => {
    if (mq && onChange) mq.removeEventListener('change', onChange)
  })

  return matches
}
