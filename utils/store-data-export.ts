import { isSystemField } from '~/utils/data-export-workbook'
import { getChildFolders, getRootFolders, normalizeParentId } from '~/utils/inventory-folder-tree'
import type { InventoryFolder, InventoryItem, TemplateField } from '~/stores/inventory'
import type { Receipt } from '~/stores/receipts'

export interface StoreExportMeta {
  storeName?: string
  branchName?: string
}

const ITEM_META_KEYS = new Set([
  'id',
  'folderId',
  'storeId',
  'createdAt',
  'updatedAt',
  'createdBy',
  'dateIn',
  'dateOut',
  'pendingSaleReceiptId',
  'pendingSaleAt',
  'sellerLoanOutId',
  'sellerLoanPartyName',
  'sellerLoanPartyPhone',
  'sellerLoanOutAt',
  'tradeLoanSourceItemId',
  'swapIn',
  'swapInReceiptId',
  'buyback',
  'buybackId',
  'buybackPrice',
  'unitCost',
  'discountPercentage',
  'discountAmount',
  'originalPrice',
  'discountedPrice',
])

function formatExportDate(value: unknown): string {
  if (!value) return ''
  const date =
    value instanceof Date
      ? value
      : typeof value === 'object' && value !== null && 'toDate' in value
      ? (value as { toDate: () => Date }).toDate()
      : new Date(value as string)
  if (Number.isNaN(date.getTime())) return String(value)
  return date.toLocaleString('en-US', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatInventoryFieldValue(field: TemplateField, value: unknown): string | number {
  if (value === null || value === undefined) return ''
  if (field.type === 'date' && value) {
    const date = value instanceof Date ? value : new Date(String(value))
    if (Number.isNaN(date.getTime())) return String(value)
    return date.toLocaleDateString('en-US', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    })
  }
  if (field.type === 'boolean') return value ? 'Yes' : 'No'
  if (field.type === 'currency' || field.type === 'number') {
    return typeof value === 'number' ? value : parseFloat(String(value)) || 0
  }
  return String(value)
}

function getItemFieldValue(item: InventoryItem, field: TemplateField): unknown {
  if (item[field.name] !== undefined && item[field.name] !== null) return item[field.name]
  if (field.id && item[field.id] !== undefined && item[field.id] !== null) return item[field.id]

  const target = field.name.toLowerCase()
  const matchKey = Object.keys(item).find((key) => key.toLowerCase() === target)
  if (matchKey && item[matchKey] !== undefined && item[matchKey] !== null) return item[matchKey]

  return ''
}

function getExportFieldsForFolder(
  folder: InventoryFolder,
  items: InventoryItem[]
): TemplateField[] {
  const templateFields = folder.template?.fields ?? []
  if (templateFields.length > 0) return templateFields

  const preferred = ['name', 'price', 'serialNo', 'brand', 'model', 'quantity', 'sku', 'costPrice']
  const keys = new Set<string>()
  for (const item of items.slice(0, 100)) {
    for (const key of Object.keys(item)) {
      if (!ITEM_META_KEYS.has(key) && !isSystemField(key)) keys.add(key)
    }
  }

  const ordered = [
    ...preferred.filter((key) => keys.has(key)),
    ...[...keys].filter((key) => !preferred.includes(key)).sort(),
  ]

  return ordered.map((name) => ({
    id: name,
    name,
    label: name,
    type: 'text' as const,
    required: false,
  }))
}

function buildFolderItemRows(
  items: InventoryItem[],
  fields: TemplateField[]
): (string | number)[][] {
  return items.map((item) =>
    fields.map((field) => formatInventoryFieldValue(field, getItemFieldValue(item, field)))
  )
}

/** Safe folder name for ZIP archives (one folder per inventory category). */
export function sanitizeFolderPath(value: string): string {
  return (
    value
      .replace(/[\\/:*?"<>|]+/g, '_')
      .replace(/\s+/g, ' ')
      .trim() || 'Category'
  )
}

export function uniqueFolderPath(base: string, used: Set<string>): string {
  const name = sanitizeFolderPath(base)
  if (!used.has(name)) {
    used.add(name)
    return name
  }

  for (let i = 2; i < 100; i++) {
    const candidate = `${name}_${i}`
    if (!used.has(candidate)) {
      used.add(candidate)
      return candidate
    }
  }

  const fallback = `${name}_${used.size + 1}`
  used.add(fallback)
  return fallback
}

export async function buildFolderItemsWorkbook(folder: InventoryFolder, items: InventoryItem[]) {
  const XLSX = await import('xlsx')
  const fields = getExportFieldsForFolder(folder, items)
  const headers = fields.map((field) => field.label || field.name)
  const rows = buildFolderItemRows(items, fields)
  const ws = XLSX.utils.aoa_to_sheet(
    headers.length > 0
      ? [headers, ...rows]
      : [['Note'], ['No template fields defined for this category.']]
  )
  ws['!cols'] = (headers.length > 0 ? headers : ['Note']).map((header) => ({
    wch: Math.max(String(header).length, 14),
  }))

  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Items')
  return wb
}

export async function buildCategoriesIndexWorkbook(
  folders: InventoryFolder[],
  itemsByFolderId: Record<string, InventoryItem[]>,
  meta?: StoreExportMeta
) {
  const XLSX = await import('xlsx')
  const header = [
    'Category',
    'Parent category',
    'Description',
    'Item count',
    'Serial tracking',
    'Fields',
  ]
  const rows = folders.map((folder) => {
    const items = itemsByFolderId[folder.id] || []
    const fields = getExportFieldsForFolder(folder, items)
    const parent = folders.find((entry) => entry.id === normalizeParentId(folder.parentId))
    return [
      folder.name,
      parent?.name || '',
      folder.description || '',
      items.length,
      folder.hasSerialNumbers ? 'Yes' : 'No',
      fields.map((field) => field.label || field.name).join(', '),
    ]
  })

  const ws = XLSX.utils.aoa_to_sheet([header, ...rows])
  ws['!cols'] = header.map((col) => ({ wch: Math.max(col.length + 2, 14) }))

  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Categories')
  appendInfoSheet(wb, meta, XLSX)
  return wb
}

async function workbookToArrayBuffer(wb: import('xlsx').WorkBook): Promise<ArrayBuffer> {
  const XLSX = await import('xlsx')
  return XLSX.write(wb, { bookType: 'xlsx', type: 'array' }) as ArrayBuffer
}

/** One Excel file per category, in folders that follow the category tree. */
export async function addInventoryFolders(
  root: import('jszip'),
  folders: InventoryFolder[],
  itemsByFolderId: Record<string, InventoryItem[]>,
  meta?: StoreExportMeta
): Promise<void> {
  const categoriesWb = await buildCategoriesIndexWorkbook(folders, itemsByFolderId, meta)
  root.file('categories.xlsx', await workbookToArrayBuffer(categoriesWb))

  const addItems = async (target: import('jszip'), folder: InventoryFolder) => {
    const workbook = await buildFolderItemsWorkbook(folder, itemsByFolderId[folder.id] || [])
    target.file('items.xlsx', await workbookToArrayBuffer(workbook))
  }

  const usedTopLevelPaths = new Set<string>()
  for (const parent of getRootFolders(folders)) {
    const path = uniqueFolderPath(parent.name || parent.id, usedTopLevelPaths)
    const parentZip = root.folder(path)!
    const children = getChildFolders(folders, parent.id)
    if (!children.length || itemsByFolderId[parent.id]?.length) await addItems(parentZip, parent)

    const usedChildPaths = new Set<string>()
    for (const child of children) {
      const childPath = uniqueFolderPath(child.name || child.id, usedChildPaths)
      await addItems(parentZip.folder(childPath)!, child)
    }
  }
}

function appendInfoSheet(
  wb: import('xlsx').WorkBook,
  meta: StoreExportMeta | undefined,
  XLSX: typeof import('xlsx')
) {
  const info = [
    ['Store', meta?.storeName || ''],
    ['Branch', meta?.branchName || ''],
    ['Generated', new Date().toLocaleString()],
  ]
  const infoWs = XLSX.utils.aoa_to_sheet(info)
  XLSX.utils.book_append_sheet(wb, infoWs, 'Info')
}

export async function buildReceiptsWorkbook(receipts: Receipt[], meta?: StoreExportMeta) {
  const XLSX = await import('xlsx')
  const header = [
    'Receipt #',
    'Date',
    'Customer',
    'Phone',
    'Email',
    'Status',
    'Payment method',
    'Receipt total',
    'Amount paid',
    'Balance due',
    'Item',
    'Serial / SKU',
    'Qty',
    'Unit price',
    'Line total',
    'Notes',
  ]

  const rows: (string | number)[][] = []
  for (const receipt of receipts) {
    const items = receipt.items?.length ? receipt.items : []
    if (items.length === 0) {
      rows.push([
        receipt.receiptNumber,
        formatExportDate(receipt.date),
        receipt.customerName,
        receipt.customerPhone || '',
        receipt.customerEmail || '',
        receipt.status,
        receipt.paymentMethod,
        receipt.total,
        receipt.amountPaid ?? '',
        receipt.balanceDue ?? '',
        '',
        '',
        '',
        '',
        '',
        receipt.notes || '',
      ])
      continue
    }

    for (const item of items) {
      rows.push([
        receipt.receiptNumber,
        formatExportDate(receipt.date),
        receipt.customerName,
        receipt.customerPhone || '',
        receipt.customerEmail || '',
        receipt.status,
        receipt.paymentMethod,
        receipt.total,
        receipt.amountPaid ?? '',
        receipt.balanceDue ?? '',
        item.itemName,
        item.serialNo || item.sku || '',
        item.quantity,
        item.price,
        item.quantity * item.price,
        receipt.notes || '',
      ])
    }
  }

  const ws = XLSX.utils.aoa_to_sheet([header, ...rows])
  ws['!cols'] = header.map((col) => ({ wch: Math.max(col.length + 2, 14) }))

  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Sales')
  appendInfoSheet(wb, meta, XLSX)
  return wb
}
