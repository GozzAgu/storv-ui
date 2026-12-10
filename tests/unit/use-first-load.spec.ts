import { describe, expect, it } from 'vitest'
import { ref } from 'vue'
import { useFirstLoad } from '~/composables/useFirstLoad'

describe('useFirstLoad', () => {
  it('is pending before a fetch starts, so the skeleton shows from the first frame', () => {
    const loading = ref(false)
    const items = ref<string[]>([])
    const { pending } = useFirstLoad(
      () => loading.value,
      () => items.value.length > 0
    )

    expect(pending.value).toBe(true)
  })

  it('stays pending while loading, then settles on an empty list once the fetch ends', () => {
    const loading = ref(false)
    const items = ref<string[]>([])
    const { pending } = useFirstLoad(
      () => loading.value,
      () => items.value.length > 0
    )

    loading.value = true
    expect(pending.value).toBe(true)
    loading.value = false
    expect(pending.value).toBe(false)
  })

  it('is not pending when the list already has data', () => {
    const { pending } = useFirstLoad(
      () => false,
      () => true
    )

    expect(pending.value).toBe(false)
  })

  it('is pending again when a later fetch runs on an empty list (switching branch)', () => {
    const loading = ref(false)
    const items = ref<string[]>(['a'])
    const { pending } = useFirstLoad(
      () => loading.value,
      () => items.value.length > 0
    )

    items.value = []
    loading.value = true
    expect(pending.value).toBe(true)
    loading.value = false
    expect(pending.value).toBe(false)
  })
})
