import { createError } from 'h3'
import {
  FieldPath,
  Timestamp,
  type DocumentData,
  type DocumentReference,
  type Firestore,
  type Query,
  type QueryDocumentSnapshot,
} from 'firebase-admin/firestore'
import { resolveEffectiveSubscriptionPlan } from '~/types/subscription'
import {
  findDataExportDataset,
  type DataExportDataset,
  type DataExportPage,
} from '~/utils/data-export-catalog'
import { canStaffAccessCategory, type CategoryAccessFields } from '~/utils/category-access'
import { resolveStaffPermissions, type LegacyStaffAccessFields } from '~/utils/staff-permissions'
import { requireStoreAdminGrant, storeRef } from '~/server/utils/staff-admin'
import { readPaymentPermissions } from '~/server/utils/payments/access'
import { LINKS_COLLECTION } from '~/server/utils/payments/links'
import {
  TRADE_CONNECTIONS,
  readProfiles,
  tradeKey,
  type TradeScope,
} from '~/server/utils/trade/partners'
import { TRADE_REQUESTS } from '~/server/utils/trade/requests'
import { TRADE_SALES } from '~/server/utils/trade/sales'
import { TRADE_LOANS } from '~/server/utils/trade/loans'

type Row = Record<string, unknown>

export const EXPORT_PAGE_SIZE = 300
/** Vercel refuses responses over 4.5 MB. */
const EXPORT_PAGE_BYTES = 3_000_000
const ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/
/** Document ids can hold more than letters (customer keys), so only path characters are refused. */
const CURSOR_PATTERN = /^[^/]{1,400}$/

/** Sign-in and payment credentials never leave the server, whatever record they sit on. */
const SECRET_FIELD =
  /token|secret|password|passcode|hash$|subaccount|authorizationCode|recipientCode|accountNumber$/i
/** Separate and case-sensitive: `swapIn` is not a PIN. */
const PIN_FIELD = /^pin$|Pin$/

export function isSecretField(name: string): boolean {
  return SECRET_FIELD.test(name) || PIN_FIELD.test(name)
}

/** Firestore values → JSON. `keepAll` is for products, whose field names the shop chose itself. */
export function toExportValue(value: unknown, keepAll = false): unknown {
  if (value === null || value === undefined) return null
  if (value instanceof Timestamp) return value.toDate().toISOString()
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString()
  if (Array.isArray(value)) return value.map((entry) => toExportValue(entry, keepAll))
  if (typeof value === 'object') {
    if (typeof (value as { path?: unknown }).path === 'string' && 'firestore' in value) {
      return (value as unknown as { path: string }).path
    }
    const out: Row = {}
    for (const [key, entry] of Object.entries(value)) {
      if (keepAll || !isSecretField(key)) out[key] = toExportValue(entry, keepAll)
    }
    return out
  }
  return value
}

function toRecord(doc: QueryDocumentSnapshot<DocumentData>, keepAll = false): Row {
  return { ...(toExportValue(doc.data(), keepAll) as Row), id: doc.id }
}

/** Reads by document id, so records missing a date are included too. */
async function readPage(
  query: Query,
  cursor: string | null,
  map: (doc: QueryDocumentSnapshot<DocumentData>) => Row | Row[] | Promise<Row | Row[]>
): Promise<DataExportPage> {
  let page = query.orderBy(FieldPath.documentId()).limit(EXPORT_PAGE_SIZE)
  if (cursor) page = page.startAfter(cursor)
  const { docs } = await page.get()
  const mapped = await Promise.all(docs.map(map))

  const records: Row[] = []
  let bytes = 0
  for (const [index, entry] of mapped.entries()) {
    const rows = Array.isArray(entry) ? entry : [entry]
    const size = Buffer.byteLength(JSON.stringify(rows))
    if (index > 0 && bytes + size > EXPORT_PAGE_BYTES) {
      return { records, next: docs[index - 1]!.id }
    }
    bytes += size
    records.push(...rows)
  }
  return { records, next: docs.length === EXPORT_PAGE_SIZE ? docs[docs.length - 1]!.id : null }
}

/** Staff sit under their department. */
async function readStaff(store: DocumentReference): Promise<Row[]> {
  const departments = await store.collection('departments').get()
  const rosters = await Promise.all(departments.docs.map((d) => d.ref.collection('staff').get()))
  return rosters.flatMap((roster, index) =>
    roster.docs.map((doc) => ({ ...toRecord(doc), departmentId: departments.docs[index]!.id }))
  )
}

/** Both kinds of payment link. The older kind uses its secret web address as the document id. */
async function readPaymentLinks(db: Firestore, scope: TradeScope): Promise<Row[]> {
  const [current, older] = await Promise.all([
    db
      .collection(LINKS_COLLECTION)
      .where('ownerId', '==', scope.ownerId)
      .where('storeId', '==', scope.storeId)
      .get(),
    db
      .collection('paymentLinks')
      .where('ownerUserId', '==', scope.ownerId)
      .where('storeId', '==', scope.storeId)
      .get(),
  ])
  return [
    ...current.docs.map((doc) => toRecord(doc)),
    ...older.docs.map((doc) => {
      const { id: _id, amount, invoiceNumber, ...rest } = toRecord(doc)
      return { ...rest, receiptNumber: invoiceNumber, amountKobo: amount }
    }),
  ]
}

const pick = (source: Row, fields: string[]): Row =>
  Object.fromEntries(fields.map((field) => [field, toExportValue(source[field])]))

/**
 * Partner records are shared with another business, so only named fields are copied: never the
 * other side's account ids, branch ids or staff.
 */
async function readTrade(db: Firestore, scope: TradeScope, key: string): Promise<Row[]> {
  const me = tradeKey(scope)
  const both = async (collection: string, a: string, b: string) => {
    const [mine, theirs] = await Promise.all([
      db.collection(collection).where(a, '==', me).get(),
      db.collection(collection).where(b, '==', me).get(),
    ])
    return [...mine.docs, ...theirs.docs].map((d) => d.data() as Row)
  }
  const names = async (keys: unknown[]) => {
    const profiles = await readProfiles(db, [...new Set(keys.map(String))])
    return (partner: unknown) => profiles.get(String(partner))?.displayName || 'Business'
  }

  if (key === 'tradePartners') {
    const snap = await db.collection(TRADE_CONNECTIONS).where('parties', 'array-contains', me).get()
    // A block or a decline by the other side is not shown in the app, so it is not exported.
    const rows = snap.docs
      .map((d) => d.data() as Row)
      .filter((d) => d.status === 'active' || d.status === 'pending' || d.blockedBy === me)
    const other = (d: Row) => (d.parties as string[]).find((party) => party !== me)
    const name = await names(rows.map(other))
    return rows.map((d) => ({
      partner: name(other(d)),
      ...pick(d, ['status', 'createdAt', 'acceptedAt']),
    }))
  }

  if (key === 'tradeRequests') {
    const col = db.collection(TRADE_REQUESTS)
    const [sent, received] = await Promise.all([
      col.where('fromKey', '==', me).get(),
      col.where('recipients', 'array-contains', me).get(),
    ])
    const fields = ['item', 'quantity', 'note', 'status', 'createdAt', 'expiresAt']
    const replyFields = ['status', 'priceKobo', 'quantity', 'note', 'at']
    const repliesOf = (d: Row) => (d.replies ?? {}) as Record<string, Row>
    const sentRows = sent.docs.map((d) => d.data() as Row)
    const receivedRows = received.docs.map((d) => d.data() as Row)
    const name = await names([
      ...sentRows.flatMap((d) => Object.keys(repliesOf(d))),
      ...receivedRows.map((d) => d.fromKey),
    ])
    return [
      ...sentRows.map((d) => ({
        direction: 'sent',
        ...pick(d, fields),
        replies: Object.entries(repliesOf(d)).map(([partner, reply]) => ({
          partner: name(partner),
          ...pick(reply, replyFields),
        })),
      })),
      ...receivedRows.map((d) => ({
        direction: 'received',
        partner: name(d.fromKey),
        ...pick(d, fields),
        // Other businesses' answers are private to the one who asked.
        replies: repliesOf(d)[me]
          ? [{ partner: 'You', ...pick(repliesOf(d)[me]!, replyFields) }]
          : [],
      })),
    ]
  }

  if (key === 'tradeSales') {
    const rows = (await both(TRADE_SALES, 'sellerKey', 'buyerKey')).filter(
      (d) => d.status === 'ready' && d.linkId
    )
    if (!rows.length) return []
    const other = (d: Row) => (d.sellerKey === me ? d.buyerKey : d.sellerKey)
    const [name, links] = await Promise.all([
      names(rows.map(other)),
      db.getAll(...rows.map((d) => db.collection(LINKS_COLLECTION).doc(String(d.linkId)))),
    ])
    return rows.map((d, index) => ({
      direction: d.sellerKey === me ? 'sold' : 'bought',
      partner: name(other(d)),
      ...pick(d, ['receiptNumber', 'amountKobo', 'createdAt', 'lines']),
      status: links[index]?.data()?.status ?? 'cancelled',
      paidAt: toExportValue(links[index]?.data()?.paidAt),
    }))
  }

  const rows = await both(TRADE_LOANS, 'lenderKey', 'borrowerKey')
  const other = (d: Row) => (d.lenderKey === me ? d.borrowerKey : d.lenderKey)
  const name = await names(rows.map(other))
  return rows.map((d) => ({
    direction: d.lenderKey === me ? 'lent' : 'borrowed',
    partner: name(other(d)),
    ...pick(d, ['status', 'createdAt', 'dueAt']),
    lines: ((d.lines ?? []) as Row[]).map((line) =>
      pick(line, ['name', 'serial', 'quantity', 'priceKobo', 'state', 'settledAt'])
    ),
  }))
}

const forbidden = (message: string): never => {
  throw createError({ statusCode: 403, message })
}

interface ExportingAdmin {
  authUid: string
  departmentId: string
}

/** Categories the owner closed to this admin's department, so neither they nor their stock go out. */
async function closedCategories(
  store: DocumentReference,
  admin: ExportingAdmin
): Promise<Set<string>> {
  const folders = await store.collection('inventoryFolders').get()
  return new Set(
    folders.docs
      .filter((d) => !canStaffAccessCategory(d.data() as CategoryAccessFields, admin))
      .map((d) => d.id)
  )
}

/**
 * The owner may export everything they own, including records their current plan no longer shows.
 * A branch admin needs the "Export store data" extra and gets their own branch only, limited to
 * what they can already see in the app. Returns the admin, or null for the owner.
 */
async function assertMayExport(
  db: Firestore,
  uid: string,
  ownerId: string,
  storeId: string,
  dataset: DataExportDataset
): Promise<ExportingAdmin | null> {
  const owner = (await db.collection('users').doc(ownerId).get()).data()
  if (uid === ownerId) {
    if (owner?.role !== 'superAdmin') forbidden('Only the account owner can export this')
    return null
  }
  if (dataset.scope !== 'store') forbidden('Only the account owner can export this')
  await requireStoreAdminGrant(db, uid, ownerId, storeId, 'dataExport')
  const member = (
    await storeRef(db, ownerId, storeId).collection('members').doc(uid).get()
  ).data() as LegacyStaffAccessFields & {
    permissions?: { payments?: unknown }
    departmentId?: string
  }
  const payments = readPaymentPermissions(member.permissions?.payments)
  const allowed = dataset.staff?.({
    permissions: resolveStaffPermissions(member),
    paymentsView: payments.view || payments.confirm,
  })
  if (!allowed) forbidden('You do not have access to this')
  if (dataset.staffNeedsMedium && resolveEffectiveSubscriptionPlan(owner) === 'storvv_micro') {
    forbidden('This is not on the current plan')
  }
  return { authUid: uid, departmentId: member.departmentId ?? '' }
}

export async function readDataExportPage(
  db: Firestore,
  uid: string,
  input: { ownerUserId: unknown; storeId: unknown; dataset: unknown; cursor?: unknown }
): Promise<DataExportPage> {
  const dataset = findDataExportDataset(input.dataset)
  if (!dataset) throw createError({ statusCode: 400, message: 'Unknown export' })
  const ownerId = String(input.ownerUserId ?? '')
  const storeId = dataset.scope === 'store' ? String(input.storeId ?? '') : ''
  if (!ID_PATTERN.test(ownerId) || (dataset.scope === 'store' && !ID_PATTERN.test(storeId))) {
    throw createError({ statusCode: 400, message: 'Business and branch are required' })
  }
  const cursor = input.cursor ? String(input.cursor) : null
  if (cursor && !CURSOR_PATTERN.test(cursor)) {
    throw createError({ statusCode: 400, message: 'Invalid page' })
  }
  const admin = await assertMayExport(db, uid, ownerId, storeId, dataset)

  const { key } = dataset
  if (dataset.scope === 'owner') {
    return readPage(db.collection('users').doc(ownerId).collection(key), cursor, (d) => toRecord(d))
  }

  const store = storeRef(db, ownerId, storeId)
  if (!(await store.get()).exists) {
    throw createError({ statusCode: 404, message: 'Branch not found' })
  }
  const scope = { ownerId, storeId }
  switch (key) {
    case 'staff':
      return { records: await readStaff(store), next: null }
    case 'paymentLinks':
      return { records: await readPaymentLinks(db, scope), next: null }
    case 'tradePartners':
    case 'tradeRequests':
    case 'tradeSales':
    case 'tradeLoans':
      return { records: await readTrade(db, scope, key), next: null }
    case 'saleEdits':
      return readPage(
        store.collection('receipts').where('edited', '==', true),
        cursor,
        async (receipt) => {
          const edits = await receipt.ref.collection('edits').get()
          const receiptNumber = receipt.data().receiptNumber ?? receipt.id
          return edits.docs.map((edit) => ({ ...toRecord(edit), receiptNumber }))
        }
      )
    case 'inventoryFolders':
    case 'inventoryItems': {
      const closed = admin ? await closedCategories(store, admin) : new Set<string>()
      const isItem = key === 'inventoryItems'
      return readPage(store.collection(key), cursor, (doc) => {
        const category = isItem ? String(doc.data().folderId ?? '') : doc.id
        return closed.has(category) ? [] : toRecord(doc, isItem)
      })
    }
    default:
      return readPage(store.collection(key), cursor, (d) => toRecord(d))
  }
}
