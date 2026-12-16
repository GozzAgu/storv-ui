/**
 * Keeps each store's sales summaries (`salesRollups`) in step with its receipts. See
 * utils/sales-rollups.ts for what a summary holds.
 *
 * Nothing that writes a sale has to call this. `refreshSalesRollups` finds what changed by itself:
 * every receipt write stamps `createdAt` or `updatedAt`, so it reads only the receipts touched
 * since its last run and recomputes the days they belong to. Deleted receipts leave no trace to
 * find, so the delete paths add their day to `dirtyDays` (see `markSalesDaysDirty`).
 *
 * Days inside the app's live window aren't recomputed on every visit (that would re-read a busy
 * shop's whole day each time). They wait in `pendingDays` and are summarised once they settle,
 * before the app starts reading them from here.
 *
 * Docs: `meta`, `day_YYYY-MM-DD`, `month_YYYY-MM`.
 */
import {
  FieldPath,
  FieldValue,
  Timestamp,
  type DocumentReference,
  type DocumentSnapshot,
  type Firestore,
  type Transaction,
} from 'firebase-admin/firestore'
import type { Receipt } from '~/stores/receipts'
import {
  SALES_ROLLUP_VERSION,
  SALES_TIME_ZONE,
  addDaysToKey,
  addMonthsToKey,
  firstDayOfMonth,
  mergeRollups,
  monthOfDay,
  rollupReceiptsByDay,
  salesDayKey,
  salesDayStart,
  toDateValue,
  type SalesRollup,
} from '~/utils/sales-rollups'

/** Days older than this many days are settled: summarised here and read from here by the app. */
export const ROLLUP_SETTLED_AFTER_DAYS = 30
/** Look back a little before the last run, so writes that landed mid-run are not missed. */
const CHANGE_OVERLAP_MS = 5 * 60_000
/** Stop a first-time build in time for the request to finish; the next call carries on. */
const REBUILD_BUDGET_MS = 20_000

const META_ID = 'meta'
const dayDocId = (key: string) => `day_${key}`
const monthDocId = (key: string) => `month_${key}`

interface RollupMeta {
  version?: number
  ready?: boolean
  timeZone?: string
  /** Everything changed before this has been seen. */
  watermark?: Timestamp
  /** First-time build in progress: the next month to summarise. */
  rebuildNextMonth?: string | null
  rebuildStartedAt?: Timestamp | null
  /** Recent days with changes, summarised once they settle. */
  pendingDays?: string[]
  /** Days that lost a receipt (deletes can't be found by time). */
  dirtyDays?: string[]
}

export interface RollupRefreshResult {
  ready: boolean
  /** Days summarised in this run. */
  recomputedDays: number
}

function rollupStoreRef(db: Firestore, ownerUserId: string, storeId: string): DocumentReference {
  return db.collection('users').doc(ownerUserId).collection('stores').doc(storeId)
}

export function salesRollupsCollection(store: DocumentReference) {
  return store.collection('salesRollups')
}

/** For delete paths: the days these receipts were on need summarising again. */
export function markSalesDaysDirty(
  tx: Transaction,
  store: DocumentReference,
  receiptDates: unknown[]
): void {
  const keys = receiptDates
    .map((d) => salesDayKey(d, SALES_TIME_ZONE))
    .filter((k): k is string => !!k)
  if (keys.length === 0) return
  tx.set(
    salesRollupsCollection(store).doc(META_ID),
    { dirtyDays: FieldValue.arrayUnion(...keys) },
    { merge: true }
  )
}

/** A stored receipt as the shared maths expects it (dates as Dates). */
function receiptFromSnap(snap: DocumentSnapshot): Receipt | null {
  const data = snap.data()
  if (!data) return null
  const date = toDateValue(data.date)
  if (!date) return null
  return { ...(data as Receipt), id: snap.id, date }
}

/** Receipts on the store's books. The app lists the owner's receipts only, so this does too. */
function ownReceipts(snaps: DocumentSnapshot[], ownerUserId: string): Receipt[] {
  return snaps
    .filter((s) => (s.data()?.createdBy ?? ownerUserId) === ownerUserId)
    .map(receiptFromSnap)
    .filter((r): r is Receipt => r !== null)
}

function rollupData(rollup: SalesRollup) {
  return { ...rollup, updatedAt: FieldValue.serverTimestamp() }
}

async function receiptsBetween(
  store: DocumentReference,
  ownerUserId: string,
  from: Date,
  to: Date
): Promise<Receipt[]> {
  const snap = await store
    .collection('receipts')
    .where('date', '>=', Timestamp.fromDate(from))
    .where('date', '<', Timestamp.fromDate(to))
    .get()
  return ownReceipts(snap.docs, ownerUserId)
}

async function storedDaysOfMonth(store: DocumentReference, monthKey: string) {
  const snap = await salesRollupsCollection(store)
    .orderBy(FieldPath.documentId())
    .startAt(dayDocId(firstDayOfMonth(monthKey)))
    .endAt(dayDocId(`${monthKey}-31`))
    .get()
  return snap.docs
}

/** Rewrites a month's day summaries and its month summary from the receipts in it. */
async function rebuildMonth(store: DocumentReference, ownerUserId: string, monthKey: string) {
  const from = salesDayStart(firstDayOfMonth(monthKey))
  const to = salesDayStart(firstDayOfMonth(addMonthsToKey(monthKey, 1)))
  const receipts = await receiptsBetween(store, ownerUserId, from, to)
  const days = rollupReceiptsByDay(receipts, SALES_TIME_ZONE)
  const col = salesRollupsCollection(store)
  const existing = await storedDaysOfMonth(store, monthKey)

  const batch = store.firestore.batch()
  for (const doc of existing) {
    if (!days.has(doc.id.slice(4))) batch.delete(doc.ref)
  }
  for (const day of days.values()) batch.set(col.doc(dayDocId(day.key)), rollupData(day))
  const month = mergeRollups('month', monthKey, days.values())
  if (month.receiptCount > 0) batch.set(col.doc(monthDocId(monthKey)), rollupData(month))
  else batch.delete(col.doc(monthDocId(monthKey)))
  await batch.commit()
}

/** Re-summarises single days, then the months they're in. */
async function recomputeDays(store: DocumentReference, ownerUserId: string, dayKeys: string[]) {
  const col = salesRollupsCollection(store)
  const months = new Set<string>()
  for (const key of dayKeys) {
    const receipts = await receiptsBetween(
      store,
      ownerUserId,
      salesDayStart(key),
      salesDayStart(addDaysToKey(key, 1))
    )
    const day = rollupReceiptsByDay(receipts, SALES_TIME_ZONE).get(key)
    if (day) await col.doc(dayDocId(key)).set(rollupData(day))
    else await col.doc(dayDocId(key)).delete()
    months.add(monthOfDay(key))
  }
  for (const monthKey of months) {
    const days = (await storedDaysOfMonth(store, monthKey))
      .map((d) => d.data() as SalesRollup)
      .filter(Boolean)
    const month = mergeRollups('month', monthKey, days)
    if (month.receiptCount > 0) await col.doc(monthDocId(monthKey)).set(rollupData(month))
    else await col.doc(monthDocId(monthKey)).delete()
  }
}

/** First-time (or new-version) build, a month at a time, picking up where the last call stopped. */
async function continueRebuild(
  store: DocumentReference,
  ownerUserId: string,
  meta: RollupMeta,
  startedAtMs: number
): Promise<RollupRefreshResult> {
  const metaRef = salesRollupsCollection(store).doc(META_ID)
  const fresh = meta.version !== SALES_ROLLUP_VERSION || !meta.rebuildNextMonth
  let startedAt = meta.rebuildStartedAt ?? Timestamp.now()
  let next = meta.rebuildNextMonth ?? null

  if (fresh) {
    startedAt = Timestamp.now()
    const first = await store.collection('receipts').orderBy('date').limit(1).get()
    const firstDate = first.docs[0] ? toDateValue(first.docs[0].data().date) : null
    next = firstDate ? monthOfDay(salesDayKey(firstDate)!) : null
  }

  const thisMonth = monthOfDay(salesDayKey(new Date())!)
  let recomputed = 0
  while (next && next <= thisMonth && Date.now() - startedAtMs < REBUILD_BUDGET_MS) {
    await rebuildMonth(store, ownerUserId, next)
    recomputed += 1
    next = addMonthsToKey(next, 1)
  }

  const done = !next || next > thisMonth
  await metaRef.set(
    {
      version: SALES_ROLLUP_VERSION,
      timeZone: SALES_TIME_ZONE,
      ready: done,
      rebuildNextMonth: done ? null : next,
      rebuildStartedAt: done ? null : startedAt,
      // Anything written since the build began is picked up by the next refresh.
      watermark: startedAt,
      ...(done ? { pendingDays: [] } : {}),
    },
    { merge: true }
  )
  return { ready: done, recomputedDays: recomputed }
}

/** Brings a store's summaries up to date. Safe to call often, and from several places at once. */
export async function refreshSalesRollups(
  db: Firestore,
  ownerUserId: string,
  storeId: string
): Promise<RollupRefreshResult> {
  const startedAtMs = Date.now()
  const store = rollupStoreRef(db, ownerUserId, storeId)
  const metaRef = salesRollupsCollection(store).doc(META_ID)
  const meta = ((await metaRef.get()).data() ?? {}) as RollupMeta

  if (meta.version !== SALES_ROLLUP_VERSION || !meta.ready || !meta.watermark) {
    return continueRebuild(store, ownerUserId, meta, startedAtMs)
  }

  const runAt = Timestamp.now()
  const since = Timestamp.fromMillis(meta.watermark.toMillis() - CHANGE_OVERLAP_MS)
  const receipts = store.collection('receipts')
  const [created, updated] = await Promise.all([
    receipts.where('createdAt', '>', since).select('date', 'createdBy').get(),
    receipts.where('updatedAt', '>', since).select('date', 'createdBy').get(),
  ])

  const changed = new Set<string>()
  for (const doc of [...created.docs, ...updated.docs]) {
    const key = salesDayKey(doc.data().date, SALES_TIME_ZONE)
    if (key) changed.add(key)
  }
  const dirty = meta.dirtyDays ?? []
  for (const key of dirty) changed.add(key)

  const pending = new Set([...(meta.pendingDays ?? []), ...changed])
  const settledBefore = addDaysToKey(
    salesDayKey(new Date(), SALES_TIME_ZONE)!,
    -ROLLUP_SETTLED_AFTER_DAYS
  )
  const due = [...pending].filter((key) => key < settledBefore).sort()
  const stillPending = [...pending].filter((key) => key >= settledBefore)

  if (due.length > 0) await recomputeDays(store, ownerUserId, due)

  // Union then remove, rather than overwrite, so days added by a concurrent delete or refresh
  // aren't lost. Dirty days are now either summarised (due) or waiting in pendingDays.
  await metaRef.set(
    {
      watermark: runAt,
      ...(stillPending.length > 0 ? { pendingDays: FieldValue.arrayUnion(...stillPending) } : {}),
    },
    { merge: true }
  )
  const cleanup: Record<string, FieldValue> = {}
  if (due.length > 0) cleanup.pendingDays = FieldValue.arrayRemove(...due)
  if (dirty.length > 0) cleanup.dirtyDays = FieldValue.arrayRemove(...dirty)
  if (Object.keys(cleanup).length > 0) await metaRef.update(cleanup)

  return { ready: true, recomputedDays: due.length }
}
