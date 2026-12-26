import { describe, expect, it } from 'vitest'
import type { InventoryFolder, InventoryItem } from '~/stores/inventory'
import {
  computeFolderAvailabilityStats,
  computeFolderTotalValue,
  folderAvailabilityPercent,
  folderStockStatus,
  rollupFolderAvailability,
  readInventoryUnitPrice,
} from '~/utils/inventory-folder-availability'

const serialFolder: Pick<InventoryFolder, 'hasSerialNumbers' | 'template'> = {
  hasSerialNumbers: true,
}

function item(partial: Partial<InventoryItem>): InventoryItem {
  return {
    id: partial.id ?? 'i1',
    folderId: 'f1',
    storeId: 's1',
    createdAt: new Date(),
    createdBy: 'u1',
    ...partial,
  } as InventoryItem
}

describe('inventory-folder-availability', () => {
  it('percent reflects available units vs sold and on loan', () => {
    const stats = computeFolderAvailabilityStats(
      [
        item({ id: 'a' }),
        item({ id: 'b', dateOut: new Date() }),
        item({ id: 'c', sellerLoanOutId: 'loan-1' }),
        item({ id: 'd', pendingSaleReceiptId: 'rec-1' }),
      ],
      serialFolder
    )
    expect(stats).toEqual({
      available: 1,
      sold: 1,
      onLoan: 1,
      awaitingPayment: 1,
      total: 4,
    })
    expect(folderAvailabilityPercent(stats)).toBe(25)
  })

  it('counts bulk quantity on quantity field', () => {
    const bulkFolder: Pick<InventoryFolder, 'hasSerialNumbers' | 'template'> = {
      hasSerialNumbers: false,
      template: {
        id: 't1',
        name: 'T',
        description: '',
        fields: [{ id: 'q', name: 'quantity', label: 'Qty', type: 'number', required: true }],
      },
    }
    const stats = computeFolderAvailabilityStats(
      [item({ id: 'b1', quantity: 10, dateOut: new Date() }), item({ id: 'b2', quantity: 6 })],
      bulkFolder
    )
    expect(stats.available).toBe(6)
    expect(stats.sold).toBe(10)
    expect(stats.total).toBe(16)
    expect(folderAvailabilityPercent(stats)).toBe(38)
  })

  it('sums available units × unit price for total value', () => {
    const bulkFolder: Pick<InventoryFolder, 'hasSerialNumbers' | 'template'> = {
      hasSerialNumbers: false,
      template: {
        id: 't1',
        name: 'T',
        description: '',
        fields: [{ id: 'q', name: 'quantity', label: 'Qty', type: 'number', required: true }],
      },
    }
    const bulkItem = item({
      id: 'b1',
      price: 100,
      quantity: 5,
      discountedPrice: 80,
    })
    expect(readInventoryUnitPrice(bulkItem)).toBe(80)
    const value = computeFolderTotalValue(
      [bulkItem, item({ id: 'b2', price: 50, quantity: 2, dateOut: new Date() })],
      bulkFolder
    )
    expect(value).toBe(400)
  })
})

describe('stock labels', () => {
  const stats = (available: number, total: number) => ({
    available,
    sold: total - available,
    onLoan: 0,
    awaitingPayment: 0,
    total,
  })

  it('only says In stock when there is something to sell', () => {
    const label = (input: Parameters<typeof folderStockStatus>[0]) => folderStockStatus(input).label
    expect(label({ itemCount: 0 })).toBe('Empty')
    expect(label({ itemCount: 0, stats: stats(0, 0) })).toBe('Empty')
    expect(label({ itemCount: 3, stats: stats(0, 0) })).toBe('Out of stock')
    expect(label({ itemCount: 3, stats: stats(0, 3) })).toBe('Sold out')
    expect(label({ itemCount: 3, lowStockCount: 1, stats: stats(2, 3) })).toBe('1 low')
    expect(label({ itemCount: 3, stats: stats(2, 3) })).toBe('In stock')
    // Saved count is behind, but stock was counted
    expect(label({ itemCount: 0, stats: stats(2, 2) })).toBe('In stock')
  })

  it("adds subcategories' stock to their main category", () => {
    const parent = { id: 'p', parentId: null } as InventoryFolder
    const child = { id: 'c', parentId: 'p' } as InventoryFolder
    const other = { id: 'o', parentId: null } as InventoryFolder
    const all = [parent, child, other]
    expect(rollupFolderAvailability(parent, all, {})).toBeNull()
    expect(
      rollupFolderAvailability(parent, all, { p: stats(0, 0), c: stats(1, 4), o: stats(9, 9) })
    ).toEqual(stats(1, 4))
  })
})
