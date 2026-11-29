import { describe, expect, it } from 'vitest'
import { createDemoSeedState } from '~/utils/demo-seed'
import { DEMO_STORE_LAGOS } from '~/utils/demo-mode'
import { getChildFolders, getRootFolders } from '~/utils/inventory-folder-tree'
import type { InventoryFolder } from '~/stores/inventory'

describe('demo-seed', () => {
  it('seeds Lagos with Phones parent hub and Smartphones subcategory', () => {
    const state = createDemoSeedState()
    expect(state.version).toBe(8)

    const lagos = state.stores.find((s) => s.id === DEMO_STORE_LAGOS)!
    const phones = lagos.folders.find((f) => f.id === 'folder_lagos_phones')!
    const smartphones = lagos.folders.find((f) => f.id === 'folder_lagos_smartphones')!

    expect(phones.parentId ?? null).toBeNull()
    expect(smartphones.parentId).toBe(phones.id)

    const phoneItems = lagos.items.filter((i) => i.folderId === phones.id)
    expect(phoneItems).toHaveLength(0)

    const smartphoneItems = lagos.items.filter((i) => i.folderId === smartphones.id)
    expect(smartphoneItems.length).toBeGreaterThan(0)

    const foldersAsInventory: InventoryFolder[] = lagos.folders.map((f) => ({
      id: f.id,
      name: f.name,
      description: '',
      type: 'products',
      color: '#143f8d',
      hasSerialNumbers: false,
      parentId: f.parentId ?? null,
      itemCount: lagos.items.filter((i) => i.folderId === f.id).length,
      totalValue: 0,
      lowStockCount: 0,
      storeId: lagos.id,
      createdAt: new Date(),
      createdBy: 'demo',
    }))

    const roots = getRootFolders(foldersAsInventory)
    expect(roots.some((f) => f.id === phones.id)).toBe(true)
    expect(roots.some((f) => f.id === smartphones.id)).toBe(false)

    const children = getChildFolders(foldersAsInventory, phones.id)
    expect(children).toHaveLength(1)
    expect(children[0]?.id).toBe(smartphones.id)
  })

  it('seeds Port Harcourt with parent categories and subcategories for copy demo', () => {
    const state = createDemoSeedState()
    const ph = state.stores.find((s) => s.name.includes('Port Harcourt'))!
    const toyota = ph.folders.find((f) => f.name === 'Toyota')!
    const furniture = ph.folders.find((f) => f.name === 'Furniture')!

    expect(toyota.parentId ?? null).toBeNull()
    expect(furniture.parentId ?? null).toBeNull()

    const toyotaChildren = ph.folders.filter((f) => f.parentId === toyota.id)
    expect(toyotaChildren.map((f) => f.name).sort()).toEqual(['Camry', 'Corolla', 'Highlander'])

    const furnitureChildren = ph.folders.filter((f) => f.parentId === furniture.id)
    expect(furnitureChildren.map((f) => f.name).sort()).toEqual(['Chairs', 'Office Chairs'])
  })

  it('seeds the quick look as one Lagos shop with no transfers', () => {
    const state = createDemoSeedState('quick')
    expect(state.variant).toBe('quick')
    expect(state.stores.map((s) => s.name)).toEqual(['Lagos, Lekki'])
    expect(state.transfers).toEqual([])
    expect(state.stores[0]!.receipts.length).toBeGreaterThan(0)
  })

  it('seeds the full demo with every branch', () => {
    const state = createDemoSeedState('full')
    expect(state.variant).toBe('full')
    expect(state.stores).toHaveLength(3)
  })
})
