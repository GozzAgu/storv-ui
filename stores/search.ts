import { defineStore } from 'pinia'
import { CLOUD_UNAVAILABLE_MESSAGE } from '~/utils/cloud-user-messages'
import {
  collection,
  doc,
  setDoc,
  getDoc,
  getDocs,
  deleteDoc,
  query,
  where,
  orderBy,
  serverTimestamp,
} from 'firebase/firestore'
import { useFirestore } from '~/composables/useFirestore'
import { useAuthStore } from './auth'
import { useUserStore } from './user'
import { useReceiptsStore } from './receipts'
import { useInventoryStore, type InventoryItem } from './inventory'
import { useCustomersStore } from './customers'
import { useDepartmentsStore } from './departments'
import { resolveStoreDepartmentsPath } from '~/utils/department-routes'
import { useStaffStore } from './staff'
import { useStoresStore } from './stores'
import { useSalesApi } from '~/composables/useSalesApi'
import { findDemoWarranty, serialKey } from '~/utils/warranty'
import { receiptSaleTotal } from '~/utils/receipt-balance'
import {
  transferMatchesQuery,
  transferSearchSummary,
  transferSearchUrl,
  type SearchableTransfer,
} from '~/utils/transfer-search'
export type SearchEntityType =
  | 'all'
  | 'receipts'
  | 'inventory'
  | 'customers'
  | 'departments'
  | 'staff'
  | 'leads'
  | 'transfers'
  | 'warranty'

/** Transfers are re-read at most this often while someone types. */
const TRANSFER_CACHE_MS = 60_000
let transferCache: { key: string; at: number; transfers: SearchableTransfer[] } | null = null

/**
 * Transfers the signed-in person may see: everything for the owner, or only those touching their
 * branch for a branch admin (a full read fails the rules for them). Demo mode reads its own copy.
 */
async function loadSearchableTransfers(homeStoreId: string): Promise<SearchableTransfer[]> {
  const { isDemoModeActive } = await import('~/utils/demo-mode')
  if (isDemoModeActive()) {
    const { getDemoTransfers } = await import('~/utils/demo-multi-store')
    return getDemoTransfers()
  }

  const db = useFirestore().getFirestoreInstance()
  const { getQueryUserId } = await import('~/composables/useFirestorePaths')
  const ownerId = (await getQueryUserId()) ?? useAuthStore().currentUser?.uid
  if (!db || !ownerId) return []

  const key = `${ownerId}:${homeStoreId}`
  if (transferCache?.key === key && Date.now() - transferCache.at < TRANSFER_CACHE_MS) {
    return transferCache.transfers
  }

  const ref = collection(db, 'users', ownerId, 'storeTransfers')
  const snaps = homeStoreId
    ? await Promise.all([
        getDocs(query(ref, where('sourceStoreId', '==', homeStoreId))),
        getDocs(query(ref, where('destinationStoreId', '==', homeStoreId))),
      ])
    : [await getDocs(ref)]
  const byId = new Map<string, SearchableTransfer>()
  for (const snap of snaps) {
    for (const d of snap.docs) byId.set(d.id, { id: d.id, ...(d.data() as object) })
  }
  const transfers = [...byId.values()]
  transferCache = { key, at: Date.now(), transfers }
  return transfers
}

/** Item-level inventory search needs typed text; avoids full-folder Firestore scans on filter-only. */
const INVENTORY_ITEM_SEARCH_MIN_CHARS = 2
const MAX_INVENTORY_ITEM_RESULTS = 40

const INVENTORY_ITEM_SEARCH_KEYS = [
  'name',
  'itemName',
  'serialNo',
  'serialNumber',
  'brand',
  'model',
  'sku',
  'barcode',
  'description',
  'category',
] as const

function inventoryItemMatchesQuery(item: InventoryItem, searchQuery: string): boolean {
  if (!searchQuery) return false
  for (const key of INVENTORY_ITEM_SEARCH_KEYS) {
    const value = item[key]
    if (value != null && String(value).toLowerCase().includes(searchQuery)) return true
  }
  return false
}

function inventoryItemToSearchResult(
  item: InventoryItem,
  folderName: string,
  folderId: string
): SearchResult {
  const itemName = item.name || item.itemName || 'Unnamed Item'
  return {
    id: item.id,
    type: 'inventory',
    title: itemName,
    subtitle: folderName,
    description: `Serial: ${item.serialNo || item.serialNumber || 'N/A'}`,
    icon: 'CubeIcon',
    url: `/dashboard/inventory/${folderId}?item=${item.id}`,
    metadata: { folderId, folderName },
  }
}

/** Long enough, with a digit, to be a serial number or IMEI rather than a name. */
const looksLikeSerial = (text: string) => serialKey(text).length >= 5 && /\d/.test(text)

/** The warranty on a sold unit, when the search is its serial number. */
async function searchWarranty(text: string): Promise<SearchResult[]> {
  if (!looksLikeSerial(text)) return []
  try {
    const { isDemoModeActive } = await import('~/utils/demo-mode')
    const { match } = isDemoModeActive()
      ? { match: findDemoWarranty(useReceiptsStore().receipts, text) }
      : await useSalesApi().checkWarranty(text)
    if (!match) return []
    const sold = new Date(match.soldAt).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })
    return [
      {
        id: `warranty-${match.receiptId}`,
        type: 'warranty',
        title: match.label,
        subtitle: `${match.itemName} · SN ${match.serialNo}`,
        description: `Sold ${sold} to ${match.customerName || 'a customer'} · ${
          match.receiptNumber
        }`,
        icon: 'ShieldCheckIcon',
        url: `/dashboard/receipts?receipt=${match.receiptId}&open=1`,
        metadata: { state: match.state },
      },
    ]
  } catch (error) {
    console.warn('[search] warranty check failed', error)
    // Never let a failed check read as "not covered".
    return serialKey(text).length < 8
      ? []
      : [
          {
            id: 'warranty-unavailable',
            type: 'warranty',
            title: "Couldn't check the warranty",
            subtitle: 'Check your connection and search again.',
            icon: 'ShieldCheckIcon',
            url: '',
          },
        ]
  }
}

let searchRunId = 0

export interface SearchFilter {
  entityTypes: SearchEntityType[]
  dateRange?: {
    start: Date | null
    end: Date | null
  }
  status?: string[]
  storeId?: string
}

export interface SavedSearch {
  id: string
  name: string
  query: string
  filters: SearchFilter
  createdAt: Date | any
  updatedAt?: Date | any
  createdBy: string
}

export interface SearchResult {
  id: string
  type: SearchEntityType
  title: string
  subtitle: string
  description?: string
  icon: string
  url: string
  metadata?: Record<string, any>
}

export const useSearchStore = defineStore('search', {
  state: () => ({
    query: '',
    filters: {
      entityTypes: ['all'] as SearchEntityType[],
      dateRange: {
        start: null as Date | null,
        end: null as Date | null,
      },
      status: [] as string[],
      storeId: undefined as string | undefined,
    } as SearchFilter,
    results: [] as SearchResult[],
    loading: false,
    savedSearches: [] as SavedSearch[],
    isOpen: false,
  }),

  getters: {
    hasResults: (state) => state.results.length > 0,
    hasActiveFilters: (state) => {
      return (
        (state.filters.entityTypes.length > 0 && state.filters.entityTypes[0] !== 'all') ||
        state.filters.dateRange?.start !== null ||
        state.filters.dateRange?.end !== null ||
        (state.filters.status && state.filters.status.length > 0) ||
        state.filters.storeId !== undefined
      )
    },
  },

  actions: {
    // Set search query
    setQuery(query: string) {
      this.query = query
    },

    // Set filters
    setFilters(filters: Partial<SearchFilter>) {
      this.filters = { ...this.filters, ...filters }
    },

    // Reset filters
    resetFilters() {
      this.filters = {
        entityTypes: ['all'],
        dateRange: {
          start: null,
          end: null,
        },
        status: [],
        storeId: undefined,
      }
    },

    // Perform global search
    async performSearch() {
      if (!this.query.trim() && !this.hasActiveFilters) {
        this.results = []
        return
      }

      const runId = ++searchRunId
      this.loading = true
      this.results = []

      const searchQuery = this.query.toLowerCase().trim()

      // Check if user is staff
      const authStore = useAuthStore()
      const userStore = useUserStore()
      if (!userStore.userData && authStore.currentUser) {
        await userStore.fetchUserData(authStore.currentUser.uid)
      }
      const isStaff = userStore.userData?.role === 'staff'
      const currentStaffAuthUid = isStaff ? authStore.currentUser?.uid : null

      // Get staff member data if staff
      let currentStaffMember = null
      if (isStaff && currentStaffAuthUid) {
        const staffStore = useStaffStore()
        if (staffStore.staff.length === 0) {
          await staffStore.fetchStaff()
        }
        currentStaffMember = staffStore.getCurrentStaffMember
      }

      // Filter entity types - remove departments and staff for staff users
      let entityTypes = this.filters.entityTypes.includes('all')
        ? ['receipts', 'inventory', 'customers', 'departments', 'staff', 'leads', 'transfers']
        : (this.filters.entityTypes.filter((t) => t !== 'all') as string[])

      // Remove departments and staff from search for staff/intern (but keep customers)
      if (isStaff) {
        entityTypes = entityTypes.filter((t) => t !== 'departments' && t !== 'staff')
        // If 'all' was selected and we removed departments/staff, ensure we still have other types
        if (this.filters.entityTypes.includes('all') && entityTypes.length === 0) {
          entityTypes = ['receipts', 'inventory', 'customers']
        }
      }

      const warrantyCheck = ['all', 'receipts', 'inventory'].some((type) =>
        this.filters.entityTypes.includes(type as SearchEntityType)
      )
        ? searchWarranty(this.query.trim())
        : Promise.resolve([])

      try {
        const results: SearchResult[] = []

        // Search receipts
        if (entityTypes.includes('receipts')) {
          const receiptsStore = useReceiptsStore()
          if (receiptsStore.receipts.length === 0) {
            await receiptsStore.fetchReceipts({ scope: 'all' })
          }

          receiptsStore.receipts.forEach((receipt) => {
            // For staff: only show receipts created by them
            if (isStaff && currentStaffAuthUid) {
              const receiptCreator = (receipt as any).actualCreator || receipt.createdBy
              if (receiptCreator !== currentStaffAuthUid) {
                return // Skip receipts not created by this staff member
              }
            }
            const matchesQuery =
              !searchQuery ||
              receipt.receiptNumber.toLowerCase().includes(searchQuery) ||
              receipt.customerName.toLowerCase().includes(searchQuery) ||
              receipt.customerEmail.toLowerCase().includes(searchQuery) ||
              receipt.items.some((item) => item.itemName.toLowerCase().includes(searchQuery))

            const matchesDateRange =
              !this.filters.dateRange?.start ||
              !this.filters.dateRange?.end ||
              (() => {
                const receiptDate = receipt.date?.toDate
                  ? receipt.date.toDate()
                  : new Date(receipt.date)
                return (
                  receiptDate >= this.filters.dateRange!.start! &&
                  receiptDate <= this.filters.dateRange!.end!
                )
              })()

            const matchesStatus =
              !this.filters.status ||
              this.filters.status.length === 0 ||
              this.filters.status.includes(receipt.status)

            if (matchesQuery && matchesDateRange && matchesStatus) {
              results.push({
                id: receipt.id,
                type: 'receipts',
                title: `Receipt #${receipt.receiptNumber}`,
                subtitle: receipt.customerName,
                description: `${receipt.itemsCount} items • $${receiptSaleTotal(receipt).toFixed(
                  2
                )} • ${receipt.status}`,
                icon: 'ReceiptPercentIcon',
                url: `/dashboard/receipts?receipt=${receipt.id}`,
                metadata: {
                  date: receipt.date,
                  total: receiptSaleTotal(receipt),
                  status: receipt.status,
                },
              })
            }
          })
        }

        // Search inventory items
        if (entityTypes.includes('inventory')) {
          const inventoryStore = useInventoryStore()
          if (inventoryStore.folders.length === 0) {
            await inventoryStore.fetchFolders()
          }

          // Search folders
          inventoryStore.folders.forEach((folder) => {
            const matchesQuery =
              !searchQuery ||
              folder.name.toLowerCase().includes(searchQuery) ||
              (folder.description?.toLowerCase().includes(searchQuery) ?? false)

            if (matchesQuery) {
              results.push({
                id: folder.id,
                type: 'inventory',
                title: folder.name,
                subtitle: 'Inventory Folder',
                description: `${folder.itemCount} items • $${folder.totalValue.toFixed(2)}`,
                icon: 'FolderIcon',
                url: `/dashboard/inventory/${folder.id}`,
                metadata: {
                  itemCount: folder.itemCount,
                  totalValue: folder.totalValue,
                },
              })
            }
          })

          // Item-level search: parallel folder loads, only when user typed ≥2 chars (not on filter-only).
          if (searchQuery.length >= INVENTORY_ITEM_SEARCH_MIN_CHARS) {
            const itemHits: SearchResult[] = []
            const foldersToScan = inventoryStore.folders

            await Promise.all(
              foldersToScan.map(async (folder) => {
                if (itemHits.length >= MAX_INVENTORY_ITEM_RESULTS || runId !== searchRunId) return

                let items: InventoryItem[]
                const cached = inventoryStore.items[folder.id]
                if (inventoryStore.itemsLoadedFully[folder.id] && cached?.length) {
                  items = cached
                } else {
                  items = await inventoryStore.fetchItemsAllChunked(folder.id)
                }

                for (const item of items) {
                  if (itemHits.length >= MAX_INVENTORY_ITEM_RESULTS || runId !== searchRunId) return
                  if (inventoryItemMatchesQuery(item, searchQuery)) {
                    itemHits.push(inventoryItemToSearchResult(item, folder.name, folder.id))
                  }
                }
              })
            )

            if (runId === searchRunId) {
              results.push(...itemHits.slice(0, MAX_INVENTORY_ITEM_RESULTS))
            }
          }
        }

        // Search customers
        if (entityTypes.includes('customers')) {
          const customersStore = useCustomersStore()
          if (customersStore.customers.length === 0) {
            await customersStore.fetchCustomers()
          }

          // Debug logging
          // console.log('[SearchStore] Searching customers - isStaff:', isStaff, 'customers count:', customersStore.customers.length, 'error:', customersStore.error, 'entityTypes:', entityTypes, 'searchQuery:', searchQuery)

          // If there was an error fetching customers, log it but continue
          if (customersStore.error) {
            console.warn('[SearchStore] Error fetching customers:', customersStore.error)
            // Don't return - continue to search with empty array
          }

          // If no customers found, log for debugging
          if (customersStore.customers.length === 0) {
            console.warn(
              '[SearchStore] No customers found in store. This might be expected if no customers exist yet.'
            )
          }

          // Staff can search for all customers in their store (no filtering needed)
          customersStore.customers.forEach((customer) => {
            const matchesQuery =
              !searchQuery ||
              customer.name.toLowerCase().includes(searchQuery) ||
              customer.email?.toLowerCase().includes(searchQuery) ||
              customer.phone?.toLowerCase().includes(searchQuery) ||
              customer.address?.toLowerCase().includes(searchQuery)

            const matchesDateRange =
              !this.filters.dateRange?.start ||
              !this.filters.dateRange?.end ||
              (() => {
                const lastOrderDate = customer.lastOrderDate?.toDate
                  ? customer.lastOrderDate.toDate()
                  : new Date(customer.lastOrderDate)
                return (
                  lastOrderDate >= this.filters.dateRange!.start! &&
                  lastOrderDate <= this.filters.dateRange!.end!
                )
              })()

            if (matchesQuery && matchesDateRange) {
              results.push({
                id: customer.id,
                type: 'customers',
                title: customer.name,
                subtitle: customer.email || customer.phone || 'No contact info',
                description: `${customer.totalOrders} orders • $${customer.totalSpent.toFixed(
                  2
                )} total`,
                icon: 'UserCircleIcon',
                url: `/dashboard/customers?customer=${customer.id}`,
                metadata: {
                  totalOrders: customer.totalOrders,
                  totalSpent: customer.totalSpent,
                },
              })
            }
          })
        }

        // Search departments (only for non-staff)
        if (entityTypes.includes('departments') && !isStaff) {
          const departmentsStore = useDepartmentsStore()
          if (departmentsStore.departments.length === 0) {
            await departmentsStore.fetchDepartments()
          }

          departmentsStore.departments.forEach((department) => {
            const matchesQuery =
              !searchQuery ||
              department.name.toLowerCase().includes(searchQuery) ||
              department.description?.toLowerCase().includes(searchQuery)

            if (matchesQuery) {
              results.push({
                id: department.id,
                type: 'departments',
                title: department.name,
                subtitle: 'Department',
                description: department.description || 'No description',
                icon: 'BuildingOfficeIcon',
                url: `/dashboard/departments/${department.id}`,
                metadata: {
                  description: department.description,
                },
              })
            }
          })
        }

        // Search staff (only for non-staff)
        if (entityTypes.includes('staff') && !isStaff) {
          const staffStore = useStaffStore()
          if (staffStore.staff.length === 0) {
            await staffStore.fetchStaff()
          }

          staffStore.staff.forEach((staff) => {
            const fullName = `${staff.firstName} ${staff.lastName}`.trim()
            const matchesQuery =
              !searchQuery ||
              fullName.toLowerCase().includes(searchQuery) ||
              staff.email?.toLowerCase().includes(searchQuery) ||
              staff.phone?.toLowerCase().includes(searchQuery)

            if (matchesQuery) {
              results.push({
                id: staff.id,
                type: 'staff',
                title: fullName,
                subtitle: staff.email || staff.phone || 'No contact info',
                description: `Department: ${staff.departmentName || 'N/A'}`,
                icon: 'UserIcon',
                url: staff.departmentId
                  ? `/dashboard/departments/${staff.departmentId}`
                  : resolveStoreDepartmentsPath(staff.storeId) || '/dashboard',
                metadata: {
                  departmentName: staff.departmentName,
                  role: staff.role,
                },
              })
            }
          })
        }

        // Search open sales leads (Medium+)
        if (entityTypes.includes('leads')) {
          const { useSubscriptionFeatures } = await import('~/composables/useSubscriptionFeatures')
          const { canUse } = useSubscriptionFeatures()
          if (canUse('sales_leads')) {
            const { useSalesLeadsStore } = await import('~/stores/salesLeads')
            const salesLeadsStore = useSalesLeadsStore()
            if (salesLeadsStore.leads.length === 0) {
              await salesLeadsStore.fetchSalesLeads(true)
            }

            salesLeadsStore.leads
              .filter((lead) => lead.status !== 'won' && lead.status !== 'lost')
              .forEach((lead) => {
                const matchesQuery =
                  !searchQuery ||
                  lead.customerName.toLowerCase().includes(searchQuery) ||
                  lead.productName.toLowerCase().includes(searchQuery) ||
                  (lead.customerPhone?.toLowerCase().includes(searchQuery) ?? false) ||
                  (lead.customerEmail?.toLowerCase().includes(searchQuery) ?? false)

                if (matchesQuery) {
                  results.push({
                    id: lead.id,
                    type: 'leads',
                    title: lead.customerName,
                    subtitle: lead.productName,
                    description: lead.customerPhone || lead.customerEmail || 'Open lead',
                    icon: 'InboxIcon',
                    url: `/dashboard/leads/${lead.id}`,
                    metadata: {
                      status: lead.status,
                      estimatedValue: lead.estimatedValue,
                    },
                  })
                }
              })
          }
        }

        // Search stock transfers between branches (Enterprise, with transfer access)
        if (entityTypes.includes('transfers')) {
          const { useSubscriptionFeatures } = await import('~/composables/useSubscriptionFeatures')
          const { usePermissions } = await import('~/composables/usePermissions')
          const { can, isAdmin } = usePermissions()
          const canSeeTransfers =
            useSubscriptionFeatures().canUse('multi_store_sync') &&
            (userStore.isSuperAdmin || can('multiStoreSync', 'view'))
          if (canSeeTransfers) {
            const homeStoreId =
              isAdmin.value && !userStore.isSuperAdmin
                ? String(useStaffStore().getCurrentStaffMember?.storeId || '')
                : ''
            try {
              const transfers = await loadSearchableTransfers(homeStoreId)
              const storeNames: Record<string, string> = {}
              for (const store of useStoresStore().stores as Array<{
                id: string
                name?: string
                branchName?: string
              }>) {
                storeNames[store.id] = store.name || store.branchName || ''
              }
              transfers
                .filter((t) => transferMatchesQuery(t, searchQuery, storeNames))
                .slice(0, 20)
                .forEach((transfer) => {
                  results.push({
                    id: transfer.id,
                    type: 'transfers',
                    ...transferSearchSummary(transfer, storeNames),
                    icon: 'ArrowsRightLeftIcon',
                    url: transferSearchUrl(transfer.id),
                    metadata: { status: transfer.status },
                  })
                })
            } catch (error) {
              console.warn('[SearchStore] Transfers search skipped:', error)
            }
          }
        }

        // Sort results by relevance (exact matches first, then partial matches)
        results.sort((a, b) => {
          const aExact =
            a.title.toLowerCase() === searchQuery || a.subtitle.toLowerCase() === searchQuery
          const bExact =
            b.title.toLowerCase() === searchQuery || b.subtitle.toLowerCase() === searchQuery
          if (aExact && !bExact) return -1
          if (!aExact && bExact) return 1
          return a.title.localeCompare(b.title)
        })

        // The answer someone at the counter is waiting for goes first.
        const warranty = await warrantyCheck
        if (runId === searchRunId) {
          this.results = [...warranty, ...results]
        }
      } catch (error: any) {
        console.error('[SearchStore] Error performing search:', error)
      } finally {
        if (runId === searchRunId) {
          this.loading = false
        }
      }
    },

    // Save search
    async saveSearch(name: string) {
      const { isDemoModeActive } = await import('~/utils/demo-mode')
      if (isDemoModeActive()) {
        const { saveDemoSearch } = await import('~/utils/demo-bridge')
        const id = saveDemoSearch(name, this.query, this.filters)
        const entry: SavedSearch = {
          id,
          name: name.trim(),
          query: this.query,
          filters: { ...this.filters },
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: 'storvv-demo-user',
        }
        this.savedSearches.unshift(entry)
        return id
      }

      const db = useFirestore().getFirestoreInstance()
      if (!db) {
        throw new Error(CLOUD_UNAVAILABLE_MESSAGE)
      }

      const authStore = useAuthStore()
      if (!authStore.currentUser) {
        throw new Error('User must be authenticated')
      }

      const userStore = useUserStore()
      if (!userStore.userData) {
        await userStore.fetchUserData(authStore.currentUser.uid)
      }

      let userId = authStore.currentUser.uid

      // If the current user is staff, get the super admin UID
      if (userStore.userData?.role === 'staff') {
        try {
          const staffRef = collection(db, 'staff')
          const staffQuery = query(staffRef, where('authUid', '==', userId))
          const staffSnapshot = await getDocs(staffQuery)

          if (!staffSnapshot.empty && staffSnapshot.docs.length > 0) {
            const staffDoc = staffSnapshot.docs[0]
            if (staffDoc) {
              const staffData = staffDoc.data()
              if (staffData.createdBy) {
                userId = staffData.createdBy
              }
            }
          }
        } catch (error: any) {
          console.warn('[SearchStore] Could not fetch staff document:', error.message)
        }
      }

      try {
        const savedSearchesRef = collection(db, 'savedSearches')
        const newSearchRef = doc(savedSearchesRef)

        const savedSearch: Omit<SavedSearch, 'id'> = {
          name: name.trim(),
          query: this.query,
          filters: { ...this.filters },
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          createdBy: userId,
        }

        await setDoc(newSearchRef, savedSearch)

        // Add to local state
        this.savedSearches.push({
          id: newSearchRef.id,
          ...savedSearch,
          createdAt: new Date(),
          updatedAt: new Date(),
          createdBy: userId,
        })

        return newSearchRef.id
      } catch (error: any) {
        console.error('[SearchStore] Error saving search:', error)
        throw new Error(error.message || 'Failed to save search')
      }
    },

    // Load saved searches
    async loadSavedSearches() {
      const { isDemoModeActive } = await import('~/utils/demo-mode')
      if (isDemoModeActive()) {
        const { getDemoSavedSearches } = await import('~/utils/demo-bridge')
        this.savedSearches = getDemoSavedSearches()
        return
      }

      const db = useFirestore().getFirestoreInstance()
      if (!db) {
        return
      }

      const authStore = useAuthStore()
      if (!authStore.currentUser) {
        return
      }

      const userStore = useUserStore()
      if (!userStore.userData) {
        await userStore.fetchUserData(authStore.currentUser.uid)
      }

      let userId = authStore.currentUser.uid

      // If the current user is staff, get the super admin UID
      if (userStore.userData?.role === 'staff') {
        try {
          const staffRef = collection(db, 'staff')
          const staffQuery = query(staffRef, where('authUid', '==', userId))
          const staffSnapshot = await getDocs(staffQuery)

          if (!staffSnapshot.empty && staffSnapshot.docs.length > 0) {
            const staffDoc = staffSnapshot.docs[0]
            if (staffDoc) {
              const staffData = staffDoc.data()
              if (staffData.createdBy) {
                userId = staffData.createdBy
              }
            }
          }
        } catch (error: any) {
          console.warn('[SearchStore] Could not fetch staff document:', error.message)
        }
      }

      try {
        const savedSearchesRef = collection(db, 'savedSearches')
        let querySnapshot

        try {
          const q = query(
            savedSearchesRef,
            where('createdBy', '==', userId),
            orderBy('updatedAt', 'desc')
          )
          querySnapshot = await getDocs(q)
        } catch (orderByError: any) {
          // If orderBy fails (missing index), try without orderBy
          if (
            orderByError.code === 'failed-precondition' ||
            orderByError.message?.includes('index')
          ) {
            const q = query(savedSearchesRef, where('createdBy', '==', userId))
            querySnapshot = await getDocs(q)
          } else {
            throw orderByError
          }
        }
        const searches: SavedSearch[] = []

        querySnapshot.forEach((docSnapshot) => {
          const data = docSnapshot.data()
          if (data.createdBy === userId) {
            searches.push({
              id: docSnapshot.id,
              ...data,
              createdAt: data.createdAt?.toDate
                ? data.createdAt.toDate()
                : new Date(data.createdAt),
              updatedAt: data.updatedAt?.toDate
                ? data.updatedAt.toDate()
                : data.updatedAt
                ? new Date(data.updatedAt)
                : undefined,
            } as SavedSearch)
          }
        })

        this.savedSearches = searches
      } catch (error: any) {
        console.error('[SearchStore] Error loading saved searches:', error)
      }
    },

    // Load saved search
    async loadSavedSearch(searchId: string) {
      const savedSearch = this.savedSearches.find((s) => s.id === searchId)
      if (savedSearch) {
        this.query = savedSearch.query
        this.filters = { ...savedSearch.filters }
        await this.performSearch()
      }
    },

    // Delete saved search
    async deleteSavedSearch(searchId: string) {
      const { isDemoModeActive } = await import('~/utils/demo-mode')
      if (isDemoModeActive()) {
        const { deleteDemoSavedSearch } = await import('~/utils/demo-bridge')
        deleteDemoSavedSearch(searchId)
        this.savedSearches = this.savedSearches.filter((s) => s.id !== searchId)
        return
      }

      const db = useFirestore().getFirestoreInstance()
      if (!db) {
        throw new Error(CLOUD_UNAVAILABLE_MESSAGE)
      }

      try {
        await deleteDoc(doc(db, 'savedSearches', searchId))
        this.savedSearches = this.savedSearches.filter((s) => s.id !== searchId)
      } catch (error: any) {
        console.error('[SearchStore] Error deleting saved search:', error)
        throw new Error(error.message || 'Failed to delete saved search')
      }
    },

    // Open search modal
    openSearch() {
      this.isOpen = true
    },

    // Close search modal
    closeSearch() {
      this.isOpen = false
    },

    // Toggle search modal
    toggleSearch() {
      this.isOpen = !this.isOpen
    },
  },
})
