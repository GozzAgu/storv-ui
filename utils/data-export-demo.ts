import type { DataExportDataset } from '~/utils/data-export-catalog'

type Row = Record<string, unknown>

/** The demo has no server, so its export reads the sample data the demo screens show. */
export async function readDemoExport(dataset: DataExportDataset, storeId: string): Promise<Row[]> {
  const { useDemoAppStore } = await import('~/stores/demoApp')
  const bridge = await import('~/utils/demo-bridge')
  const demo = useDemoAppStore()
  demo.hydrate()
  const branch = demo.state.stores.find((store) => store.id === storeId)
  // These samples are made up for the branch that is open.
  const isOpen = demo.state.currentStoreId === storeId

  const read = async (): Promise<readonly object[]> => {
    switch (dataset.key) {
      case 'stores':
        return demo.state.stores.map(({ id, name, address }) => ({ id, name, address }))
      case 'storeTransfers':
        return demo.state.transfers
      case 'inventoryFolders':
        return bridge.getDemoFolderTemplatesForStore(storeId)
      case 'inventoryItems':
        return (branch?.folders ?? []).flatMap((folder) =>
          bridge.getDemoItemsForStoreFolder(storeId, folder.id)
        )
      case 'receipts':
        return branch?.receipts ?? []
      case 'customers':
        return branch?.customers ?? []
      case 'customerBuybacks':
        return bridge.getDemoBuybacks(storeId)
      case 'sellerLoanOuts':
        return bridge.getDemoSellerLoans(storeId)
      case 'staff':
        return bridge.getDemoStaff(storeId)
      case 'departments':
        return bridge.getDemoDepartments(storeId)
      case 'activityLogs':
        return bridge.getDemoActivityLogs(storeId)
      case 'salesLeads': {
        const { getDemoExtrasSalesLeads } = await import('~/utils/demo-extras')
        return getDemoExtrasSalesLeads(storeId)
      }
    }
    if (!isOpen) return []
    switch (dataset.key) {
      case 'notifications':
        return bridge.getDemoSampleNotifications()
      case 'expenses':
      case 'recurringExpenses': {
        const { useExpensesStore } = await import('~/stores/expenses')
        const store = useExpensesStore()
        await store.fetchExpenses(false, null)
        return dataset.key === 'expenses' ? store.expenses : store.recurring
      }
      case 'inspectionHolds': {
        const { useInspectionHoldsStore } = await import('~/stores/inspectionHolds')
        const store = useInspectionHoldsStore()
        await store.fetchHolds()
        return store.holds
      }
      case 'supplierReturns': {
        const { useSupplierReturnsStore } = await import('~/stores/supplierReturns')
        const store = useSupplierReturnsStore()
        await store.fetchReturns()
        return store.returns
      }
      case 'stockWriteOffs': {
        const { useWriteOffsStore } = await import('~/stores/writeOffs')
        const store = useWriteOffsStore()
        await store.fetchWriteOffs()
        return store.writeOffs
      }
      case 'stockRemovals': {
        const { useStockRemovalsStore } = await import('~/stores/stockRemovals')
        const store = useStockRemovalsStore()
        await store.fetchRemovals()
        return store.removals
      }
      case 'customerAccounts': {
        const { useCustomerAccountsStore } = await import('~/stores/customerAccounts')
        const store = useCustomerAccountsStore()
        await store.fetchAccountsForStore()
        return Object.values(store.accountsByContactKey)
      }
      case 'shopRules':
      case 'shopRuleConfirmations': {
        const { useShopRulesStore } = await import('~/stores/shop-rules')
        const store = useShopRulesStore()
        await store.fetch()
        return dataset.key === 'shopRules' ? store.rules : store.confirmations
      }
      default:
        return []
    }
  }
  return (await read()).map((record) => ({ ...record }))
}
