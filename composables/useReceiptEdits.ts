import { onBeforeUnmount, onMounted, ref, watch, type Ref } from 'vue'
import { collection, getDocs, limit, orderBy, query } from 'firebase/firestore'
import { useFirestore } from '~/composables/useFirestore'
import { getQueryUserId } from '~/composables/useFirestorePaths'
import { getCurrentStoreId } from '~/composables/useCurrentStore'
import type { ReceiptEditEntry, ReceiptEditKind } from '~/utils/receipt-edit'

/**
 * Reads a sale's edit history (`receipts/{id}/edits`, newest first). Loaded only for edited
 * receipts, and again whenever the edit count changes.
 */
export function useReceiptEdits(
  receiptId: Ref<string | null | undefined>,
  editCount: Ref<number | undefined>
) {
  const edits = ref<ReceiptEditEntry[]>([])
  const loading = ref(false)
  const error = ref<string | null>(null)

  async function load() {
    const id = receiptId.value
    edits.value = []
    error.value = null
    if (!id || !editCount.value) return
    const db = useFirestore().getFirestoreInstance()
    const ownerId = await getQueryUserId()
    const storeId = await getCurrentStoreId()
    if (!db || !ownerId || !storeId) return
    loading.value = true
    try {
      const snap = await getDocs(
        query(
          collection(db, 'users', ownerId, 'stores', storeId, 'receipts', id, 'edits'),
          orderBy('editedAt', 'desc'),
          limit(50)
        )
      )
      if (receiptId.value !== id) return
      edits.value = snap.docs.map((d) => {
        const data = d.data()
        return {
          id: d.id,
          ...(typeof data.kind === 'string' && { kind: data.kind as ReceiptEditKind }),
          changes: Array.isArray(data.changes) ? data.changes : [],
          ...(typeof data.totalFrom === 'number' && { totalFrom: data.totalFrom }),
          ...(typeof data.totalTo === 'number' && { totalTo: data.totalTo }),
          ...(typeof data.amount === 'number' && { amount: data.amount }),
          reason: String(data.reason ?? ''),
          editedBy: String(data.editedBy ?? ''),
          editedByName: String(data.editedByName ?? 'Staff'),
          editNumber: Number(data.editNumber) || 0,
          editedAt: data.editedAt?.toDate ? data.editedAt.toDate() : null,
        }
      })
    } catch (err) {
      console.warn('[receipts] edit history failed', err)
      const code = (err as { code?: string })?.code
      const offline =
        code === 'unavailable' || (typeof navigator !== 'undefined' && navigator.onLine === false)
      error.value = offline
        ? 'You’re offline. The full history will load when you’re back online.'
        : 'Only the latest edit is shown. The full history couldn’t be loaded.'
    } finally {
      loading.value = false
    }
  }

  watch([receiptId, editCount], () => void load(), { immediate: true })

  // Try again once the connection comes back, if the last attempt failed.
  const retry = () => {
    if (error.value) void load()
  }
  onMounted(() => window.addEventListener('online', retry))
  onBeforeUnmount(() => window.removeEventListener('online', retry))

  return { edits, loading, error, reload: load }
}
