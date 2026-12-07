import {
  getDocs,
  limit,
  orderBy,
  query,
  startAfter,
  type CollectionReference,
  type DocumentData,
  type QueryConstraint,
  type QueryDocumentSnapshot,
} from 'firebase/firestore'

export type OrderedDoc = QueryDocumentSnapshot<DocumentData>

export async function fetchOrderedPage<T>(
  col: CollectionReference,
  opts: {
    orderField: string
    pageSize: number
    after?: OrderedDoc | null
    filters?: QueryConstraint[]
    map: (id: string, data: DocumentData) => T
  }
): Promise<{ rows: T[]; cursor: OrderedDoc | null; full: boolean }> {
  const snap = await getDocs(
    query(
      col,
      ...(opts.filters ?? []),
      orderBy(opts.orderField, 'desc'),
      ...(opts.after ? [startAfter(opts.after)] : []),
      limit(opts.pageSize)
    )
  )
  return {
    rows: snap.docs.map((doc) => opts.map(doc.id, doc.data())),
    cursor: snap.docs.at(-1) ?? null,
    full: snap.size === opts.pageSize,
  }
}

/**
 * Newest first, one chunk at a time, until the collection (or filter) is exhausted.
 * A repeated cursor stops the walk so a bad page cannot loop.
 */
export async function fetchAllOrdered<T>(
  col: CollectionReference,
  opts: {
    orderField: string
    filters?: QueryConstraint[]
    map: (id: string, data: DocumentData) => T
    chunk?: number
  }
): Promise<T[]> {
  const chunk = opts.chunk ?? 300
  const rows: T[] = []
  let after: OrderedDoc | null = null
  const seen = new Set<string>()
  for (;;) {
    const page = await fetchOrderedPage(col, { ...opts, pageSize: chunk, after })
    rows.push(...page.rows)
    if (!page.full || !page.cursor || seen.has(page.cursor.id)) return rows
    seen.add(page.cursor.id)
    after = page.cursor
  }
}
