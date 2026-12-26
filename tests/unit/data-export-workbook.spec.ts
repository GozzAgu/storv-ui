import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { DATA_EXPORT_DATASETS, findDataExportDataset } from '~/utils/data-export-catalog'
import {
  buildDatasetSheets,
  buildExportWorkbook,
  exportCell,
  exportLabel,
} from '~/utils/data-export-workbook'

const names = new Map([
  ['cat1', 'Phones'],
  ['uid1', 'Amaka N.'],
])
const dataset = (key: string) => findDataExportDataset(key)!

describe('data export catalog', () => {
  it('has unique keys, and sheet names Excel accepts that never clash inside a file', () => {
    expect(new Set(DATA_EXPORT_DATASETS.map((d) => d.key)).size).toBe(DATA_EXPORT_DATASETS.length)
    const sheets = DATA_EXPORT_DATASETS.flatMap((d) =>
      [d.sheet, ...(d.lines ?? []).map((l) => l.sheet)].map((s) => `${d.book}/${s}`.toLowerCase())
    )
    expect(new Set(sheets).size).toBe(sheets.length)
    for (const sheet of sheets) {
      const name = sheet.slice(sheet.indexOf('/') + 1)
      expect(name.length).toBeLessThanOrEqual(31)
      expect(name).not.toMatch(/[\\/*?:[\]]/)
    }
  })
})

describe('exportCell', () => {
  it('writes amounts, dates, ids and lists the way an owner reads them', () => {
    expect(exportCell(150050, 'amountKobo', names)).toBe(1500.5)
    expect(exportCell('cat1', 'folderId', names)).toBe('Phones')
    expect(exportCell('a'.repeat(28), 'folderId', names)).toBe('')
    expect(exportCell('a'.repeat(28), 'approvedBy', names)).toBe('')
    expect(exportCell([{ label: 'Price', from: 5, to: 7 }], 'changes', names)).toBe('Price: 5 to 7')
    expect(exportCell('pending_approval', '^status', names)).toBe('Pending approval')
    expect(exportCell('my_own_words', 'note', names)).toBe('my_own_words')
    expect(exportCell(true, 'admin', names)).toBe('Yes')
    expect(exportCell(new Date(2026, 1, 3, 9, 5), 'date', names)).toBe('2026-02-03 09:05')
    expect(exportCell(new Date(2026, 1, 3, 9, 5).toISOString(), 'date', names)).toBe(
      '2026-02-03 09:05'
    )
    expect(exportCell([{ method: 'Cash', amount: 5 }], 'payments', names)).toBe(
      'Method: Cash, Amount: 5'
    )
    expect(exportCell('x'.repeat(40_000), 'note', names)).toHaveLength(32_767)
  })

  it('names columns in plain words', () => {
    expect(exportLabel('customerPhone')).toBe('Customer phone')
    expect(exportLabel('item.unitCost')).toBe('Unit cost')
    expect(exportLabel('amountKobo')).toBe('Amount')
  })
})

describe('buildDatasetSheets', () => {
  const sale = {
    id: 'r1',
    receiptNumber: 'INV-1',
    date: '2026-01-02T10:00:00.000Z',
    status: 'completed',
    total: 500,
    createdBy: 'owner',
    actualCreator: 'uid1',
    storeId: 's1',
    somethingNew: 'kept',
    neverSet: undefined,
    items: [
      { itemName: 'iPhone', quantity: 1, price: 300 },
      { itemName: 'Case', quantity: 2, price: 100, status: 'held' },
    ],
  }

  it('gives lines their own sheet and keeps fields it was not told about', () => {
    const [sales, items] = buildDatasetSheets(dataset('receipts'), [sale], names)
    expect(sales!.header.slice(0, 2)).toEqual(['Receipt number', 'Date'])
    expect(sales!.header).toContain('Something new')
    expect(sales!.header).not.toContain('Branch')
    expect(sales!.header).not.toContain('Never set')
    expect(sales!.rows[0]![sales!.header.indexOf('Sold by')]).toBe('Amaka N.')
    expect(items!.name).toBe('Items sold')
    expect(items!.rows).toHaveLength(2)
    const status = items!.header.indexOf('Status')
    expect(items!.rows.map((row) => row[status])).toEqual(['Completed', 'Completed'])
    expect(items!.rows[1]![items!.header.indexOf('Status (2)')]).toBe('Held')
  })

  it('leaves out ids, links, paths and system fields, but never the shop own columns', () => {
    const product = {
      id: 'abc',
      name: 'Lamp',
      folderId: 'cat1',
      transferId: 'x1',
      imageUrl: 'https://x/y.png',
      images: ['https://x/z.png'],
      proofPath: 'payments/x',
      cover: 'https://x/cover.png',
      updatedAt: '2026-01-02T10:00:00.000Z',
      swapIn: false,
      Color: 'Red',
      f1: 'android_box',
      siteUrl: 'https://supplier.test',
      color: 'Old column',
      fluid: '5W-30',
    }
    const own = new Map([
      ['name', 'Product name'],
      ['Color', 'Colour'],
      ['f1', 'Box type'],
      ['siteUrl', 'Supplier page'],
    ])
    const [sheet] = buildDatasetSheets(dataset('inventoryItems'), [product], names, own)
    expect(sheet!.header).toEqual([
      'Product name',
      'Category',
      'Colour',
      'Color',
      'Box type',
      'Fluid',
      'Supplier page',
    ])
    expect(sheet!.rows[0]).toEqual([
      'Lamp',
      'Phones',
      'Red',
      'Old column',
      'android_box',
      '5W-30',
      'https://supplier.test',
    ])
  })

  it('leaves out kinds with nothing recorded', () => {
    expect(buildDatasetSheets(dataset('expenses'), [], names)).toEqual([])
  })

  it('survives a round trip through a real Excel file', async () => {
    const book = await buildExportWorkbook(buildDatasetSheets(dataset('receipts'), [sale], names))
    const read = XLSX.read(XLSX.write(book, { bookType: 'xlsx', type: 'array' }))
    expect(read.SheetNames).toEqual(['Sales', 'Items sold'])
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(read.Sheets['Items sold']!)
    expect(rows[1]).toMatchObject({ 'Receipt number': 'INV-1', 'Item name': 'Case', Quantity: 2 })
  })
})
