import type { SupplierReturn, SupplierReturnStatus } from '~/types/supplier-returns'

/** Sample supplier returns for the public demo (in memory only). */

const day = 86_400_000
const ago = (days: number) => new Date(Date.now() - days * day).toISOString()

function row(
  partial: Omit<
    SupplierReturn,
    | 'history'
    | 'storeId'
    | 'createdByName'
    | 'customerReturn'
    | 'writeOffId'
    | 'restockedAt'
    | 'restockedItemId'
  > & {
    history?: SupplierReturn['history']
  }
): SupplierReturn {
  const events: SupplierReturn['history'] = [
    {
      status: 'ready',
      at: partial.createdAt ?? ago(0),
      byName: 'Ada (Owner)',
      note: partial.defect,
    },
  ]
  const push = (status: SupplierReturnStatus, at: string | null) => {
    if (at) events.push({ status, at, byName: 'Ada (Owner)' })
  }
  if (partial.sentAt) push('with_supplier', partial.sentAt)
  if (partial.closedAt) push(partial.status, partial.closedAt)
  return {
    storeId: 'demo',
    createdByName: 'Ada (Owner)',
    history: events,
    customerReturn: null,
    writeOffId: null,
    restockedAt: null,
    restockedItemId: null,
    ...partial,
  }
}

export function demoSupplierReturns(): SupplierReturn[] {
  return [
    row({
      id: 'demo-sr-1',
      status: 'ready',
      item: {
        inventoryItemId: 'demo-iphone13-faulty',
        folderId: 'folder_lagos_smartphones',
        folderName: 'Smartphones',
        name: 'iPhone 13 128GB',
        details: { serialNumber: '356789104512345', color: 'Midnight' },
        serial: true,
        quantity: 1,
        unitCost: 430_000,
        inventoryAction: 'removed',
      },
      origin: { kind: 'stock', addedAt: ago(48), addedByName: 'Ada (Owner)' },
      defect: 'Face ID not working, found on the pre-sale check',
      supplierName: 'Computer Village Wholesale',
      supplierReference: '',
      outcome: null,
      notes: '',
      costValue: 430_000,
      createdAt: ago(1),
      sentAt: null,
      closedAt: null,
    }),
    row({
      id: 'demo-sr-2',
      status: 'with_supplier',
      item: {
        inventoryItemId: 'demo-a54-faulty',
        folderId: 'folder_lagos_smartphones',
        folderName: 'Smartphones',
        name: 'Samsung A54',
        details: { serialNumber: '352914118765432', color: 'Black' },
        serial: true,
        quantity: 1,
        unitCost: 230_000,
        inventoryAction: 'removed',
      },
      origin: {
        kind: 'transfer',
        addedAt: ago(30),
        addedByName: 'Kunle (Manager)',
        fromBranchName: 'Port Harcourt',
        originalAddedAt: ago(70),
      },
      defect: 'Battery drains overnight and the phone gets hot',
      supplierName: 'Samsung Partner Distributor',
      supplierReference: 'INV-88213',
      outcome: null,
      notes: '',
      costValue: 230_000,
      createdAt: ago(6),
      sentAt: ago(4),
      closedAt: null,
    }),
    row({
      id: 'demo-sr-3',
      status: 'resolved',
      item: {
        inventoryItemId: 'demo-iphone12-buyback',
        folderId: 'folder_lagos_smartphones',
        folderName: 'Smartphones',
        name: 'iPhone 12 64GB',
        details: { serialNumber: '353012117745512', color: 'Blue' },
        serial: true,
        quantity: 1,
        unitCost: 260_000,
        inventoryAction: 'removed',
      },
      origin: {
        kind: 'buyback',
        addedAt: ago(40),
        addedByName: 'Ada (Owner)',
        customerName: 'Pedro',
      },
      defect: 'Replacement screen had dead pixels',
      supplierName: 'Computer Village Wholesale',
      supplierReference: 'RMA-2041',
      outcome: 'credit_note',
      notes: '',
      costValue: 260_000,
      createdAt: ago(12),
      sentAt: ago(11),
      closedAt: ago(5),
    }),
    row({
      id: 'demo-sr-4',
      status: 'rejected',
      item: {
        inventoryItemId: 'demo-chargers',
        folderId: 'folder_lagos_accessories',
        folderName: 'Accessories',
        name: '20W USB-C charger',
        details: {},
        serial: false,
        quantity: 4,
        unitCost: 15_000,
        inventoryAction: 'reduced',
      },
      origin: { kind: 'stock', addedAt: ago(60), addedByName: 'Folu Osho' },
      defect: 'Chargers stop charging after a few minutes',
      supplierName: 'Alaba Accessories Hub',
      supplierReference: '',
      outcome: null,
      notes: 'Supplier says the cables were damaged in use, not a manufacturing fault.',
      costValue: 60_000,
      createdAt: ago(21),
      sentAt: ago(20),
      closedAt: ago(15),
    }),
  ]
}
