import { computed, getCurrentInstance, onBeforeUnmount, onMounted, ref, watch } from 'vue'

/** If a list's fetch never starts (nothing to load), stop showing its skeleton after this long. */
const FIRST_LOAD_FALLBACK_MS = 8000

/**
 * Whether a list is still waiting for its first load.
 *
 * A store's `loading` flag starts out false and its fetch often waits for the signed-in user or the
 * current branch, so a page that shows its skeleton only while `loading` is true renders a blank
 * screen (or a flash of its empty state) first. `pending` is true from the first frame until the
 * list has data or a fetch has finished, and again whenever a fetch runs while the list is empty.
 */
export function useFirstLoad(isLoading: () => boolean, hasData: () => boolean) {
  const settled = ref(hasData())
  let started = isLoading()

  watch(
    isLoading,
    (loading) => {
      if (loading) started = true
      else if (started) settled.value = true
    },
    { flush: 'sync' }
  )

  watch(
    hasData,
    (has) => {
      if (has) settled.value = true
    },
    { flush: 'sync' }
  )

  if (getCurrentInstance()) {
    let timer: ReturnType<typeof setTimeout> | null = null
    onMounted(() => {
      if (!settled.value) timer = setTimeout(() => (settled.value = true), FIRST_LOAD_FALLBACK_MS)
    })
    onBeforeUnmount(() => {
      if (timer) clearTimeout(timer)
    })
  }

  const pending = computed(() => !hasData() && (isLoading() || !settled.value))

  /**
   * Wrap the page's first fetch: some stores return early (no branch yet, demo data, cached) without
   * ever setting `loading`, so the fetch finishing is the reliable sign that the list is ready.
   */
  function track<T>(work: Promise<T>): Promise<T> {
    return work.finally(() => {
      settled.value = true
    })
  }

  return { pending, settled, track }
}
