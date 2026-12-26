import type { WorkBook } from 'xlsx'
import { isWarrantyTerm, warrantyTermLabel } from '~/utils/warranty'
import type { DataExportDataset } from '~/utils/data-export-catalog'

type Row = Record<string, unknown>
type Cell = string | number

export interface ExportSheet {
  name: string
  header: string[]
  rows: Cell[][]
}

/** Longest text one Excel cell can hold; writing more makes the file fail. */
const MAX_CELL = 32_767
/** Rows one Excel sheet can hold, less the header. */
const MAX_ROWS = 1_048_575

const LABELS: Record<string, string> = {
  folderId: 'Category',
  parentId: 'Parent category',
  departmentId: 'Department',
  storeId: 'Branch',
  sourceStoreId: 'From branch',
  destinationStoreId: 'To branch',
  destinationFolderId: 'To category',
  actualCreator: 'Sold by',
  createdBy: 'Added by',
  createdByName: 'Added by',
  createdAt: 'Added on',
  customerKey: 'Customer',
  serialNo: 'Serial / IMEI',
  byName: 'By',
  'item.name': 'Item',
  'item.folderName': 'Category',
  'item.quantity': 'Quantity',
  'item.unitCost': 'Unit cost',
  'origin.kind': 'Came from',
  'origin.addedAt': 'Entered stock on',
  dateIn: 'Date in',
  dateOut: 'Date sold',
  partyName: 'Borrower',
  partyPhone: 'Borrower phone',
  userDisplayName: 'Who',
  entityName: 'What',
  text: 'Rule',
}

/** Ids worth keeping because they can be shown as a name. Left blank when the name is gone. */
const NAMED_IDS = new Set([
  'folderId',
  'parentId',
  'departmentId',
  'storeId',
  'sourceStoreId',
  'destinationStoreId',
  'destinationFolderId',
  'transferredFrom',
  'actualCreator',
  'assignedTo',
  'customerKey',
])

/** Ids, links and file paths: meaningless outside Storvv. */
const SYSTEM_NAME = /(^id|[a-z]Ids?|(^u|U)ids?|Key|(^u|U)rl|URL|Path|Slug|[iI]mages?|[pP]hotos?)$/

/** Settings and running totals Storvv keeps for itself. */
const SYSTEM_FIELDS = new Set([
  'adminGrants',
  'allowedDepartments',
  'allowedStaff',
  'autoConfirmedReason',
  'canManageInventory',
  'canManageReceipts',
  'checkoutAttempts',
  'commissionExcluded',
  'currency',
  'hasSerialNumbers',
  'inventoryAction',
  'inventoryApplied',
  'linkSale',
  'lowStockCount',
  'metadata',
  'mustChangePassword',
  'offline',
  'paymentSummary',
  'paymentsV2',
  'permissions',
  'serialKeys',
  'spendByMonth',
  'template',
  'trackProfit',
  'transferredFromFolder',
  'updatedAt',
  'updatedBy',
  'updatedByName',
  'usesSubcategories',
])

/** Product details use the shop's own column names, so nothing there is treated as ours. */
const PRODUCT_DETAILS = /(^|\.)(productDetails|details)\./

export function isSystemField(path: string): boolean {
  const name = path.replace(/^\^/, '')
  if (NAMED_IDS.has(name) || PRODUCT_DETAILS.test(name)) return false
  return SYSTEM_NAME.test(name) || name.split('.').some((part) => SYSTEM_FIELDS.has(part))
}

const isLink = (value: unknown) =>
  typeof value === 'string' && /^(https?:|gs:|data:|blob:)/i.test(value)

/** Who did something is stored as an account id: show the name, or nothing. */
const PERSON = /By$/
const RAW_ID = /^([A-Za-z0-9_-]{20,}|system:.*)$/

const isRow = (value: unknown): value is Row =>
  !!value && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date)

/** `customerPhone` → "Customer phone"; `item.unitCost` → "Item unit cost"; kobo reads as naira. */
export function exportLabel(path: string): string {
  // `^` marks a field copied from the parent record onto each of its lines.
  if (path.startsWith('^')) return exportLabel(path.slice(1))
  // Product details keep the name the shop gave them.
  const detail = path.match(/(?:^|\.)(?:productDetails|details)\.(.+)$/)
  if (detail) return exportLabel(detail[1]!)
  const known = LABELS[path]
  if (known) return known
  const words = path
    .replace(/Kobo$/, '')
    .replace(/[._-]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .trim()
    .split(/\s+/)
    .map((word) => (/^[A-Z]{2,}$/.test(word) ? word : word.toLowerCase()))
    .join(' ')
  return words.charAt(0).toUpperCase() + words.slice(1)
}

/** Fields that hold one of Storvv's own codes: `pending_approval` → "Pending approval". */
const CODE_FIELD =
  /(^|[.^])(status|\w+Status|category|type|\w+Type|kind|reason|outcome|action|source|state)$/
const CODE = /^[a-z]+(_[a-z]+)*$/

const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/
const two = (n: number) => String(n).padStart(2, '0')

/** Year first, in the shop's own time, so columns sort and no one mixes up day and month. */
function dateText(date: Date): string {
  const day = `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
  return `${day} ${two(date.getHours())}:${two(date.getMinutes())}`
}

/** `names` turns record ids (people, branches, categories) into the names the owner knows. */
export function exportCell(value: unknown, path: string, names: Map<string, string>): Cell {
  if (value === null || value === undefined || value === '') return ''
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return ''
    return path.endsWith('Kobo') ? value / 100 : value
  }
  if (typeof value === 'boolean') return value ? 'Yes' : 'No'
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? '' : dateText(value)
  if (typeof value === 'string') {
    if (ISO_DATE.test(value)) {
      const date = new Date(value)
      if (!Number.isNaN(date.getTime())) return dateText(date)
    }
    const name = path.replace(/^\^/, '')
    if (NAMED_IDS.has(name)) return names.get(value) ?? (RAW_ID.test(value) ? '' : value)
    if (PERSON.test(name) && !names.has(value) && RAW_ID.test(value)) return ''
    if (/(^|\.)warranty$/.test(name) && isWarrantyTerm(value)) return warrantyTermLabel(value)
    if (CODE_FIELD.test(path) && CODE.test(value)) {
      const words = value.replace(/_/g, ' ')
      return words.charAt(0).toUpperCase() + words.slice(1)
    }
    return (names.get(value) ?? value).slice(0, MAX_CELL)
  }
  if (Array.isArray(value)) {
    return value
      .map((entry) => String(exportCell(entry, path, names)))
      .filter(Boolean)
      .join(isRow(value[0]) ? '; ' : ', ')
      .slice(0, MAX_CELL)
  }
  const row = value as Row
  const title = row.label ?? row.field
  if (typeof title === 'string' && 'value' in row) {
    return `${title}: ${exportCell(row.value, 'value', names)}`.slice(0, MAX_CELL)
  }
  if (typeof title === 'string' && 'from' in row && 'to' in row) {
    const [from, to] = [row.from, row.to].map((side) => exportCell(side, 'value', names) || 'empty')
    return `${title}: ${from} to ${to}`.slice(0, MAX_CELL)
  }
  return Object.entries(row)
    .filter(([key, entry]) => !isSystemField(key) && !isLink(entry))
    .map(([key, entry]) => [exportLabel(key), exportCell(entry, key, names)] as const)
    .filter(([, text]) => text !== '')
    .map(([label, text]) => `${label}: ${text}`)
    .join(', ')
    .slice(0, MAX_CELL)
}

/**
 * Nested records become one column each: `{ item: { name } }` → `item.name`. System fields and
 * links are dropped, except in columns the shop named itself (`own`).
 */
function flatten(
  record: Row,
  skip: Set<string>,
  own: Map<string, string>,
  prefix = '',
  out: Row = {}
): Row {
  for (const [key, value] of Object.entries(record)) {
    const path = prefix + key
    if (skip.has(path)) continue
    if (isRow(value)) {
      if (!isSystemField(path)) flatten(value, skip, own, `${path}.`, out)
    } else if (own.has(path)) out[path] = value
    else if (isSystemField(path) || isLink(value)) continue
    else out[path] = Array.isArray(value) ? value.filter((entry) => !isLink(entry)) : value
  }
  return out
}

function buildTable(
  name: string,
  records: Row[],
  first: string[],
  skip: Set<string>,
  names: Map<string, string>,
  own: Map<string, string> = new Map()
): ExportSheet {
  const flat = records.map((record) => flatten(record, skip, own))
  // The shop's own columns are written as typed; ours are turned into plain words.
  const cells = flat.map((row) => {
    const out: Record<string, Cell> = {}
    for (const [path, value] of Object.entries(row)) {
      out[path] = exportCell(value, own.has(path) ? 'value' : path, names)
    }
    return out
  })
  // A column with nothing in it, or only "No", tells the reader nothing.
  const found = new Set<string>()
  flat.forEach((row, index) => {
    for (const [path, value] of Object.entries(row)) {
      if (cells[index]![path] !== '' && (value !== false || own.has(path))) found.add(path)
    }
  })
  // "Approved by" is an account id, "Approved by name" is the person: one column is enough.
  for (const path of [...found]) if (found.has(`${path}Name`)) found.delete(path)

  const paths = [
    ...first.filter((path) => found.has(path)),
    ...[...found].filter((path) => !first.includes(path)).sort(),
  ]
  // Two fields can read the same ("serial_no" and "serialNo"): keep both apart.
  const used = new Map<string, number>()
  const header = paths.map((path) => {
    const label = own.get(path) || exportLabel(path)
    const count = (used.get(label.toLowerCase()) ?? 0) + 1
    used.set(label.toLowerCase(), count)
    return count === 1 ? label : `${label} (${count})`
  })
  return { name, header, rows: cells.map((row) => paths.map((path) => row[path] ?? '')) }
}

const DATE_FIELDS = ['createdAt', 'date', 'heldAt', 'editedAt', 'at', 'spentOn', 'businessDate']

function newestFirst(records: Row[]): Row[] {
  const field = DATE_FIELDS.find((name) => records.some((record) => record[name]))
  if (!field) return records
  const when = (record: Row) => {
    const value = record[field]
    return value instanceof Date ? value.toISOString() : String(value ?? '')
  }
  return [...records].sort((a, b) => when(b).localeCompare(when(a)))
}

/**
 * One kind of record → its sheet, plus a sheet for each list inside it. Empty ones are left out.
 * `own` maps the shop's own product columns to the names it gave them.
 */
export function buildDatasetSheets(
  dataset: DataExportDataset,
  records: Row[],
  names: Map<string, string>,
  own?: Map<string, string>
): ExportSheet[] {
  if (!records.length) return []
  const sorted = newestFirst(records)
  const lines = dataset.lines ?? []
  const skip = new Set([
    ...(dataset.hide ?? []),
    ...lines.map((line) => line.field),
    // Every sheet already sits in its branch's folder.
    ...(dataset.scope === 'store' ? ['storeId', 'ownerId', 'ownerUid', 'ownerUserId'] : []),
  ])
  const sheets = [buildTable(dataset.sheet, sorted, dataset.first, skip, names, own)]
  for (const line of lines) {
    const rows = sorted.flatMap((record) => {
      const entries = record[line.field]
      if (!Array.isArray(entries)) return []
      const flat = flatten(record, new Set(), new Map())
      // Marked so a parent's `status` never overwrites the line's own.
      const parent = Object.fromEntries(line.parent.map((path) => [`^${path}`, flat[path]]))
      return entries.filter(isRow).map((entry) => ({ ...parent, ...entry }))
    })
    if (!rows.length) continue
    const table = buildTable(
      line.sheet,
      rows,
      line.parent.map((path) => `^${path}`),
      new Set(),
      names
    )
    sheets.push(table)
  }
  return sheets
}

const BUSINESS_DETAILS: Array<[label: string, path: string]> = [
  ['Business name', 'storeName'],
  ['Address', 'storeAddress'],
  ['Phone', 'storePhone'],
  ['Email', 'storeEmail'],
  ['Description', 'storeDescription'],
  ['Sales terms', 'settings.receipt.salesTerms'],
  ['Refund policy', 'settings.receipt.refundPolicy'],
  ['Warranty policy', 'settings.receipt.warrantyPolicy'],
]

export function buildDetailsSheet(details: Row): ExportSheet {
  const flat = flatten(details, new Set(), new Map())
  const rows = BUSINESS_DETAILS.map(([label, path]): Cell[] => [
    label,
    exportCell(flat[path], path, new Map()),
  ]).filter(([, value]) => value !== '')
  return { name: 'Business details', header: ['Detail', 'Value'], rows }
}

export async function buildExportWorkbook(sheets: ExportSheet[]): Promise<WorkBook> {
  const XLSX = await import('xlsx')
  const book = XLSX.utils.book_new()
  for (const sheet of sheets) {
    // Past Excel's row limit the rest goes on a second sheet instead of being lost.
    for (let part = 0; part * MAX_ROWS < Math.max(sheet.rows.length, 1); part++) {
      const rows = sheet.rows.slice(part * MAX_ROWS, (part + 1) * MAX_ROWS)
      const ws = XLSX.utils.aoa_to_sheet([sheet.header, ...rows])
      ws['!cols'] = sheet.header.map((label) => ({ wch: Math.max(label.length + 2, 14) }))
      const suffix = part ? ` ${part + 1}` : ''
      XLSX.utils.book_append_sheet(book, ws, sheet.name.slice(0, 31 - suffix.length) + suffix)
    }
  }
  return book
}
