import { computed, watch, type Ref } from 'vue'
import { useMinWidthQuery } from '~/composables/useMinWidthQuery'

/**
 * Shows a list page's "new" form as a full page on desktop, kept in the URL as ?view=<key>, so
 * it survives a refresh and the back button closes it. Phones keep the drawer.
 *
 * `open` is the form's existing open flag: openers keep setting it, this keeps the URL in step.
 *
 * Edit forms need to know which record they edit, which the URL doesn't carry: pass
 * `{ fromUrl: false }` and a refresh or a forward visit to ?view=<key> just drops the param.
 */
export function useRoutedFormPage(
  open: Ref<boolean>,
  key = 'new',
  options: { fromUrl?: boolean } = {}
) {
  const fromUrl = options.fromUrl ?? true
  const route = useRoute()
  const router = useRouter()
  const isWide = useMinWidthQuery(1024, { readNow: true })

  const isPage = computed(() => isWide.value && open.value)
  const back = computed(() => route.path)

  watch(open, (isOpen) => {
    if (isOpen && isWide.value && route.query.view !== key) {
      void router.push({ query: { ...route.query, view: key } })
    } else if (!isOpen && route.query.view === key) {
      const { view: _view, ...query } = route.query
      void router.replace({ query })
    }
  })

  watch(
    () => route.query.view,
    (view) => {
      if (!isWide.value) return
      if (view === key) {
        if (fromUrl) open.value = true
        else if (!open.value) {
          const { view: _view, ...query } = route.query
          void router.replace({ query })
        }
      } else if (open.value) open.value = false
    },
    { immediate: true }
  )

  return { isPage, back }
}
