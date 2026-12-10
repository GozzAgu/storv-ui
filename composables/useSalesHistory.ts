import { computed, ref, shallowRef } from 'vue'
import { collection, documentId, endAt, getDocs, orderBy, query, startAt } from 'firebase/firestore'
import { useFirestore } from '~/composables/useFirestore'
import { getQueryUserId } from '~/composables/useFirestorePaths'
import { useAuthStore } from '~/stores/auth'
import { useReceiptsStore } from '~/stores/receipts'
import { resolveApiPath } from '~/utils/api-url'
import {
  addDaysToKey,
  addMonthsToKey,
  buildSalesHistory,
  firstDayOfMonth,
  monthOfDay,
  salesDayKey,
  salesHistoryFromReceipts,
  type SalesHistory,
  type SalesRollup,
} from '~/utils/sales-rollups'

/** Days read from live sales; older days come from the server's summaries. */
export const LIVE_SALES_DAYS = 35
/** Whole months kept at day level (the 12-week chart needs about three). */
const DETAIL_MONTHS = 4
/** How long a loaded history is reused before asking the server again. */
const STALE_AFTER_MS = 10 * 60_000
/** A first-time build runs in steps; give it a few before falling back. */
const MAX_REFRESH_STEPS = 4

type Source = 'summaries' | 'receipts'

// One history per session, shared by every screen that asks.
const storedMonths = shallowRef<SalesRollup[]>([])
const storedDays = shallowRef<SalesRollup[]>([])
const source = ref<Source | null>(null)
const loading = ref(false)
let loadedKey = ''
let loadedAt = 0
let inflight: Promise<void> | null = null

function windowKeys(now = new Date()) {
  const today = salesDayKey(now)!
  return {
    detailFrom: firstDayOfMonth(addMonthsToKey(monthOfDay(today), -DETAIL_MONTHS)),
    liveFrom: addDaysToKey(today, -(LIVE_SALES_DAYS - 1)),
  }
}

async function readSummaries(ownerUserId: string, storeId: string, detailFrom: string) {
  const db = useFirestore().getFirestoreInstance()
  if (!db) throw new Error('Firestore unavailable')
  const col = collection(db, 'users', ownerUserId, 'stores', storeId, 'salesRollups')
  const [months, days] = await Promise.all([
    getDocs(query(col, orderBy(documentId()), startAt('month_'), endAt('month_'))),
    getDocs(query(col, orderBy(documentId()), startAt(`day_${detailFrom}`), endAt('day_'))),
  ])
  storedMonths.value = months.docs.map((d) => d.data() as SalesRollup)
  storedDays.value = days.docs.map((d) => d.data() as SalesRollup)
}

/** Asks the server to bring the summaries up to date; false if they aren't built yet. */
async function refreshOnServer(ownerUserId: string, storeId: string): Promise<boolean> {
  const authStore = useAuthStore()
  const token = await authStore.currentUser?.getIdToken()
  if (!token) return false
  for (let step = 0; step < MAX_REFRESH_STEPS; step++) {
    const result = await $fetch<{ ready: boolean }>(resolveApiPath('/api/sales/rollups/refresh'), {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: { ownerUserId, storeId },
    })
    if (result.ready) return true
  }
  return false
}

async function load(options?: { force?: boolean }): Promise<void> {
  const receiptsStore = useReceiptsStore()
  const { isDemoModeActive } = await import('~/utils/demo-mode')
  if (isDemoModeActive()) {
    // The demo keeps every sale on the device; summarise them here.
    source.value = 'receipts'
    return
  }

  const ownerUserId = await getQueryUserId()
  const { getCurrentStoreId } = await import('~/composables/useCurrentStore')
  const storeId = await getCurrentStoreId()
  if (!ownerUserId || !storeId) return

  const key = `${ownerUserId}/${storeId}`
  const fresh = loadedKey === key && Date.now() - loadedAt < STALE_AFTER_MS
  if (fresh && !options?.force) return
  if (inflight) return inflight

  inflight = (async () => {
    loading.value = source.value === null || loadedKey !== key
    try {
      const ready = await refreshOnServer(ownerUserId, storeId)
      if (!ready) throw new Error('Sales summaries are still being built')
      await readSummaries(ownerUserId, storeId, windowKeys().detailFrom)
      source.value = 'summaries'
    } catch (error) {
      // Summaries unavailable: fall back to the full history, as before they existed.
      console.warn('Sales summaries unavailable, loading every sale instead', error)
      await receiptsStore.fetchReceipts({ scope: 'all' })
      source.value = 'receipts'
    } finally {
      loadedKey = key
      loadedAt = Date.now()
      loading.value = false
      inflight = null
    }
  })()
  return inflight
}

/** Forget the loaded history (store switch, sign-out). */
export function resetSalesHistory(): void {
  storedMonths.value = []
  storedDays.value = []
  source.value = null
  loadedKey = ''
  loadedAt = 0
}

/**
 * The store's whole sales history at summary level: whole months, then days for the last few
 * months, with the most recent days built from live sales so today's figures are instant.
 * Call `load()` before reading; `history` is null until then.
 */
export function useSalesHistory() {
  const receiptsStore = useReceiptsStore()

  const history = computed((): SalesHistory | null => {
    if (source.value === null) return null
    const { detailFrom, liveFrom } = windowKeys()
    if (source.value === 'receipts') {
      return salesHistoryFromReceipts(receiptsStore.receipts, detailFrom)
    }
    return buildSalesHistory({
      detailFrom,
      liveFrom,
      storedMonths: storedMonths.value,
      storedDays: storedDays.value,
      liveReceipts: receiptsStore.receipts,
    })
  })

  return { history, loading, load }
}
