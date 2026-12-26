import { defineStore } from 'pinia'
import { assertPlanWritable } from '~/utils/plan-view-only'
import { CLOUD_UNAVAILABLE_MESSAGE } from '~/utils/cloud-user-messages'
import {
  doc,
  setDoc,
  getDoc,
  getDocs,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  serverTimestamp,
  deleteField,
  writeBatch,
  getCountFromServer,
  type Firestore,
  type QueryConstraint,
  type QueryDocumentSnapshot,
} from 'firebase/firestore'

/**
 * Folder item lists: prefer limit + startAfter via fetchItemsPage (see utils/inventory-items-firestore.ts).
 * Pinia holds one page at a time per folder; full lists use fetchItemsAllChunked (cached, not kept in state).
 */
import { useFirestore } from '~/composables/useFirestore'
import {
  planHasFeature,
  resolveEffectiveSubscriptionPlan,
  resolvePlanTerms,
} from '~/types/subscription'
import { useAuthStore } from './auth'
import { useUserStore } from './user'
import { useStaffStore } from './staff'
import { getCurrentStoreId } from '~/composables/useCurrentStore'
import {
  getInventoryFoldersCollection,
  getInventoryFolderDocument,
  getInventoryItemsCollection,
  getInventoryItemDocument,
  getQueryUserId,
  getSellerLoanOutDocument,
  getStockRemovalsCollection,
} from '~/composables/useFirestorePaths'
import { logActivity, getCurrentUserDisplayName } from '~/composables/useActivityLog'
import {
  duplicateSerialExistsViaApi,
  resolveSerialProductLine,
} from '~/utils/inventory-serial-validation'
import {
  INVENTORY_FIRESTORE_PAGE_SIZE,
  INVENTORY_FIRESTORE_ALL_CHUNK_SIZE,
  getInventoryItemsPage,
  fetchAllInventoryItemsChunked,
  clearInventoryItemQueryCaches,
  currentInventoryVersion,
  invalidateFolderItemCaches,
  noteInventoryChanged,
  docToInventoryItem,
} from '~/utils/inventory-items-firestore'
import type { CountReductionWhy, DeleteWhy } from '~/types/stock-removals'
import { countReductionRecord } from '~/utils/stock-removal-records'
import { resolveBulkStockFieldAndValue } from '~/utils/inventory-bulk-quantity'
import {
  computeFolderAvailabilityStats,
  computeFolderTotalValue,
  type FolderAvailabilityStats,
} from '~/utils/inventory-folder-availability'
import {
  computeFolderGrossProfitOnHand,
  folderTracksProfit,
  sumFolderGrossProfitOnHand,
  type FolderProfitStats,
} from '~/utils/inventory-folder-profit'
import {
  normalizeEntityName,
  normalizeFolderTemplate,
  normalizeInventoryItemNamedFields,
} from '~/utils/capitalize-text'
import {
  INVENTORY_STATS_TTL_MS,
  isStoreFetchStampFresh,
  isStoreListFetchFresh,
  type StoreFetchStamp,
} from '~/utils/store-data-cache'
import { itemChanges, itemEditDetails, itemSnapshotFacts } from '~/utils/inventory-activity'

/** Keep folderProfitStats in sync when track profit is toggled or folder totals change. */
function syncFolderProfitStatsEntry(
  state: {
    folders: InventoryFolder[]
    items: Record<string, InventoryItem[]>
    folderProfitStats: Record<string, FolderProfitStats>
  },
  folderId: string
): Record<string, FolderProfitStats> {
  const folder = state.folders.find((f) => f.id === folderId)
  if (!folder) return state.folderProfitStats

  const next = { ...state.folderProfitStats }
  const stats = computeFolderGrossProfitOnHand(state.items[folderId] ?? [], folder)
  if (stats) {
    next[folderId] = stats
  } else {
    delete next[folderId]
  }
  return next
}

/** Firestore rejects `undefined` field values on set()/batch writes. */
function stripUndefinedFirestoreValues<T extends Record<string, unknown>>(data: T): T {
  const out = { ...data }
  for (const key of Object.keys(out)) {
    if (out[key] === undefined) delete out[key]
  }
  return out as T
}

/** Remove undefined recursively (Firestore disallows nested undefined). */
function stripUndefinedDeep(value: unknown): unknown {
  if (value === undefined) return undefined
  if (value === null || value instanceof Date || typeof value !== 'object') {
    return value
  }
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)).filter((item) => item !== undefined)
  }
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (v === undefined) continue
    const nv = stripUndefinedDeep(v)
    if (nv === undefined) continue
    out[k] = nv
  }
  return out
}

function clonePlain<T>(value: T): T {
  if (import.meta.server) {
    return JSON.parse(JSON.stringify(value)) as T
  }
  if (typeof structuredClone === 'function') {
    return structuredClone(value)
  }
  return JSON.parse(JSON.stringify(value)) as T
}

import {
  expandFolderTemplatesToCopy,
  folderHasChildren,
  getLeafFolders,
  normalizeParentId,
  partitionFoldersForCopy,
  validateFolderParentId,
} from '~/utils/inventory-folder-tree'
import { getPermissionAction, resolveStaffPermissions } from '~/utils/staff-permissions'
import { canStaffAccessCategory, splitCategoriesByAccess } from '~/utils/category-access'

function mapFirestoreDocToInventoryFolder(
  snapshot: QueryDocumentSnapshot,
  fallbackUserId: string
): InventoryFolder {
  const data = snapshot.data()
  return {
    id: snapshot.id,
    name: data.name || '',
    description: data.description || '',
    type: data.type || '',
    color: data.color || '#3B82F6',
    hasSerialNumbers: data.hasSerialNumbers || false,
    template: data.template || undefined,
    itemCount: data.itemCount || 0,
    totalValue: data.totalValue || 0,
    lowStockCount: data.lowStockCount || 0,
    storeId: data.storeId || '',
    createdAt: data.createdAt?.toDate
      ? data.createdAt.toDate()
      : new Date(data.createdAt) || new Date(),
    updatedAt: data.updatedAt?.toDate
      ? data.updatedAt.toDate()
      : new Date(data.updatedAt) || undefined,
    createdBy: data.createdBy || fallbackUserId,
    allowedDepartments: data.allowedDepartments || undefined,
    allowedStaff: Array.isArray(data.allowedStaff) ? data.allowedStaff : undefined,
    trackProfit: data.trackProfit === true,
    parentId: normalizeParentId(data.parentId as string | null | undefined),
    usesSubcategories: data.usesSubcategories === true,
  } as InventoryFolder
}

export interface DuplicateFolderTemplatesBetweenStoresResult {
  /** New folder documents committed on target store */
  createdCount: number
  /** Skipped due to duplicate name when onExistingName is 'skip' */
  skippedCount: number
}

const inventoryItemsPageInflight = new Map<string, Promise<InventoryItem[]>>()
const inventoryItemsAllInflight = new Map<string, Promise<InventoryItem[]>>()
/** Coalesce duplicate createFolder calls (e.g. iOS double-tap / submit+click). */
let createFolderInflight: { key: string; promise: Promise<string> } | null = null
let fetchFoldersInflight: { key: string; promise: Promise<void> } | null = null
let foldersFetchStamp: StoreFetchStamp | null = null
let availabilityStatsInflight: Promise<Record<string, InventoryItem[]>> | null = null
let availabilityStatsStamp: (StoreFetchStamp & { version: number }) | null = null

/**
 * Staff product reads must filter on one category at a time: Firestore rules only check
 * category access for queries scoped by `folderId ==`, and refuse store-wide member queries.
 */
async function getItemDocsPerFolder(
  itemsRef: ReturnType<typeof getInventoryItemsCollection>,
  folderIds: string[],
  constraints: QueryConstraint[] = []
): Promise<QueryDocumentSnapshot[]> {
  const CONCURRENCY = 8
  const docs: QueryDocumentSnapshot[] = []
  for (let i = 0; i < folderIds.length; i += CONCURRENCY) {
    const snaps = await Promise.all(
      folderIds
        .slice(i, i + CONCURRENCY)
        .map((folderId) =>
          getDocs(query(itemsRef, where('folderId', '==', folderId), ...constraints))
        )
    )
    for (const snap of snaps) docs.push(...snap.docs)
  }
  return docs
}

export function resetInventoryFetchStamps(): void {
  foldersFetchStamp = null
  availabilityStatsStamp = null
  availabilityStatsInflight = null
}

export interface TemplateField {
  id: string
  name: string
  label: string
  type: 'text' | 'number' | 'date' | 'select' | 'boolean' | 'currency'
  required: boolean
  /** No two products may share this value (e.g. engine number, chassis number, IMEI). */
  unique?: boolean
  options?: string[]
  placeholder?: string
}

export interface Template {
  id: string
  name: string
  description: string
  fields: TemplateField[]
  category?: string
}

export interface InventoryFolder {
  id: string
  name: string
  description: string
  type?: string
  color: string
  hasSerialNumbers: boolean
  template?: Template
  itemCount: number
  totalValue: number
  lowStockCount: number
  storeId: string // Store this folder belongs to
  createdAt: Date | any
  updatedAt?: Date | any
  createdBy: string
  allowedDepartments?: string[] // Array of department IDs that have access to this folder
  /** Auth UIDs let in on top of `allowedDepartments`. Ignored while no department is picked. */
  allowedStaff?: string[]
  /** When true, category tracks cost price and gross profit (super admin only). */
  trackProfit?: boolean
  /** Top-level categories omit this; subcategories point to their parent folder. */
  parentId?: string | null
  /** When true on a top-level category, products live in subcategories instead of directly here. */
  usesSubcategories?: boolean
}

export interface InventoryItem {
  id: string
  folderId: string
  storeId: string // Store this item belongs to
  [key: string]: any // Dynamic fields based on template
  dateIn?: Date | string // Date when item was added (from createdAt)
  dateOut?: Date | string // Date when item was sold (from receipt generation)
  /** Set while a balance-due receipt holds this unit; cleared when paid in full or order cancelled. */
  pendingSaleReceiptId?: string
  pendingSaleAt?: Date | string
  /** Set by the server while a customer-returned unit waits for inspection: it can't be sold. */
  inspectionHoldId?: string
  /** Set by the server when the unit came back from a supplier return (repaired or replaced). */
  returnedFromSupplier?: {
    returnId: string
    supplierName: string
    outcome: 'repaired' | 'replacement'
    at: unknown
  }
  swapIn?: boolean // Indicates if this item was swapped in by a customer
  swapInReceiptId?: string // Receipt ID associated with this swap-in
  /** Standalone buyback from a customer (store paid cash/credit for the unit). */
  buyback?: boolean
  buybackId?: string
  buybackPrice?: number
  /** Store acquisition cost (COGS basis). Auto-set for buybacks; editable on all items. */
  unitCost?: number
  // Discount fields
  discountPercentage?: number // Percentage discount (e.g., 10 for 10%)
  discountAmount?: number // Fixed discount amount
  originalPrice?: number // Original price before discount
  discountedPrice?: number // Price after discount
  createdAt: Date | any
  updatedAt?: Date | any
  createdBy: string
  /** Set on items that arrived by transfer: who accepted them at this branch. */
  receivedBy?: string
  receivedByName?: string
  /** Transfer that brought this item in, and the sending branch's entry date. */
  transferId?: string
  originalDateIn?: unknown
  /** Set by the server on a sold serial unit: what it sold for, on which receipt. */
  soldPrice?: number
  soldReceiptId?: string
  /** Only when the price was changed at checkout: the Unit Price then, and who changed it. */
  listPriceAtSale?: number
  priceChangedBy?: string
  priceChangedByName?: string
}

/** Written by the server on sale or transfer; never sent back from an edit form. */
export const SERVER_SALE_AND_TRANSFER_FIELDS = [
  'inspectionHoldId',
  'returnedFromSupplier',
  'soldPrice',
  'soldReceiptId',
  'listPriceAtSale',
  'priceChangedBy',
  'priceChangedByName',
  'receivedBy',
  'receivedByName',
  'transferId',
  'originalDateIn',
] as const

export const useInventoryStore = defineStore('inventory', {
  state: () => ({
    folders: [] as InventoryFolder[],
    /**
     * Staff only: categories in this store their department (or the owner's named list) does not
     * include. Shown greyed on the categories page and counted in its totals; kept out of
     * `folders` so pickers, search and quick sale never offer them.
     */
    lockedFolders: [] as InventoryFolder[],
    /** Current Firestore page only per folder (limit + startAfter). */
    items: {} as Record<string, InventoryItem[]>,
    itemsPagination: {} as Record<string, { page: number; pageSize: number; total: number }>,
    /** false when items[] is only a page / partial relative to folder aggregates. */
    itemsLoadedFully: {} as Record<string, boolean>,
    selectedItemId: null as string | null,
    loading: false,
    itemsLoading: {} as Record<string, boolean>, // Keyed by folderId
    /** Per-folder unit breakdown for category cards (available / sold / on loan). */
    folderAvailabilityStats: {} as Record<string, FolderAvailabilityStats>,
    folderProfitStats: {} as Record<string, FolderProfitStats>,
    availabilityStatsLoading: false,
    error: null as string | null,
  }),

  getters: {
    totalFolders: (state) => state.folders.length,
    totalItems: (state) => state.folders.reduce((sum, folder) => sum + folder.itemCount, 0),
    totalValue: (state) => state.folders.reduce((sum, folder) => sum + folder.totalValue, 0),
    totalGrossProfitOnHand: (state) => sumFolderGrossProfitOnHand(state.folderProfitStats),
    lowStockFolders: (state) => state.folders.filter((folder) => folder.lowStockCount > 0),
    getFolderProfitStats: (state) => (folderId: string) => state.folderProfitStats[folderId],
    getFolderById: (state) => (id: string) => state.folders.find((f) => f.id === id),
    getFolderAvailabilityStats: (state) => (folderId: string) =>
      state.folderAvailabilityStats[folderId],
    leafFolders: (state) => getLeafFolders(state.folders),
  },

  actions: {
    // Get all inventory folders
    async fetchFolders(options?: { force?: boolean }) {
      const { isDemoModeActive } = await import('~/utils/demo-mode')
      if (isDemoModeActive()) {
        const { syncDemoToPinia } = await import('~/utils/demo-bridge')
        this.loading = true
        await syncDemoToPinia()
        this.loading = false
        return
      }

      const storeIdForKey = (await getCurrentStoreId()) ?? ''
      if (options?.force) {
        fetchFoldersInflight = null
        foldersFetchStamp = null
      } else if (isStoreFetchStampFresh(foldersFetchStamp, storeIdForKey, options?.force)) {
        return
      } else if (fetchFoldersInflight?.key === storeIdForKey) {
        return fetchFoldersInflight.promise
      }

      const run = (async () => {
        if (this.folders.length === 0) {
          this.loading = true
        }
        this.error = null

        const db = useFirestore().getFirestoreInstance()
        if (!db) {
          this.error = CLOUD_UNAVAILABLE_MESSAGE
          this.loading = false
          return
        }

        const authStore = useAuthStore()
        if (!authStore.currentUser) {
          this.error = 'User must be authenticated'
          this.loading = false
          return
        }

        // Check if user is staff to determine which folders to show
        const userStore = useUserStore()
        if (!userStore.userData) {
          await userStore.fetchUserData(authStore.currentUser.uid)
        }

        // Use getQueryUserId to get the correct userId (superadmin's UID for staff)
        const userId = await getQueryUserId()
        if (!userId) {
          this.error = 'User ID not available'
          this.loading = false
          return
        }

        // Get current store ID to filter folders
        const currentStoreId = await getCurrentStoreId()

        if (!currentStoreId) {
          this.error = 'No store selected. Please select a store first.'
          this.loading = false
          return
        }

        // console.log('[InventoryStore] fetchFolders - userId:', userId, 'currentStoreId:', currentStoreId, 'isStaff:', userStore.userData?.role === 'staff')

        // Get staff departmentId if user is staff
        let staffDepartmentId: string | undefined
        if (userStore.userData?.role === 'staff') {
          try {
            const { useStaffStore } = await import('./staff')
            const staffStore = useStaffStore()
            const staffMember = await staffStore.fetchCurrentStaffMember()
            staffDepartmentId = staffMember?.departmentId
            // console.log('[InventoryStore] Staff departmentId:', staffDepartmentId)
          } catch (e) {
            console.warn('[InventoryStore] Could not fetch staff member:', e)
          }
        }

        try {
          // Use hierarchical path: users/{userId}/stores/{storeId}/inventoryFolders
          const foldersRef = getInventoryFoldersCollection(db, userId, currentStoreId)
          let querySnapshot

          try {
            // Every category in the store, whoever created it (staff-made ones carry their own UID).
            querySnapshot = await getDocs(query(foldersRef, orderBy('createdAt', 'desc')))
          } catch (orderByError: any) {
            // If orderBy fails (missing index), try without orderBy
            if (
              orderByError.code === 'failed-precondition' ||
              orderByError.message?.includes('index')
            ) {
              querySnapshot = await getDocs(query(foldersRef))
            } else {
              throw orderByError
            }
          }

          const allFolders = querySnapshot.docs
          // console.log('[InventoryStore] Found', allFolders.length, 'folders in store (userId:', userId, 'storeId:', currentStoreId, 'isStaff:', userStore.userData?.role === 'staff' + ')')

          let folders = allFolders.map((doc) => mapFirestoreDocToInventoryFolder(doc, userId))
          let lockedFolders: InventoryFolder[] = []

          // Staff without a department only get categories open to everyone.
          if (userStore.userData?.role === 'staff') {
            const split = splitCategoriesByAccess(folders, {
              departmentId: staffDepartmentId,
              authUid: authStore.currentUser.uid,
            })
            folders = split.accessible
            lockedFolders = split.locked
          }

          const storeIdNow = await getCurrentStoreId()
          if (storeIdNow !== currentStoreId) {
            this.loading = false
            return
          }

          this.folders = folders
          this.lockedFolders = lockedFolders

          // Sort by createdAt if orderBy failed
          this.folders.sort((a, b) => {
            const dateA = a.createdAt instanceof Date ? a.createdAt : new Date(a.createdAt)
            const dateB = b.createdAt instanceof Date ? b.createdAt : new Date(b.createdAt)
            return dateB.getTime() - dateA.getTime()
          })

          foldersFetchStamp = { storeId: currentStoreId, fetchedAt: Date.now() }
          this.loading = false
        } catch (error: any) {
          console.error('Error fetching inventory folders:', error)
          this.error = error.message || 'Failed to fetch inventory folders'
          this.loading = false
          throw new Error(error.message || 'Failed to fetch inventory folders')
        }
      })()

      fetchFoldersInflight = {
        key: storeIdForKey,
        promise: run.finally(() => {
          if (fetchFoldersInflight?.promise === run) {
            fetchFoldersInflight = null
          }
        }),
      }
      return fetchFoldersInflight.promise
    },

    /** Scan store inventory items and compute available / sold / on-loan units per category. */
    async fetchFolderAvailabilityStats(options?: {
      force?: boolean
    }): Promise<Record<string, InventoryItem[]>> {
      if (this.folders.length === 0) {
        this.folderAvailabilityStats = {}
        this.folderProfitStats = {}
        return {}
      }

      const storeId = (await getCurrentStoreId()) ?? ''
      const hasStats = Object.keys(this.folderAvailabilityStats).length > 0

      if (
        availabilityStatsStamp?.version === currentInventoryVersion() &&
        isStoreListFetchFresh(
          availabilityStatsStamp,
          storeId,
          hasStats,
          options?.force,
          INVENTORY_STATS_TTL_MS
        )
      ) {
        const grouped: Record<string, InventoryItem[]> = {}
        for (const folder of this.folders) {
          grouped[folder.id] = this.items[folder.id] ?? []
        }
        return grouped
      }

      if (options?.force) {
        availabilityStatsInflight = null
        availabilityStatsStamp = null
      } else if (availabilityStatsInflight) {
        return availabilityStatsInflight
      }

      const run = (async (): Promise<Record<string, InventoryItem[]>> => {
        const { isDemoModeActive } = await import('~/utils/demo-mode')
        if (isDemoModeActive()) {
          this.availabilityStatsLoading = true
          try {
            const next: Record<string, FolderAvailabilityStats> = {}
            const profitNext: Record<string, FolderProfitStats> = {}
            const grouped: Record<string, InventoryItem[]> = {}

            for (const folder of this.folders) {
              const items = this.items[folder.id] ?? []
              grouped[folder.id] = items
              next[folder.id] = computeFolderAvailabilityStats(items, folder)
              const totalValue = computeFolderTotalValue(items, folder)
              if (folderTracksProfit(folder)) {
                profitNext[folder.id] = computeFolderGrossProfitOnHand(items, folder) ?? {
                  grossProfitOnHand: 0,
                  unitsWithCost: 0,
                }
              }
              const folderIndex = this.folders.findIndex((f) => f.id === folder.id)
              if (folderIndex > -1 && this.folders[folderIndex]) {
                this.folders[folderIndex].totalValue = totalValue
              }
            }

            this.folderAvailabilityStats = { ...next }
            this.folderProfitStats = { ...profitNext }
            return grouped
          } finally {
            this.availabilityStatsLoading = false
          }
        }

        const authStore = useAuthStore()
        if (!authStore.currentUser) return {}

        this.availabilityStatsLoading = true
        try {
          // Stamp with the version from before the read, so a change made mid-read still counts
          const version = currentInventoryVersion()
          const ctx = await this._prepareStoreInventoryItemsContext()
          const itemDocs = ctx.isStaff
            ? await getItemDocsPerFolder(
                ctx.itemsRef,
                this.folders.map((folder) => folder.id)
              )
            : (await getDocs(query(ctx.itemsRef))).docs
          const itemsByFolder = new Map<string, InventoryItem[]>()

          for (const docSnap of itemDocs) {
            const data = docSnap.data()
            const folderId = String(data.folderId || '')
            if (!folderId) continue
            const item = docToInventoryItem(docSnap, folderId, ctx.queryUserId)
            const list = itemsByFolder.get(folderId) ?? []
            list.push(item)
            itemsByFolder.set(folderId, list)
          }

          const next: Record<string, FolderAvailabilityStats> = {}
          const profitNext: Record<string, FolderProfitStats> = {}
          for (const folder of this.folders) {
            const queried = itemsByFolder.get(folder.id) ?? []
            const cached = this.items[folder.id] ?? []
            const items =
              queried.length >= cached.length ? queried : cached.length ? cached : queried
            next[folder.id] = computeFolderAvailabilityStats(items, folder)
            const totalValue = computeFolderTotalValue(items, folder)
            if (folderTracksProfit(folder)) {
              profitNext[folder.id] = computeFolderGrossProfitOnHand(items, folder) ?? {
                grossProfitOnHand: 0,
                unitsWithCost: 0,
              }
            }
            const folderIndex = this.folders.findIndex((f) => f.id === folder.id)
            if (folderIndex > -1 && this.folders[folderIndex]) {
              this.folders[folderIndex].totalValue = totalValue
            }
          }
          this.folderAvailabilityStats = { ...next }
          this.folderProfitStats = { ...profitNext }

          const grouped: Record<string, InventoryItem[]> = {}
          for (const folder of this.folders) {
            grouped[folder.id] = itemsByFolder.get(folder.id) ?? []
          }
          if (storeId) {
            availabilityStatsStamp = {
              storeId,
              fetchedAt: Date.now(),
              version,
            }
          }
          return grouped
        } catch (error: unknown) {
          const message = error instanceof Error ? error.message : String(error)
          console.warn('[InventoryStore] fetchFolderAvailabilityStats failed:', message)
          return {}
        } finally {
          this.availabilityStatsLoading = false
        }
      })()

      // Compare against the tracked promise itself, or the slot never clears and every later
      // call gets this finished run back
      const tracked = run.finally(() => {
        if (availabilityStatsInflight === tracked) {
          availabilityStatsInflight = null
        }
      })
      availabilityStatsInflight = tracked
      return tracked
    },

    /** Recompute and cache available stock value for one category (all items in folder). */
    async recomputeFolderTotalValue(folderId: string): Promise<number> {
      const folder = this.getFolderById(folderId)
      if (!folder) return 0

      let items: InventoryItem[] = []
      try {
        items = await this.fetchItemsAllChunked(folderId)
      } catch {
        items = this.items[folderId] ?? []
      }

      const totalValue = computeFolderTotalValue(items, folder)
      const index = this.folders.findIndex((f) => f.id === folderId)
      if (index > -1 && this.folders[index]) {
        this.folders[index].totalValue = totalValue
      }

      const userStore = useUserStore()
      if (userStore.userData?.role === 'superAdmin') {
        try {
          const db = useFirestore().getFirestoreInstance()
          const userId = await getQueryUserId()
          const storeId = await getCurrentStoreId()
          if (db && userId && storeId) {
            const folderRef = getInventoryFolderDocument(db, userId, storeId, folderId)
            await updateDoc(folderRef, {
              totalValue,
              updatedAt: serverTimestamp(),
            })
          }
        } catch (error: unknown) {
          const err = error as { code?: string }
          if (err?.code !== 'permission-denied') {
            console.warn('[InventoryStore] recomputeFolderTotalValue persist failed:', error)
          }
        }
      }

      return totalValue
    },

    /**
     * Load every inventory item in the current branch, grouped by category.
     * Used for Excel export - scans the whole store collection (no createdBy filter for owners).
     */
    async fetchAllItemsByFolderForExport(): Promise<Record<string, InventoryItem[]>> {
      if (this.folders.length === 0) {
        await this.fetchFolders()
      }

      const { isDemoModeActive } = await import('~/utils/demo-mode')
      if (isDemoModeActive()) {
        const grouped: Record<string, InventoryItem[]> = {}
        for (const folder of this.folders) {
          grouped[folder.id] = await this.fetchItemsAllChunked(folder.id, { force: true })
        }
        return grouped
      }

      const ctx = await this._prepareStoreInventoryItemsContext()
      const itemDocs = ctx.isStaff
        ? await getItemDocsPerFolder(
            ctx.itemsRef,
            this.folders.map((folder) => folder.id)
          )
        : (await getDocs(query(ctx.itemsRef))).docs
      const grouped: Record<string, InventoryItem[]> = {}

      for (const folder of this.folders) {
        grouped[folder.id] = []
      }

      for (const docSnap of itemDocs) {
        const data = docSnap.data()
        const folderId = String(data.folderId || '')
        if (!folderId || !(folderId in grouped)) continue
        const item = docToInventoryItem(docSnap, folderId, ctx.queryUserId)
        grouped[folderId].push(item)
      }

      for (const folderId of Object.keys(grouped)) {
        grouped[folderId].sort((a, b) => {
          const dateA = a.createdAt instanceof Date ? a.createdAt : new Date(a.createdAt)
          const dateB = b.createdAt instanceof Date ? b.createdAt : new Date(b.createdAt)
          return dateB.getTime() - dateA.getTime()
        })
      }

      return grouped
    },

    /**
     * Every swap-in (trade-in) item in the categories this user can see, newest first.
     * Owners run one query; staff query per category, as their rules require.
     */
    async fetchSwapInItems(): Promise<InventoryItem[]> {
      if (this.folders.length === 0) {
        await this.fetchFolders()
      }
      const folderIds = new Set(this.folders.map((folder) => folder.id))
      let items: InventoryItem[] = []

      const { isDemoModeActive } = await import('~/utils/demo-mode')
      if (isDemoModeActive()) {
        for (const folderId of folderIds) {
          const list = await this.fetchItemsAllChunked(folderId, { force: true })
          items.push(...list.filter((item) => item.swapIn === true))
        }
      } else {
        const ctx = await this._prepareStoreInventoryItemsContext()
        const swapInOnly = where('swapIn', '==', true)
        const itemDocs = ctx.isStaff
          ? await getItemDocsPerFolder(ctx.itemsRef, [...folderIds], [swapInOnly])
          : (await getDocs(query(ctx.itemsRef, swapInOnly))).docs
        items = itemDocs
          .map((docSnap) => {
            const folderId = String(docSnap.data().folderId || '')
            return folderIds.has(folderId)
              ? docToInventoryItem(docSnap, folderId, ctx.queryUserId)
              : null
          })
          .filter((item): item is InventoryItem => item !== null)
      }

      const time = (item: InventoryItem) => {
        const value = item.dateIn ?? item.createdAt
        const date = value instanceof Date ? value : new Date(value as string)
        return Number.isFinite(date.getTime()) ? date.getTime() : 0
      }
      return items.sort((a, b) => time(b) - time(a))
    },

    /**
     * Load folder definitions for a branch without overwriting Pinia `folders`.
     * Owner or branch admin. Lists every document under `users/{owner}/stores/{storeId}/inventoryFolders`
     * (same store subcollection shown in Inventory for that branch). No `createdBy` filter so older
     * folders missing that field, or synced/migrated folders, still appear for copying.
     */
    async fetchFolderTemplatesForStore(storeId: string): Promise<InventoryFolder[]> {
      const { isDemoModeActive } = await import('~/utils/demo-mode')
      if (isDemoModeActive()) {
        const { getDemoFolderTemplatesForStore } = await import('~/utils/demo-bridge')
        return getDemoFolderTemplatesForStore(storeId)
      }

      const db = useFirestore().getFirestoreInstance()
      if (!db) throw new Error(CLOUD_UNAVAILABLE_MESSAGE)
      const authStore = useAuthStore()
      if (!authStore.currentUser) throw new Error('You must be signed in.')
      const userStore = useUserStore()
      if (!userStore.userData) {
        await userStore.fetchUserData(authStore.currentUser.uid)
      }
      const { usePermissions } = await import('~/composables/usePermissions')
      const { isAdmin, can } = usePermissions()
      const isOwner = userStore.userData?.role === 'superAdmin'
      if (!isOwner && !(isAdmin.value && can('multiStoreSync', 'view'))) {
        throw new Error(
          'Only the store owner or a branch admin can load categories across branches.'
        )
      }
      const plan = resolveEffectiveSubscriptionPlan(userStore.userData)
      if (!planHasFeature(plan, 'multi_store_sync', resolvePlanTerms(userStore.userData))) {
        throw new Error('Loading categories for another branch needs the Storvv Enterprise plan.')
      }
      const ownerUid = (await getQueryUserId()) ?? authStore.currentUser.uid
      const foldersRef = getInventoryFoldersCollection(db, ownerUid, storeId)
      let qs
      try {
        qs = await getDocs(query(foldersRef, orderBy('createdAt', 'desc')))
      } catch (e: any) {
        if (e?.code === 'failed-precondition' || e?.message?.includes('index')) {
          qs = await getDocs(query(foldersRef))
        } else {
          throw e
        }
      }
      const list = qs.docs.map((d) => mapFirestoreDocToInventoryFolder(d, ownerUid))
      list.sort((a, b) => {
        const dateA = a.createdAt instanceof Date ? a.createdAt : new Date(a.createdAt)
        const dateB = b.createdAt instanceof Date ? b.createdAt : new Date(b.createdAt)
        return dateB.getTime() - dateA.getTime()
      })
      return list
    },

    /**
     * Copy folder templates (name, template fields, inventory settings) from one branch into another.
     * Does not copy inventory items or department ACLs (`allowedDepartments` is cleared; IDs differ per branch).
     */
    async duplicateFolderTemplatesBetweenStores(
      sourceStoreId: string,
      targetStoreId: string,
      options?: {
        onExistingName?: 'skip' | 'suffix'
        folderIds?: string[]
        includeSubfolders?: boolean
      }
    ): Promise<DuplicateFolderTemplatesBetweenStoresResult> {
      const onExistingName = options?.onExistingName ?? 'skip'
      const includeSubfolders = options?.includeSubfolders ?? false
      if (sourceStoreId === targetStoreId) {
        throw new Error('Choose a branch other than the current one.')
      }

      const { isDemoModeActive } = await import('~/utils/demo-mode')
      if (isDemoModeActive()) {
        if (options?.folderIds === undefined || options.folderIds.length === 0) {
          throw new Error('Select at least one folder to copy.')
        }
        const { applyDemoDuplicateFolderTemplatesBetweenStores } = await import(
          '~/utils/demo-bridge'
        )
        return applyDemoDuplicateFolderTemplatesBetweenStores(sourceStoreId, targetStoreId, {
          folderIds: options.folderIds,
          includeSubfolders,
          onExistingName: options?.onExistingName,
        })
      }

      const db = useFirestore().getFirestoreInstance()
      if (!db) throw new Error(CLOUD_UNAVAILABLE_MESSAGE)
      const authStore = useAuthStore()
      if (!authStore.currentUser) throw new Error('You must be signed in.')
      const userStore = useUserStore()
      if (!userStore.userData) {
        await userStore.fetchUserData(authStore.currentUser.uid)
      }
      if (userStore.userData?.role !== 'superAdmin') {
        throw new Error('Only super admins can copy folder templates between branches.')
      }
      const plan = resolveEffectiveSubscriptionPlan(userStore.userData)
      if (plan !== 'storvv_enterprise') {
        throw new Error(
          'Copying folder templates between branches is available on the Storvv Enterprise plan.'
        )
      }

      const ownerUid = (await getQueryUserId()) ?? authStore.currentUser.uid

      const [sourceFolders, targetFolders] = await Promise.all([
        this.fetchFolderTemplatesForStore(sourceStoreId),
        this.fetchFolderTemplatesForStore(targetStoreId),
      ])

      let foldersToCopy = sourceFolders
      if (options?.folderIds !== undefined) {
        const requestedUnique = [...new Set(options.folderIds.filter(Boolean))]
        if (requestedUnique.length === 0) {
          throw new Error('Select at least one folder to copy.')
        }
        const missing = requestedUnique.filter((id) => !sourceFolders.some((f) => f.id === id))
        if (missing.length > 0) {
          throw new Error(
            'Some selected folders are no longer on the source branch. Refresh the list and try again.'
          )
        }
        foldersToCopy = expandFolderTemplatesToCopy(
          sourceFolders,
          requestedUnique,
          includeSubfolders
        )
        if (foldersToCopy.length === 0) {
          throw new Error('Select at least one folder to copy.')
        }
      }

      const existingNamesLower = new Set(
        targetFolders.map((f) => f.name.trim().toLowerCase()).filter(Boolean)
      )

      const foldersRefTarget = getInventoryFoldersCollection(db, ownerUid, targetStoreId)

      /** Next unused display name starting from base (handles repeated collisions). */
      const takeUniqueName = (baseRaw: string) => {
        const base = (baseRaw || '').trim() || 'Folder'
        let name = base
        let n = 0
        while (existingNamesLower.has(name.toLowerCase())) {
          n += 1
          name = n === 1 ? `${base} (copy)` : `${base} (copy ${n})`
        }
        existingNamesLower.add(name.toLowerCase())
        return name
      }

      let skippedCount = 0
      const payloads: Array<{ ref: ReturnType<typeof doc>; data: Record<string, unknown> }> = []
      const sourceIdToTargetId = new Map<string, string>()

      const queueFolderCopy = (src: InventoryFolder, parentId: string | null) => {
        const candidate = (src.name || '').trim() || 'Folder'
        const candLower = candidate.toLowerCase()
        let finalName = candidate

        if (existingNamesLower.has(candLower)) {
          if (onExistingName === 'skip') {
            skippedCount += 1
            return
          }
          finalName = takeUniqueName(candidate)
        } else {
          existingNamesLower.add(candLower)
        }

        const tpl = src.template ? stripUndefinedDeep(clonePlain(src.template)) : undefined

        const basePayload: Record<string, unknown> = {
          name: finalName,
          description: src.description ?? '',
          type: src.type ?? '',
          color: src.color ?? '#3B82F6',
          hasSerialNumbers: src.hasSerialNumbers ?? false,
          storeId: targetStoreId,
          itemCount: 0,
          totalValue: 0,
          lowStockCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          createdBy: ownerUid,
          allowedDepartments: [],
        }
        if (src.usesSubcategories === true && !parentId) {
          basePayload.usesSubcategories = true
        }
        if (parentId) {
          basePayload.parentId = parentId
        }
        if (tpl !== undefined) {
          basePayload.template = tpl
        }

        const ref = doc(foldersRefTarget)
        sourceIdToTargetId.set(src.id, ref.id)
        payloads.push({
          ref,
          data: stripUndefinedFirestoreValues(basePayload),
        })
      }

      const { roots, children } = partitionFoldersForCopy(foldersToCopy)
      for (const src of roots) {
        queueFolderCopy(src, null)
      }
      for (const src of children) {
        const parentSourceId = normalizeParentId(src.parentId)
        if (!parentSourceId) {
          queueFolderCopy(src, null)
          continue
        }
        const targetParentId = sourceIdToTargetId.get(parentSourceId)
        if (!targetParentId) {
          skippedCount += 1
          continue
        }
        queueFolderCopy(src, targetParentId)
      }

      if (payloads.length === 0) {
        return { createdCount: 0, skippedCount }
      }

      const batchSize = 400
      for (let i = 0; i < payloads.length; i += batchSize) {
        const batch = writeBatch(db)
        for (const chunk of payloads.slice(i, i + batchSize)) {
          batch.set(chunk.ref, chunk.data)
        }
        await batch.commit()
      }

      const createdCount = payloads.length
      const resolvedTarget = await getCurrentStoreId()
      if (resolvedTarget === targetStoreId) {
        await this.fetchFolders({ force: true })
        await this.fetchFolderAvailabilityStats({ force: true })
      }

      if (createdCount > 0) {
        const userDisplayNameForLog = await getCurrentUserDisplayName().catch(() => 'Unknown')
        await logActivity({
          action: 'created',
          entityType: 'folder',
          entityId: targetStoreId,
          entityName: `Copied ${createdCount} folder template(s) from another branch (${skippedCount} skipped)`,
          storeId: targetStoreId,
          userId: ownerUid,
          userDisplayName: userDisplayNameForLog,
        }).catch((e) => console.warn('[inventory] Activity log write failed:', e))
      }

      return { createdCount, skippedCount }
    },

    // Get a single folder
    async fetchFolder(
      folderId: string,
      options?: { force?: boolean }
    ): Promise<InventoryFolder | null> {
      const { isDemoModeActive } = await import('~/utils/demo-mode')
      if (isDemoModeActive()) {
        await this.fetchFolders()
        return this.folders.find((f) => f.id === folderId) ?? null
      }

      if (!options?.force) {
        const existing = this.folders.find((f) => f.id === folderId)
        if (existing) {
          return existing
        }
      }

      const db = useFirestore().getFirestoreInstance()
      if (!db) {
        throw new Error(CLOUD_UNAVAILABLE_MESSAGE)
      }

      const authStore = useAuthStore()
      if (!authStore.currentUser) {
        throw new Error('User must be authenticated')
      }

      // Get userId and storeId for hierarchical path
      const userId = await getQueryUserId()
      if (!userId) {
        throw new Error('User ID not available')
      }

      const storeId = await getCurrentStoreId()
      if (!storeId) {
        throw new Error('No store selected')
      }

      try {
        // Use hierarchical path: users/{userId}/stores/{storeId}/inventoryFolders/{folderId}
        const folderRef = getInventoryFolderDocument(db, userId, storeId, folderId)
        const folderSnap = await getDoc(folderRef)

        if (!folderSnap.exists()) {
          console.warn('[InventoryStore] Folder not found in hierarchical path:', {
            folderId,
            userId,
            storeId,
            path: `users/${userId}/stores/${storeId}/inventoryFolders/${folderId}`,
          })
          return null
        }

        const data = folderSnap.data()

        // Check if user is staff to verify department access
        const userStore = useUserStore()
        if (!userStore.userData) {
          await userStore.fetchUserData(authStore.currentUser.uid)
        }

        // Verify ownership or department access
        if (userStore.userData?.role === 'staff') {
          // For staff, folders created by their superadmin are accessible
          // Verify folder belongs to staff's superadmin (using userId from getQueryUserId)
          if (data.createdBy !== userId) {
            console.warn('[InventoryStore] Folder createdBy does not match superadmin UID:', {
              folderCreatedBy: data.createdBy,
              superadminUID: userId,
            })
            throw new Error('Folder not found')
          }

          // Get staff member data to check department access
          const { useStaffStore } = await import('./staff')
          const staffStore = useStaffStore()
          const staffMember = await staffStore.fetchCurrentStaffMember()

          if (!staffMember) {
            console.warn('[InventoryStore] Staff member not found for folder access check')
            throw new Error('Folder not found')
          }

          const canAccess = canStaffAccessCategory(
            { allowedDepartments: data.allowedDepartments, allowedStaff: data.allowedStaff },
            { departmentId: staffMember.departmentId, authUid: authStore.currentUser.uid }
          )
          if (!canAccess) {
            throw new Error('Access denied: You do not have access to this category')
          }
        } else if (data.createdBy !== authStore.currentUser.uid) {
          // For superadmin, folder must be created by them
          throw new Error('Folder not found')
        }

        const folder = mapFirestoreDocToInventoryFolder(folderSnap as QueryDocumentSnapshot, userId)
        this.upsertFolderInState(folder)
        return folder
      } catch (error: any) {
        console.error('Error fetching folder:', error)
        throw new Error(error.message || 'Failed to fetch folder')
      }
    },

    /** Merge a folder snapshot into Pinia (e.g. after fetchFolder). */
    upsertFolderInState(folder: InventoryFolder) {
      const index = this.folders.findIndex((f) => f.id === folder.id)
      if (index > -1) {
        this.folders[index] = { ...this.folders[index], ...folder }
      } else {
        this.folders.push(folder)
      }
      this.folderProfitStats = syncFolderProfitStatsEntry(this, folder.id)
    },

    /** Single-item fetch (e.g. swap-in trade-in row on receipts). Uses receipt.storeId when provided. */
    async fetchInventoryItemById(
      itemId: string,
      options?: { storeId?: string }
    ): Promise<InventoryItem | null> {
      const { isDemoModeActive } = await import('~/utils/demo-mode')
      if (isDemoModeActive()) {
        await this.fetchFolders()
        const list = Object.values(this.items).flat()
        return list.find((i) => i.id === itemId) ?? null
      }

      const db = useFirestore().getFirestoreInstance()
      if (!db) return null

      const authStore = useAuthStore()
      if (!authStore.currentUser) return null

      const userId = await getQueryUserId()
      if (!userId) return null

      const storeId = options?.storeId ?? (await getCurrentStoreId())
      if (!storeId) return null

      try {
        const itemRef = getInventoryItemDocument(db, userId, storeId, itemId)
        const snap = await getDoc(itemRef)
        if (!snap.exists()) return null
        const data = snap.data() as Record<string, unknown>
        const folderId = (data.folderId as string) || ''
        return docToInventoryItem(snap as QueryDocumentSnapshot, folderId, userId)
      } catch (e) {
        console.warn('[inventory] fetchInventoryItemById failed:', e)
        return null
      }
    },

    // Create a new inventory folder
    async createFolder(
      folderData: Omit<
        InventoryFolder,
        | 'id'
        | 'createdAt'
        | 'updatedAt'
        | 'createdBy'
        | 'itemCount'
        | 'totalValue'
        | 'lowStockCount'
        | 'storeId'
      >
    ): Promise<string> {
      assertPlanWritable()
      const { isDemoModeActive } = await import('~/utils/demo-mode')
      if (isDemoModeActive()) {
        const { applyDemoCreateFolder } = await import('~/utils/demo-bridge')
        return applyDemoCreateFolder(folderData)
      }

      const db = useFirestore().getFirestoreInstance()
      if (!db) {
        throw new Error(CLOUD_UNAVAILABLE_MESSAGE)
      }

      const authStore = useAuthStore()
      if (!authStore.currentUser) {
        throw new Error('User must be authenticated to create folders')
      }

      // Check if user is staff - managers cannot create folders
      const userStore = useUserStore()
      if (!userStore.userData) {
        await userStore.fetchUserData(authStore.currentUser.uid)
      }

      if (userStore.userData?.role === 'staff') {
        // Managers cannot create inventory folders - only super admins can
        throw new Error(
          'Managers cannot create inventory folders. Only super admins can create folders.'
        )
      }

      // Get current store ID
      const { getCurrentStoreId } = await import('~/composables/useCurrentStore')
      const storeId = await getCurrentStoreId()
      if (!storeId) {
        throw new Error('No store selected. Please select a store first.')
      }

      const userId = authStore.currentUser.uid
      const foldersRef = getInventoryFoldersCollection(db, userId, storeId)
      const parentKey = normalizeParentId(folderData.parentId) ?? 'root'
      validateFolderParentId(this.folders, folderData.parentId)
      const normalizedFolderData = {
        ...folderData,
        name: normalizeEntityName(folderData.name),
        template: normalizeFolderTemplate(folderData.template),
      }
      const dedupeKey = `${storeId}:${parentKey}:${normalizedFolderData.name.trim().toLowerCase()}`
      if (createFolderInflight?.key === dedupeKey) {
        return createFolderInflight.promise
      }

      const createPromise = (async (): Promise<string> => {
        try {
          const newFolderRef = doc(foldersRef)

          const newFolder: Omit<InventoryFolder, 'id'> = {
            ...normalizedFolderData,
            parentId: normalizeParentId(normalizedFolderData.parentId),
            storeId, // Add storeId to the folder
            itemCount: 0,
            totalValue: 0,
            lowStockCount: 0,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            createdBy: authStore.currentUser.uid,
          }

          await setDoc(newFolderRef, newFolder)

          // Add to local state with actual Date objects
          const now = new Date()
          const folderForState: InventoryFolder = {
            id: newFolderRef.id,
            ...normalizedFolderData,
            parentId: normalizeParentId(normalizedFolderData.parentId),
            storeId, // Add storeId to local state
            itemCount: 0,
            totalValue: 0,
            lowStockCount: 0,
            createdAt: now,
            updatedAt: now,
            createdBy: authStore.currentUser.uid,
          }
          this.folders.unshift(folderForState)
          this.folderProfitStats = syncFolderProfitStatsEntry(this, newFolderRef.id)

          const userDisplayNameForFolder = await getCurrentUserDisplayName().catch(() => 'Unknown')
          await logActivity({
            action: 'created',
            entityType: 'folder',
            entityId: newFolderRef.id,
            entityName: normalizedFolderData.name,
            storeId,
            userId: authStore.currentUser!.uid,
            userDisplayName: userDisplayNameForFolder,
          }).catch((e) => console.warn('[inventory] Activity log write failed:', e))

          return newFolderRef.id
        } catch (error: unknown) {
          const message = error instanceof Error ? error.message : String(error)
          console.error('Error creating folder:', error)
          throw new Error(message || 'Failed to create folder')
        }
      })()

      createFolderInflight = { key: dedupeKey, promise: createPromise }
      try {
        return await createPromise
      } finally {
        if (createFolderInflight?.promise === createPromise) {
          createFolderInflight = null
        }
      }
    },

    // Update a folder
    async updateFolder(
      folderId: string,
      updates: Partial<Omit<InventoryFolder, 'id' | 'createdAt' | 'createdBy'>>
    ) {
      assertPlanWritable()
      const db = useFirestore().getFirestoreInstance()
      if (!db) {
        throw new Error(CLOUD_UNAVAILABLE_MESSAGE)
      }

      const authStore = useAuthStore()
      if (!authStore.currentUser) {
        throw new Error('User must be authenticated to update folders')
      }

      // Check permissions - staff (non-managers) cannot update
      const userStore = useUserStore()
      if (!userStore.userData) {
        await userStore.fetchUserData(authStore.currentUser.uid)
      }

      if (userStore.userData?.role === 'staff') {
        // Check if staff member is a manager
        const staffStore = useStaffStore()
        const currentStaffMember = await staffStore.fetchCurrentStaffMember()
        if (currentStaffMember?.role !== 'manager') {
          throw new Error(
            'Staff members do not have permission to update folders. Only managers can edit.'
          )
        }
      }

      // Verify ownership
      const folder = this.getFolderById(folderId)
      if (!folder || folder.createdBy !== authStore.currentUser.uid) {
        throw new Error('Folder not found or access denied')
      }

      try {
        const normalizedUpdates = {
          ...updates,
          ...(updates.name !== undefined ? { name: normalizeEntityName(updates.name) } : {}),
          ...(updates.template !== undefined
            ? { template: normalizeFolderTemplate(updates.template) }
            : {}),
        }

        // Get userId and storeId for hierarchical path
        const userId = authStore.currentUser.uid
        const storeId = await getCurrentStoreId()
        if (!storeId) {
          throw new Error('No store selected')
        }

        // Use hierarchical path: users/{userId}/stores/{storeId}/inventoryFolders/{folderId}
        const folderRef = getInventoryFolderDocument(db, userId, storeId, folderId)
        await updateDoc(folderRef, {
          ...normalizedUpdates,
          updatedAt: serverTimestamp(),
        })

        // Update local state
        const index = this.folders.findIndex((f) => f.id === folderId)
        if (index > -1) {
          this.folders[index] = {
            ...this.folders[index],
            ...normalizedUpdates,
            updatedAt: new Date(),
          } as InventoryFolder
          this.folderProfitStats = syncFolderProfitStatsEntry(this, folderId)
        }

        const folderName = (normalizedUpdates as { name?: string }).name ?? folder?.name ?? folderId
        const userDisplayNameForFolder = await getCurrentUserDisplayName().catch(() => 'Unknown')
        const folderChanges = itemChanges(
          folder as unknown as Record<string, unknown>,
          Object.fromEntries(
            Object.entries(normalizedUpdates as Record<string, unknown>).filter(
              ([k]) => !['template', 'allowedDepartments', 'allowedStaff'].includes(k)
            )
          )
        )
        const templateChanged =
          'template' in (normalizedUpdates as object) &&
          JSON.stringify((normalizedUpdates as { template?: unknown }).template) !==
            JSON.stringify(folder?.template)
        const accessChanged =
          'allowedDepartments' in (normalizedUpdates as object) ||
          'allowedStaff' in (normalizedUpdates as object)
        await logActivity({
          action: 'updated',
          entityType: 'folder',
          entityId: folderId,
          entityName: folderName,
          storeId,
          userId: authStore.currentUser!.uid,
          userDisplayName: userDisplayNameForFolder,
          details: {
            facts: [
              ...(templateChanged ? [{ label: 'Fields', value: 'Product fields changed' }] : []),
              ...(accessChanged ? [{ label: 'Access', value: 'Who can open it changed' }] : []),
            ],
            changes: folderChanges,
            link: { label: 'Open category', path: `/inventory/${folderId}` },
          },
        }).catch((e) => console.warn('[inventory] Activity log write failed:', e))
      } catch (error: any) {
        console.error('Error updating folder:', error)
        throw new Error(error.message || 'Failed to update folder')
      }
    },

    // Delete a folder
    async deleteFolder(folderId: string) {
      assertPlanWritable()
      const { isDemoModeActive } = await import('~/utils/demo-mode')
      if (isDemoModeActive()) {
        const { applyDemoDeleteFolder } = await import('~/utils/demo-bridge')
        await applyDemoDeleteFolder(folderId)
        return
      }

      const db = useFirestore().getFirestoreInstance()
      if (!db) {
        throw new Error(CLOUD_UNAVAILABLE_MESSAGE)
      }

      const authStore = useAuthStore()
      if (!authStore.currentUser) {
        throw new Error('User must be authenticated to delete folders')
      }

      // Check permissions - staff (non-managers) cannot delete
      const userStore = useUserStore()
      if (!userStore.userData) {
        await userStore.fetchUserData(authStore.currentUser.uid)
      }

      if (userStore.userData?.role === 'staff') {
        // Check if staff member is a manager
        const staffStore = useStaffStore()
        const currentStaffMember = await staffStore.fetchCurrentStaffMember()
        if (currentStaffMember?.role !== 'manager') {
          throw new Error(
            'Staff members do not have permission to delete folders. Only managers can delete.'
          )
        }
      }

      // Verify ownership
      const folder = this.getFolderById(folderId)
      if (!folder || folder.createdBy !== authStore.currentUser.uid) {
        throw new Error('Folder not found or access denied')
      }

      const childFolders = this.folders.filter(
        (entry) => normalizeParentId(entry.parentId) === folderId
      )
      for (const child of childFolders) {
        await this.deleteFolder(child.id)
      }

      try {
        // Get userId and storeId for hierarchical path
        const userId = authStore.currentUser.uid
        const storeId = await getCurrentStoreId()
        if (!storeId) {
          throw new Error('No store selected')
        }

        // Remove the category's products first. The server records each one (Returns → Stock
        // out log) and deletes them in chunks; clients can't delete inventory rows directly.
        const { useSalesApi } = await import('~/composables/useSalesApi')
        for (let guard = 0; guard < 1000; guard++) {
          const { remaining } = await useSalesApi().removeCategoryItems(folderId)
          if (!remaining) break
        }
        invalidateFolderItemCaches(folderId)

        // Remove folder's items from local state
        delete this.items[folderId]

        // Use hierarchical path: users/{userId}/stores/{storeId}/inventoryFolders/{folderId}
        const folderRef = getInventoryFolderDocument(db, userId, storeId, folderId)
        await deleteDoc(folderRef)

        // Remove from local state
        const folderName = folder?.name ?? folderId
        const index = this.folders.findIndex((f) => f.id === folderId)
        if (index > -1) {
          this.folders.splice(index, 1)
        }

        const userDisplayNameForFolder = await getCurrentUserDisplayName().catch(() => 'Unknown')
        await logActivity({
          action: 'deleted',
          entityType: 'folder',
          entityId: folderId,
          entityName: folderName,
          storeId,
          userId: authStore.currentUser!.uid,
          userDisplayName: userDisplayNameForFolder,
          details: {
            facts: [
              { label: 'Category', value: folderName },
              { label: 'Products in it', value: folder?.itemCount ?? null },
              {
                label: 'Fields',
                value: (folder?.template?.fields ?? []).map((f) => f.label || f.name).join(', '),
              },
            ],
          },
        }).catch((e) => console.warn('[inventory] Activity log write failed:', e))
      } catch (error: any) {
        console.error('Error deleting folder:', error)
        throw new Error(error.message || 'Failed to delete folder')
      }
    },

    /** Store-wide inventory items path. Staff must still query per category (see getItemDocsPerFolder). */
    async _prepareStoreInventoryItemsContext() {
      const db = useFirestore().getFirestoreInstance()
      if (!db) throw new Error(CLOUD_UNAVAILABLE_MESSAGE)

      const authStore = useAuthStore()
      if (!authStore.currentUser) throw new Error('User must be authenticated')

      const userStore = useUserStore()
      if (!userStore.userData) {
        await userStore.fetchUserData(authStore.currentUser.uid)
      }

      const queryUserId = await getQueryUserId()
      if (!queryUserId) throw new Error('User ID not available')

      const storeId = await getCurrentStoreId()
      if (!storeId) throw new Error('No store selected')

      const itemsRef = getInventoryItemsCollection(db, queryUserId, storeId)
      const isStaff = userStore.userData?.role === 'staff'
      return { db, queryUserId, storeId, itemsRef, isStaff }
    },

    /** Shared auth/path setup for inventory item queries. */
    async _prepareItemsQueryContext(folderId: string) {
      const db = useFirestore().getFirestoreInstance()
      if (!db) throw new Error(CLOUD_UNAVAILABLE_MESSAGE)

      const authStore = useAuthStore()
      if (!authStore.currentUser) throw new Error('User must be authenticated')

      const userStore = useUserStore()
      if (!userStore.userData) {
        await userStore.fetchUserData(authStore.currentUser.uid)
      }

      const queryUserId = await getQueryUserId()
      if (!queryUserId) throw new Error('User ID not available')

      if (userStore.userData?.role === 'staff') {
        try {
          const { useStaffStore } = await import('./staff')
          const staffStore = useStaffStore()
          const staffMember = await staffStore.fetchCurrentStaffMember()
          const folder = this.getFolderById(folderId)
          if (folder) {
            const canAccess = canStaffAccessCategory(folder, {
              departmentId: staffMember?.departmentId,
              authUid: authStore.currentUser.uid,
            })
            if (!canAccess) {
              throw new Error('Access denied: You do not have access to items in this category')
            }
          } else {
            const folderData = await this.fetchFolder(folderId)
            if (!folderData) throw new Error('Folder not found')
          }
        } catch (e: any) {
          if (e?.message?.includes('Access denied') || e?.message?.includes('Folder not found'))
            throw e
          console.warn('[InventoryStore] Staff prefetch:', e?.message)
        }
      }

      const storeId = await getCurrentStoreId()
      if (!storeId) throw new Error('No store selected')

      const itemsRef = getInventoryItemsCollection(db, queryUserId, storeId)
      const isStaff = userStore.userData?.role === 'staff'
      return { db, userStore, queryUserId, storeId, itemsRef, isStaff }
    },

    /**
     * Single Firestore "page" (limit + startAfter). Updates Pinia `items[folderId]` with that page only.
     */
    async fetchItemsPage(
      folderId: string,
      page: number,
      pageSize: number = INVENTORY_FIRESTORE_PAGE_SIZE,
      options?: { force?: boolean }
    ) {
      const { isDemoModeActive } = await import('~/utils/demo-mode')
      if (isDemoModeActive()) {
        const { syncDemoToPinia } = await import('~/utils/demo-bridge')
        await syncDemoToPinia()
        const list = this.items[folderId] ?? []
        this.itemsPagination[folderId] = {
          page: 1,
          pageSize: list.length || pageSize,
          total: list.length,
        }
        this.itemsLoadedFully[folderId] = true
        this.itemsLoading[folderId] = false
        return list
      }

      const force = options?.force === true
      const inflightKey = `${folderId}:${page}:${pageSize}`
      if (!force) {
        const existing = inventoryItemsPageInflight.get(inflightKey)
        if (existing) return existing
      } else {
        inventoryItemsPageInflight.delete(inflightKey)
        invalidateFolderItemCaches(folderId)
      }

      const promise = (async (): Promise<InventoryItem[]> => {
        const ctx = await this._prepareItemsQueryContext(folderId)
        this.itemsLoading[folderId] = true
        try {
          const list = await getInventoryItemsPage(ctx.db, {
            itemsRef: ctx.itemsRef,
            folderId,
            queryUserId: ctx.queryUserId,
            isStaff: ctx.isStaff,
            page,
            pageSize,
            force,
          })
          let total = this.itemsPagination[folderId]?.total ?? 0
          try {
            total = await this.getFolderItemCountFromServer(folderId)
          } catch {
            /* keep previous */
          }
          this.items[folderId] = list
          this.itemsPagination[folderId] = { page, pageSize, total }
          this.itemsLoadedFully[folderId] = false
          this.itemsLoading[folderId] = false
          await this.updateItemCount(folderId, { knownCount: total })
          return list
        } catch (err: any) {
          this.itemsLoading[folderId] = false
          throw err
        }
      })()

      inventoryItemsPageInflight.set(inflightKey, promise)
      promise.finally(() => {
        inventoryItemsPageInflight.delete(inflightKey)
      })
      return promise
    },

    /**
     * Full folder scan via repeated limit + startAfter. Result is cached (TTL); not stored in Pinia.
     * Use for receipts, export, analytics, not the folder table.
     */
    async fetchItemsAllChunked(folderId: string, options?: { force?: boolean }) {
      const { isDemoModeActive } = await import('~/utils/demo-mode')
      if (isDemoModeActive()) {
        await this.fetchItemsPage(folderId, 1, INVENTORY_FIRESTORE_PAGE_SIZE, { force: true })
        return this.items[folderId] ?? []
      }

      const force = options?.force === true
      if (!force) {
        const ex = inventoryItemsAllInflight.get(folderId)
        if (ex) return ex
      } else {
        inventoryItemsAllInflight.delete(folderId)
      }

      const promise = (async (): Promise<InventoryItem[]> => {
        const ctx = await this._prepareItemsQueryContext(folderId)
        return fetchAllInventoryItemsChunked(ctx.db, {
          itemsRef: ctx.itemsRef,
          folderId,
          queryUserId: ctx.queryUserId,
          isStaff: ctx.isStaff,
          pageSize: INVENTORY_FIRESTORE_ALL_CHUNK_SIZE,
          force,
        })
      })()

      inventoryItemsAllInflight.set(folderId, promise)
      promise.finally(() => inventoryItemsAllInflight.delete(folderId))
      return promise
    },

    /**
     * Load all items in a folder for a specific branch without switching Pinia current store.
     * Used by multi-store sync. Super admin + Enterprise only.
     */
    async fetchItemsAllChunkedForStore(
      storeId: string,
      folderId: string,
      options?: { force?: boolean }
    ): Promise<InventoryItem[]> {
      if (!storeId || !folderId) return []

      const { isDemoModeActive } = await import('~/utils/demo-mode')
      if (isDemoModeActive()) {
        const { getDemoItemsForStoreFolder } = await import('~/utils/demo-bridge')
        return getDemoItemsForStoreFolder(storeId, folderId)
      }

      const db = useFirestore().getFirestoreInstance()
      if (!db) throw new Error(CLOUD_UNAVAILABLE_MESSAGE)
      const authStore = useAuthStore()
      if (!authStore.currentUser) throw new Error('You must be signed in.')
      const userStore = useUserStore()
      if (!userStore.userData) {
        await userStore.fetchUserData(authStore.currentUser.uid)
      }
      const { usePermissions } = await import('~/composables/usePermissions')
      const { useStaffStore } = await import('~/stores/staff')
      const { isAdmin, can } = usePermissions()
      const isOwner = userStore.userData?.role === 'superAdmin'
      if (!isOwner && !(isAdmin.value && can('multiStoreSync', 'view'))) {
        throw new Error(
          'Only the store owner or a branch admin can load inventory across branches.'
        )
      }
      if (!isOwner) {
        const homeStoreId = useStaffStore().getCurrentStaffMember?.storeId
        if (!homeStoreId || storeId !== homeStoreId) {
          throw new Error('You can only take items from your own branch.')
        }
      }
      const plan = resolveEffectiveSubscriptionPlan(userStore.userData)
      if (!planHasFeature(plan, 'multi_store_sync', resolvePlanTerms(userStore.userData))) {
        throw new Error('Loading inventory for another branch needs the Storvv Enterprise plan.')
      }

      const ownerUid = (await getQueryUserId()) ?? authStore.currentUser.uid
      const itemsRef = getInventoryItemsCollection(db, ownerUid, storeId)
      const force = options?.force === true
      const inflightKey = `${storeId}:${folderId}`

      if (!force) {
        const ex = inventoryItemsAllInflight.get(inflightKey)
        if (ex) return ex
      } else {
        inventoryItemsAllInflight.delete(inflightKey)
      }

      const promise = fetchAllInventoryItemsChunked(db, {
        itemsRef,
        folderId,
        queryUserId: ownerUid,
        isStaff: false,
        pageSize: INVENTORY_FIRESTORE_ALL_CHUNK_SIZE,
        force,
        cacheNamespace: storeId,
      })

      inventoryItemsAllInflight.set(inflightKey, promise)
      promise.finally(() => inventoryItemsAllInflight.delete(inflightKey))
      return promise
    },

    /**
     * @deprecated Prefer fetchItemsPage (UI) or fetchItemsAllChunked (full list, not in store).
     * Loads page 1 only for minimal backward compat.
     */
    async fetchItems(folderId: string, options?: { force?: boolean }) {
      return this.fetchItemsPage(folderId, 1, INVENTORY_FIRESTORE_PAGE_SIZE, {
        force: options?.force === true,
      })
    },

    // Check if a serial number already exists for the same brand and model
    async checkDuplicateSerialNumber(
      storeId: string,
      folderId: string,
      serialNo: string,
      brand: string,
      model: string,
      createdByUid: string,
      userRole?: string
    ): Promise<boolean> {
      // Only check if serial number, brand, and model are provided
      if (!serialNo || !brand || !model) {
        return false // No duplicate if required fields are missing
      }

      try {
        const authStore = useAuthStore()
        if (!authStore.currentUser) {
          throw new Error('User must be authenticated for duplicate validation')
        }
        return await duplicateSerialExistsViaApi(() => authStore.currentUser!.getIdToken(), {
          ownerUserId: createdByUid,
          storeId,
          folderId,
          serialNo: serialNo.trim(),
          brand: brand.trim(),
          model: model.trim(),
          userRole,
        })
      } catch (error: any) {
        // Fail closed: if validation cannot be completed, block write.
        console.error('Error checking duplicate serial number:', error)
        throw new Error(
          error?.data?.message ||
            error.message ||
            'Could not validate duplicate serial number. Please try again.'
        )
      }
    },

    // Create a new item
    async createItem(
      folderId: string,
      itemData: Omit<InventoryItem, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'folderId'>
    ) {
      noteInventoryChanged()
      assertPlanWritable()
      const { isDemoModeActive } = await import('~/utils/demo-mode')
      if (isDemoModeActive()) {
        const { applyDemoInventoryItemCreate } = await import('~/utils/demo-bridge')
        await applyDemoInventoryItemCreate(folderId, itemData)
        const list = this.items[folderId] ?? []
        return list[list.length - 1]?.id ?? ''
      }

      const db = useFirestore().getFirestoreInstance()
      if (!db) {
        throw new Error(CLOUD_UNAVAILABLE_MESSAGE)
      }

      const authStore = useAuthStore()
      if (!authStore.currentUser) {
        throw new Error('User must be authenticated to create items')
      }

      // Check permissions - super admins and managers can create items; other staff view-only.
      // Swap-in trade-ins are recorded from the sale flow, which every staff member can use.
      const userStore = useUserStore()
      if (!userStore.userData) {
        await userStore.fetchUserData(authStore.currentUser.uid)
      }
      if (userStore.userData?.role === 'staff' && itemData.swapIn !== true) {
        const staffStore = useStaffStore()
        const staffMember = await staffStore.fetchCurrentStaffMember()
        const permissions = staffMember ? resolveStaffPermissions(staffMember) : null
        if (!permissions || !getPermissionAction(permissions, 'products', 'create')) {
          throw new Error('You do not have permission to add items to inventory.')
        }
      }

      // Path and createdBy: use store owner UID (getQueryUserId so managers write to super admin's store)
      const createdByUid = (await getQueryUserId()) ?? authStore.currentUser.uid

      // Get folder to get its storeId
      const folder = this.getFolderById(folderId)
      if (!folder) {
        throw new Error('Folder not found')
      }

      if (folderHasChildren(this.folders, folderId)) {
        throw new Error(
          'Products belong in subcategories. Open a subcategory to add or edit products.'
        )
      }

      const normalizedItemData = { ...itemData } as Record<string, unknown>
      normalizeInventoryItemNamedFields(normalizedItemData)
      const itemPayload = normalizedItemData as typeof itemData

      // Get storeId from folder or current store
      let storeId = folder.storeId
      if (!storeId) {
        storeId = (await getCurrentStoreId()) || ''
        if (!storeId) {
          throw new Error('No store selected. Please select a store first.')
        }
      }

      // Check for duplicate serial number if item has serial number, brand, and product line
      const productLine = resolveSerialProductLine(itemPayload.model, itemPayload.name)
      if (itemPayload.serialNo && itemPayload.brand && productLine) {
        const isDuplicate = await this.checkDuplicateSerialNumber(
          storeId,
          folderId,
          itemPayload.serialNo,
          itemPayload.brand,
          productLine,
          createdByUid,
          userStore.userData?.role
        )

        if (isDuplicate) {
          throw new Error(
            `An item with serial number "${itemPayload.serialNo}" already exists for ${itemPayload.brand} ${itemPayload.model}. Please use a different serial number.`
          )
        }
      }

      try {
        // Use hierarchical path: users/{userId}/stores/{storeId}/inventoryItems
        // For superadmins, userId is their own UID (createdByUid)
        const itemsRef = getInventoryItemsCollection(db, createdByUid, storeId)
        const newItemRef = doc(itemsRef)

        const now = new Date()
        const useClientTimestamps = import.meta.client && !navigator.onLine
        const payloadBase = stripUndefinedFirestoreValues(
          itemPayload as Record<string, unknown>
        ) as Omit<InventoryItem, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'folderId'>
        const newItem: Omit<InventoryItem, 'id'> = {
          ...payloadBase,
          folderId,
          storeId, // Add storeId from folder
          dateIn: now, // Set dateIn from createdAt
          createdAt: useClientTimestamps ? now : serverTimestamp(),
          updatedAt: useClientTimestamps ? now : serverTimestamp(),
          createdBy: createdByUid, // Use super admin UID for managers
        }

        const { writeDocumentWithOfflineSupport } = await import('~/composables/useOfflineMode')
        await writeDocumentWithOfflineSupport(newItemRef, newItem as Record<string, unknown>)

        // Add to local state
        const itemForState: InventoryItem = {
          id: newItemRef.id,
          ...payloadBase,
          folderId,
          storeId, // Add storeId to local state
          dateIn: now, // Set dateIn from createdAt
          createdAt: now,
          updatedAt: now,
          createdBy: createdByUid, // Use super admin UID for managers
        }

        if (!this.items[folderId]) {
          this.items[folderId] = []
        }
        this.items[folderId].unshift(itemForState)
        invalidateFolderItemCaches(folderId)
        this.itemsLoadedFully[folderId] = false

        // Update folder item count in background (non-blocking for better performance)
        // This updates folder stats (itemCount, lowStockCount) but doesn't affect item creation
        // If this fails, the item is still created successfully, just folder stats might be slightly off
        this.updateItemCount(folderId).catch((err) => {
          console.warn(
            '[InventoryStore] Background folder stats update failed (non-critical):',
            err
          )
          // Item is already created and in local state, so this is just a stats sync issue
        })

        // Optimistically update folder count in local state
        const folderIndex = this.folders.findIndex((f) => f.id === folderId)
        if (folderIndex > -1 && this.folders[folderIndex]) {
          this.folders[folderIndex].itemCount = (this.folders[folderIndex].itemCount || 0) + 1
        }

        const itemName =
          (itemPayload as { name?: string; brand?: string; model?: string }).name ||
          (itemPayload as { name?: string; brand?: string; model?: string }).brand ||
          (itemPayload as { name?: string; brand?: string; model?: string }).model ||
          'Item'
        const userDisplayNameForItem = await getCurrentUserDisplayName().catch(() => 'Unknown')
        await logActivity({
          action: 'created',
          entityType: 'item',
          entityId: newItemRef.id,
          entityName: `Added ${String(itemName)}`,
          storeId,
          userId: createdByUid,
          userDisplayName: userDisplayNameForItem,
          details: {
            facts: itemSnapshotFacts(itemPayload as Record<string, unknown>, folder),
            link: { label: 'Open category', path: `/inventory/${folderId}` },
          },
        }).catch((e) => console.warn('[inventory] Activity log write failed:', e))

        const wasFirstItem = this.totalItems <= 1
        if (wasFirstItem) {
          const { useFunnelAnalytics } = await import('~/composables/useFunnelAnalytics')
          await useFunnelAnalytics()
            .recordMilestone('firstInventoryItemAt', { store_id: storeId })
            .catch(() => undefined)
          try {
            const { useAppToast } = await import('~/composables/useAppToast')
            useAppToast().success('First product added. Stock is live')
          } catch {
            /* toast optional */
          }
        }

        try {
          const { useStorefrontStore } = await import('~/stores/storefront')
          useStorefrontStore().queueItemSync(itemForState, newItemRef.id, folderId)
        } catch {
          /* optional */
        }

        return newItemRef.id
      } catch (error: any) {
        console.error('Error creating item:', error)
        throw new Error(error.message || 'Failed to create item')
      }
    },

    // Create multiple items in a batch (much faster than individual creates)
    async createItemsBatch(
      folderId: string,
      itemsData: Array<
        Omit<InventoryItem, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'folderId'>
      >
    ) {
      noteInventoryChanged()
      assertPlanWritable()
      const { isDemoModeActive } = await import('~/utils/demo-mode')
      if (isDemoModeActive()) {
        const { applyDemoInventoryItemCreate } = await import('~/utils/demo-bridge')
        const ids: string[] = []
        for (const row of itemsData) {
          ids.push(await applyDemoInventoryItemCreate(folderId, row))
        }
        return ids
      }

      const db = useFirestore().getFirestoreInstance()
      if (!db) {
        throw new Error(CLOUD_UNAVAILABLE_MESSAGE)
      }

      const authStore = useAuthStore()
      if (!authStore.currentUser) {
        throw new Error('User must be authenticated to create items')
      }

      // Check permissions
      const userStore = useUserStore()
      if (!userStore.userData) {
        await userStore.fetchUserData(authStore.currentUser.uid)
      }

      if (userStore.userData?.role === 'staff') {
        const staffStore = useStaffStore()
        const staffMember = await staffStore.fetchCurrentStaffMember()
        const permissions = staffMember ? resolveStaffPermissions(staffMember) : null
        if (!permissions || !getPermissionAction(permissions, 'products', 'create')) {
          throw new Error('You do not have permission to add items to inventory.')
        }
      }

      // Path and createdBy: use store owner UID (getQueryUserId so managers write to super admin's store)
      const createdByUid = (await getQueryUserId()) ?? authStore.currentUser.uid
      const folder = this.getFolderById(folderId)
      if (!folder) {
        throw new Error('Folder not found')
      }

      let storeId = folder.storeId
      if (!storeId) {
        storeId = (await getCurrentStoreId()) || ''
        if (!storeId) {
          throw new Error('No store selected. Please select a store first.')
        }
      }

      const normalizedItemsData = itemsData.map((item) => {
        const copy = { ...item } as Record<string, unknown>
        normalizeInventoryItemNamedFields(copy)
        return copy as (typeof itemsData)[number]
      })

      // Check for duplicate serial numbers in the batch
      const itemsWithSerialNumbers = normalizedItemsData.filter((item) => {
        const productLine = resolveSerialProductLine(item.model, item.name)
        return item.serialNo && item.brand && productLine
      })
      if (itemsWithSerialNumbers.length > 0) {
        // Check each item for duplicates
        for (const item of itemsWithSerialNumbers) {
          const productLine = resolveSerialProductLine(item.model, item.name)
          const isDuplicate = await this.checkDuplicateSerialNumber(
            storeId,
            folderId,
            item.serialNo,
            item.brand,
            productLine,
            createdByUid,
            userStore.userData?.role
          )

          if (isDuplicate) {
            throw new Error(
              `An item with serial number "${item.serialNo}" already exists for ${item.brand} ${productLine}. Please use a different serial number.`
            )
          }
        }

        // Check for duplicates within the batch itself
        const serialNumberMap = new Map<string, { brand: string; model: string }>()
        for (const item of itemsWithSerialNumbers) {
          const productLine = resolveSerialProductLine(item.model, item.name)
          const key = `${item.serialNo.trim()}-${item.brand.trim()}-${productLine}`
          if (serialNumberMap.has(key)) {
            throw new Error(
              `Duplicate serial number "${item.serialNo}" for ${item.brand} ${productLine} found in the items you're trying to add. Each serial number must be unique.`
            )
          }
          serialNumberMap.set(key, { brand: item.brand, model: productLine })
        }
      }

      try {
        const itemsRef = getInventoryItemsCollection(db, createdByUid, storeId)
        const batch = writeBatch(db)
        const now = new Date()
        const createdItems: InventoryItem[] = []

        // Add all items to batch
        normalizedItemsData.forEach((itemData) => {
          const newItemRef = doc(itemsRef)
          const payloadBase = stripUndefinedFirestoreValues(
            itemData as Record<string, unknown>
          ) as Omit<InventoryItem, 'id' | 'createdAt' | 'updatedAt' | 'createdBy' | 'folderId'>
          const newItem: Omit<InventoryItem, 'id'> = {
            ...payloadBase,
            folderId,
            storeId,
            dateIn: now,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
            createdBy: createdByUid,
          }
          batch.set(newItemRef, newItem)

          // Prepare for local state
          createdItems.push({
            id: newItemRef.id,
            ...payloadBase,
            folderId,
            storeId,
            dateIn: now,
            createdAt: now,
            updatedAt: now,
            createdBy: createdByUid,
          } as InventoryItem)
        })

        // Commit batch (all items created in one operation)
        await batch.commit()

        // Add to local state
        if (!this.items[folderId]) {
          this.items[folderId] = []
        }
        this.items[folderId].unshift(...createdItems)
        invalidateFolderItemCaches(folderId)
        this.itemsLoadedFully[folderId] = false

        // Update folder item count in background
        this.updateItemCount(folderId).catch((err) => {
          console.warn(
            '[InventoryStore] Background folder stats update failed (non-critical):',
            err
          )
        })

        // Optimistically update folder count
        const folderIndex = this.folders.findIndex((f) => f.id === folderId)
        if (folderIndex > -1 && this.folders[folderIndex]) {
          this.folders[folderIndex].itemCount =
            (this.folders[folderIndex].itemCount || 0) + itemsData.length
        }

        const userDisplayNameForBatch = await getCurrentUserDisplayName().catch(() => 'Unknown')
        await logActivity({
          action: 'created',
          entityType: 'items_batch',
          entityId: folderId,
          entityName: `${itemsData.length} items`,
          storeId,
          userId: createdByUid,
          userDisplayName: userDisplayNameForBatch,
        }).catch((e) => console.warn('[inventory] Activity log write failed:', e))

        return createdItems.map((item) => item.id)
      } catch (error: any) {
        console.error('Error creating items batch:', error)
        throw new Error(error.message || 'Failed to create items')
      }
    },

    // Update an item
    async linkSwapInReceipt(folderId: string, itemId: string, receiptId: string) {
      const { isDemoModeActive } = await import('~/utils/demo-mode')
      if (isDemoModeActive()) return

      const db = useFirestore().getFirestoreInstance()
      if (!db) {
        throw new Error(CLOUD_UNAVAILABLE_MESSAGE)
      }

      const userId = await getQueryUserId()
      if (!userId) {
        throw new Error('User must be authenticated to update items')
      }

      const existingItem = this.items[folderId]?.find((item) => item.id === itemId)
      const storeId =
        existingItem?.storeId ??
        this.getFolderById(folderId)?.storeId ??
        (await getCurrentStoreId()) ??
        ''
      if (!storeId) {
        throw new Error('No store selected')
      }

      await updateDoc(getInventoryItemDocument(db, userId, storeId, itemId), {
        swapInReceiptId: receiptId,
        updatedAt: serverTimestamp(),
      })

      if (existingItem) {
        existingItem.swapInReceiptId = receiptId
      }
    },

    async updateItem(
      folderId: string,
      itemId: string,
      updates: Partial<Omit<InventoryItem, 'id' | 'createdAt' | 'createdBy' | 'folderId'>>,
      /** When the edit lowers the stock count: why. The drop is recorded in Returns. */
      reduction?: CountReductionWhy
    ) {
      noteInventoryChanged()
      assertPlanWritable()
      const { isDemoModeActive } = await import('~/utils/demo-mode')
      if (isDemoModeActive()) {
        const before = this.items[folderId]?.find((item) => item.id === itemId)
        if (reduction && before) {
          const { useStockRemovalsStore } = await import('~/stores/stockRemovals')
          useStockRemovalsStore().addLocalReduction(
            before,
            { ...before, ...updates } as InventoryItem,
            this.getFolderById(folderId),
            reduction
          )
        }
        const { applyDemoInventoryItemUpdate } = await import('~/utils/demo-bridge')
        await applyDemoInventoryItemUpdate(itemId, updates)
        return
      }

      const db = useFirestore().getFirestoreInstance()
      if (!db) {
        throw new Error(CLOUD_UNAVAILABLE_MESSAGE)
      }

      const authStore = useAuthStore()
      if (!authStore.currentUser) {
        throw new Error('User must be authenticated to update items')
      }

      // Check permissions - super admins and managers can update; other staff view-only
      const userStore = useUserStore()
      if (!userStore.userData) {
        await userStore.fetchUserData(authStore.currentUser.uid)
      }
      if (userStore.userData?.role === 'staff') {
        const staffStore = useStaffStore()
        const staffMember = await staffStore.fetchCurrentStaffMember()
        const permissions = staffMember ? resolveStaffPermissions(staffMember) : null
        if (!permissions || !getPermissionAction(permissions, 'products', 'edit')) {
          throw new Error('You do not have permission to update items in inventory.')
        }
      }

      // Path userId: super admin's UID (for managers we use getQueryUserId so we hit the store's collection)
      const userId = (await getQueryUserId()) ?? authStore.currentUser.uid
      const folder = this.getFolderById(folderId)
      const existingItem = this.items[folderId]?.find((item) => item.id === itemId)
      let storeId = existingItem?.storeId ?? folder?.storeId
      if (!storeId) {
        storeId = (await getCurrentStoreId()) ?? ''
      }
      if (!storeId) {
        throw new Error('No store selected')
      }

      try {
        const normalizedUpdates = { ...updates } as Record<string, unknown>
        normalizeInventoryItemNamedFields(normalizedUpdates)

        // Use hierarchical path: users/{userId}/stores/{storeId}/inventoryItems/{itemId}
        const itemRef = getInventoryItemDocument(db, userId, storeId, itemId)

        // Filter out undefined values and system fields (dates are not user-editable)
        const systemFields = [
          'dateOut',
          'dateIn',
          'swapIn',
          'swapInReceiptId',
          ...SERVER_SALE_AND_TRANSFER_FIELDS,
        ]
        const cleanedUpdates = Object.fromEntries(
          Object.entries(normalizedUpdates).filter(
            ([key, value]) => value !== undefined && !systemFields.includes(key)
          )
        )

        const reductionRecord =
          reduction && existingItem
            ? countReductionRecord(
                existingItem,
                { ...existingItem, ...cleanedUpdates } as InventoryItem,
                folder,
                reduction,
                { storeId, uid: authStore.currentUser.uid, name: await getCurrentUserDisplayName() }
              )
            : null
        if (reductionRecord) {
          // The edit and its record land together, so a lowered count always has a trace.
          const batch = writeBatch(db)
          batch.update(itemRef, { ...cleanedUpdates, updatedAt: serverTimestamp() })
          batch.set(doc(getStockRemovalsCollection(db, userId, storeId)), {
            ...reductionRecord,
            createdAt: serverTimestamp(),
          })
          await batch.commit()
          try {
            const { useStockRemovalsStore } = await import('~/stores/stockRemovals')
            useStockRemovalsStore().markStale()
          } catch {
            /* optional */
          }
        } else {
          await updateDoc(itemRef, {
            ...cleanedUpdates,
            updatedAt: serverTimestamp(),
          })
        }

        // Update local state
        let itemName: string = itemId
        if (this.items[folderId]) {
          const index = this.items[folderId].findIndex((item) => item.id === itemId)
          if (index > -1) {
            const existing = this.items[folderId][index]
            itemName =
              (updates as { name?: string }).name ??
              (updates as { brand?: string }).brand ??
              existing?.name ??
              existing?.brand ??
              existing?.model ??
              itemId
            this.items[folderId][index] = {
              ...existing,
              ...updates,
              updatedAt: new Date(),
            } as InventoryItem
          }
        }
        const finalItemName = itemName
        const userDisplayName = await getCurrentUserDisplayName().catch(() => 'Unknown')
        const editDetails = itemEditDetails(
          existingItem as Record<string, unknown> | undefined,
          cleanedUpdates as Record<string, unknown>,
          this.getFolderById(folderId)
        )
        const changedLabels = (editDetails.changes ?? []).map((c) => c.label)
        await logActivity({
          action: 'updated',
          entityType: 'item',
          entityId: itemId,
          entityName: changedLabels.length
            ? `${finalItemName}: changed ${changedLabels.slice(0, 3).join(', ')}${
                changedLabels.length > 3 ? ` +${changedLabels.length - 3} more` : ''
              }`
            : String(finalItemName),
          storeId,
          userId: authStore.currentUser!.uid,
          userDisplayName,
          details: {
            ...editDetails,
            link: { label: 'Open category', path: `/inventory/${folderId}` },
          },
        }).catch((e) => console.warn('[inventory] Activity log write failed:', e))

        const auditFields: Array<{
          key: keyof InventoryItem
          field: 'price' | 'name' | 'cost' | 'quantity'
        }> = [
          { key: 'price', field: 'price' },
          { key: 'cost', field: 'cost' },
          { key: 'name', field: 'name' },
          { key: 'quantity', field: 'quantity' },
        ]
        const { logInventoryAudit } = await import('~/composables/useInventoryAuditLog')
        for (const entry of auditFields) {
          if (entry.key in cleanedUpdates && existingItem) {
            await logInventoryAudit({
              itemId,
              itemName: String(finalItemName),
              field: entry.field,
              previousValue: (existingItem as Record<string, unknown>)[entry.key] as
                | string
                | number
                | null,
              newValue: cleanedUpdates[entry.key] as string | number | null,
              storeId,
            }).catch(() => undefined)
          }
        }

        try {
          const { useStorefrontStore } = await import('~/stores/storefront')
          const merged = {
            ...(existingItem || {}),
            ...cleanedUpdates,
            id: itemId,
            folderId,
            storeId,
          } as InventoryItem
          useStorefrontStore().queueItemSync(merged, itemId, folderId)
        } catch {
          /* optional */
        }
      } catch (error: any) {
        console.error('Error updating item:', error)
        throw new Error(error.message || 'Failed to update item')
      }
    },

    // Optimistically remove item from local state (for undo flow)
    removeItemOptimistically(folderId: string, itemId: string): InventoryItem | null {
      if (!this.items[folderId]) return null
      const index = this.items[folderId].findIndex((item) => item.id === itemId)
      if (index === -1) return null
      const [removed] = this.items[folderId].splice(index, 1)
      return removed ?? null
    },

    // Restore item to local state (undo)
    restoreItem(folderId: string, item: InventoryItem) {
      if (!this.items[folderId]) this.items[folderId] = []
      this.items[folderId].push(item)
      this.updateItemCount(folderId)
    },

    // Delete an item
    /**
     * Deletes one product. The server keeps a record of it (copy, reason, who, when) in Returns
     * → Stock out log; clients can't delete inventory rows directly.
     */
    async deleteItem(folderId: string, itemId: string, why: DeleteWhy, item?: InventoryItem) {
      await this.deleteItems(folderId, [itemId], why, item ? [item] : undefined)
    },

    /** Deletes several products in one step, each recorded with the same reason. */
    async deleteItems(
      folderId: string,
      itemIds: string[],
      why: DeleteWhy,
      /** The rows being deleted (the page may already have removed them from the list). */
      known?: InventoryItem[]
    ) {
      noteInventoryChanged()
      assertPlanWritable()
      if (itemIds.length === 0) return
      const { isDemoModeActive } = await import('~/utils/demo-mode')
      if (isDemoModeActive()) {
        const { useStockRemovalsStore } = await import('~/stores/stockRemovals')
        const { applyDemoDeleteItem } = await import('~/utils/demo-bridge')
        const folder = this.getFolderById(folderId)
        for (const itemId of itemIds) {
          const item =
            known?.find((i) => i.id === itemId) ??
            this.items[folderId]?.find((i) => i.id === itemId)
          if (item) useStockRemovalsStore().addLocalDeletion(item, folder, why)
          await applyDemoDeleteItem(itemId)
        }
        return
      }
      const { useSalesApi } = await import('~/composables/useSalesApi')
      for (let i = 0; i < itemIds.length; i += 100) {
        await useSalesApi().removeItems(itemIds.slice(i, i + 100), why)
      }
      if (this.items[folderId]) {
        this.items[folderId] = this.items[folderId].filter((item) => !itemIds.includes(item.id))
      }
      invalidateFolderItemCaches(folderId)
      await this.updateItemCount(folderId)
      try {
        const { useStorefrontStore } = await import('~/stores/storefront')
        for (const itemId of itemIds) useStorefrontStore().queueItemSync(null, itemId, folderId)
      } catch {
        /* optional */
      }
      try {
        const { useStockRemovalsStore } = await import('~/stores/stockRemovals')
        useStockRemovalsStore().markStale()
      } catch {
        /* optional */
      }
    },

    /** Exact item count in Firestore for this folder (same filters as fetchItems). Uses aggregation, not loaded rows. */
    async getFolderItemCountFromServer(folderId: string): Promise<number> {
      const { isDemoModeActive } = await import('~/utils/demo-mode')
      if (isDemoModeActive()) {
        return (this.items[folderId] ?? []).length
      }

      const db = useFirestore().getFirestoreInstance()
      if (!db) throw new Error(CLOUD_UNAVAILABLE_MESSAGE)

      const authStore = useAuthStore()
      if (!authStore.currentUser) throw new Error('Not authenticated')

      const userStore = useUserStore()
      if (!userStore.userData) {
        await userStore.fetchUserData(authStore.currentUser.uid)
      }

      const queryUserId = await getQueryUserId()
      if (!queryUserId) throw new Error('User ID not available')

      const storeId = await getCurrentStoreId()
      if (!storeId) throw new Error('No store selected')

      const itemsRef = getInventoryItemsCollection(db, queryUserId, storeId)
      // Same for everyone: the owner's store path already scopes it, and stock written by staff,
      // transfers or imports carries other UIDs in `createdBy`.
      const countQ = query(itemsRef, where('folderId', '==', folderId))

      const agg = await getCountFromServer(countQ)
      return agg.data().count
    },

    // Update item count for a folder
    /** Pass knownCount when the caller has just counted, so the folder is not counted twice. */
    async updateItemCount(folderId: string, options?: { knownCount?: number }) {
      const db = useFirestore().getFirestoreInstance()
      if (!db) {
        throw new Error(CLOUD_UNAVAILABLE_MESSAGE)
      }

      const authStore = useAuthStore()
      if (!authStore.currentUser) {
        console.warn('[InventoryStore] Cannot update folder item count: user not authenticated')
        return
      }

      const userStore = useUserStore()
      if (!userStore.userData) {
        await userStore.fetchUserData(authStore.currentUser.uid)
      }

      try {
        let actualCount: number
        if (options?.knownCount !== undefined) {
          actualCount = options.knownCount
        } else {
          try {
            actualCount = await this.getFolderItemCountFromServer(folderId)
          } catch {
            actualCount = this.items[folderId]?.length || 0
          }
        }

        // Always sync local folder row (sidebar / UI)
        const index = this.folders.findIndex((f) => f.id === folderId)
        const storedCount = index > -1 ? this.folders[index]?.itemCount : undefined
        if (index > -1 && this.folders[index]) {
          this.folders[index].itemCount = actualCount
        }

        // Only super admins persist folder aggregates. Managers/staff use local counts only.
        if (userStore.userData?.role !== 'superAdmin') {
          await this.updateLowStockCount(folderId)
          return
        }

        // Get userId for hierarchical path
        const userId = await getQueryUserId()
        if (!userId) {
          console.warn('[InventoryStore] Cannot update folder item count: user ID not available')
          return
        }

        const storeId = await getCurrentStoreId()
        if (storeId && storedCount !== actualCount) {
          const folderRef = getInventoryFolderDocument(db, userId, storeId, folderId)
          await updateDoc(folderRef, {
            itemCount: actualCount,
            updatedAt: serverTimestamp(),
          })
        }

        this.updateLowStockCount(folderId).catch((err) => {
          if (err?.code === 'permission-denied') {
            console.warn('[InventoryStore] updateLowStockCount permission denied:', folderId)
          } else {
            console.error('[InventoryStore] updateLowStockCount:', err)
          }
        })
      } catch (error: any) {
        if (error?.code === 'permission-denied') {
          console.warn('[InventoryStore] Cannot persist folder item count (permission):', folderId)
        } else {
          console.error('Error updating item count:', error)
        }
      }
    },

    // Update low stock count for a folder
    async updateLowStockCount(folderId: string) {
      const db = useFirestore().getFirestoreInstance()
      if (!db) {
        console.warn('[InventoryStore] Cannot update low stock count: Firestore not initialized')
        return
      }

      const authStore = useAuthStore()
      if (!authStore.currentUser) {
        console.warn('[InventoryStore] Cannot update low stock count: user not authenticated')
        return
      }

      const userStore = useUserStore()
      if (!userStore.userData) {
        await userStore.fetchUserData(authStore.currentUser.uid)
      }

      try {
        // Get user settings to get lowStockThreshold
        const { useUser } = await import('~/composables/useUser')
        const { getUserDocument } = useUser()
        const userId = await getQueryUserId()
        if (!userId) {
          console.warn('[InventoryStore] Cannot update low stock count: user ID not available')
          return
        }

        // The owner's own profile is already loaded; only staff need the owner's document
        const userData =
          userId === authStore.currentUser.uid && userStore.userData
            ? userStore.userData
            : await getUserDocument(userId)
        const lowStockThreshold =
          userData?.storeDetails?.settings?.inventory?.lowStockThreshold || 10

        // Get folder items
        const folderItems = this.items[folderId] || []
        const folder = this.getFolderById(folderId)
        if (!folder) {
          console.warn('[InventoryStore] Cannot update low stock count: folder not found')
          return
        }

        // Find quantity field name from template
        const quantityField = folder.template?.fields?.find(
          (f) => f.name.toLowerCase() === 'quantity' || f.name.toLowerCase() === 'qty'
        )?.name

        let lowStockCount = 0

        // For serial number folders: count total available items
        if (folder.hasSerialNumbers) {
          // Count available (not sold) items
          let availableCount = 0
          folderItems.forEach((item) => {
            const dateOutValue = item.dateOut
            const hasDateOut =
              dateOutValue !== null && dateOutValue !== undefined && dateOutValue !== ''
            if (!hasDateOut) {
              availableCount++
            }
          })

          // Folder is low stock if available count is below threshold
          if (availableCount > 0 && availableCount <= lowStockThreshold) {
            lowStockCount = availableCount // For serial number folders, this represents total available items below threshold
          }
        } else {
          // For bulk items: count items with low quantity
          folderItems.forEach((item) => {
            // Skip sold items (items with dateOut)
            const dateOutValue = item.dateOut
            const hasDateOut =
              dateOutValue !== null && dateOutValue !== undefined && dateOutValue !== ''
            if (hasDateOut) return

            // For bulk items, check quantity field
            if (quantityField && item[quantityField] !== undefined) {
              const quantity =
                typeof item[quantityField] === 'number'
                  ? item[quantityField]
                  : parseFloat(String(item[quantityField])) || 0

              // Item is low stock if quantity is greater than 0 but less than or equal to threshold
              if (quantity > 0 && quantity <= lowStockThreshold) {
                lowStockCount++
              }
            }
          })
        }

        const totalValue = computeFolderTotalValue(folderItems, folder)

        // Update in local state (everyone)
        const index = this.folders.findIndex((f) => f.id === folderId)
        if (index > -1 && this.folders[index]) {
          this.folders[index].lowStockCount = lowStockCount
          this.folders[index].totalValue = totalValue
        }

        // Only super admins persist low-stock aggregates to Firestore
        if (userStore.userData?.role !== 'superAdmin') {
          return
        }

        // Not all rows loaded (cap): persisted lowStockCount would under/over represent the folder
        if (this.itemsLoadedFully[folderId] === false) {
          return
        }

        // Persist for account owner / super admin
        const storeId = await getCurrentStoreId()
        if (storeId) {
          const folderRef = getInventoryFolderDocument(db, userId, storeId, folderId)
          await updateDoc(folderRef, {
            lowStockCount,
            totalValue,
            updatedAt: serverTimestamp(),
          })
        }
      } catch (error: any) {
        if (error?.code === 'permission-denied') {
          console.warn('[InventoryStore] Low stock count not persisted (permission):', folderId)
        } else {
          console.error('[InventoryStore] Error updating low stock count:', error)
        }
        // Don't throw error, just log it - we don't want to break other operations
      }
    },

    /**
     * Hold inventory for a balance-due receipt (not sold until paid in full).
     */
    async reserveInventoryForBalanceDue(receiptId: string, itemIds: string[]) {
      noteInventoryChanged()
      const db = useFirestore().getFirestoreInstance()
      if (!db) throw new Error(CLOUD_UNAVAILABLE_MESSAGE)

      const authStore = useAuthStore()
      if (!authStore.currentUser) throw new Error('User must be authenticated')

      const userId = await getQueryUserId()
      if (!userId) throw new Error('User ID not available')

      const storeId = await getCurrentStoreId()
      if (!storeId) throw new Error('No store selected')

      const uniqueIds = [...new Set(itemIds.filter(Boolean))]
      if (uniqueIds.length === 0) return

      const batch = writeBatch(db)
      const now = serverTimestamp()

      for (const itemId of uniqueIds) {
        const itemRef = getInventoryItemDocument(db, userId, storeId, itemId)
        const snap = await getDoc(itemRef)
        if (!snap.exists()) throw new Error(`Inventory item not found: ${itemId}`)
        const data = snap.data() as Record<string, unknown>
        if (data.dateOut) throw new Error(`"${itemId}" is already sold`)
        const other = data.pendingSaleReceiptId
        if (other && `${other}` !== receiptId) {
          throw new Error('One or more items are reserved on another outstanding order')
        }
        batch.update(itemRef, {
          pendingSaleReceiptId: receiptId,
          pendingSaleAt: now,
          updatedAt: now,
        })
      }

      await batch.commit()
    },

    async releaseInventoryReservation(receiptId: string, itemIds: string[]) {
      noteInventoryChanged()
      const db = useFirestore().getFirestoreInstance()
      if (!db) throw new Error(CLOUD_UNAVAILABLE_MESSAGE)

      const userId = await getQueryUserId()
      if (!userId) throw new Error('User ID not available')

      const storeId = await getCurrentStoreId()
      if (!storeId) throw new Error('No store selected')

      const uniqueIds = [...new Set(itemIds.filter(Boolean))]
      if (uniqueIds.length === 0) return

      const batch = writeBatch(db)
      for (const itemId of uniqueIds) {
        const itemRef = getInventoryItemDocument(db, userId, storeId, itemId)
        const snap = await getDoc(itemRef)
        if (!snap.exists()) continue
        const data = snap.data() as Record<string, unknown>
        if (`${data.pendingSaleReceiptId || ''}` !== receiptId) continue
        batch.update(itemRef, {
          pendingSaleReceiptId: deleteField(),
          pendingSaleAt: deleteField(),
          updatedAt: serverTimestamp(),
        })
      }
      await batch.commit()
    },

    /** Complete sale for a fully paid balance-due receipt (clears hold + marks sold). */
    async finalizeBalanceDueInventorySale(
      folderId: string,
      receiptId: string,
      lines: { itemId: string; quantitySold: number }[],
      options: { hasSerialNumbers: boolean; skipActivityLog?: boolean }
    ) {
      await this.applyReceiptSaleToInventory(folderId, lines, options)
      const itemIds = lines.map((l) => l.itemId)
      await this.releaseInventoryReservation(receiptId, itemIds)
    },

    /**
     * After a sale: serial folders mark each row sold (dateOut).
     * Non-serial folders decrement the quantity/stock field and never set dateOut when stock remains.
     */
    async applyReceiptSaleToInventory(
      folderId: string,
      lines: { itemId: string; quantitySold: number }[],
      options: { hasSerialNumbers: boolean; skipActivityLog?: boolean }
    ) {
      const { isDemoModeActive } = await import('~/utils/demo-mode')
      if (isDemoModeActive()) {
        const { applyDemoReceiptSale } = await import('~/utils/demo-bridge')
        await applyDemoReceiptSale(lines)
        return
      }

      const db = useFirestore().getFirestoreInstance()
      if (!db) {
        throw new Error(CLOUD_UNAVAILABLE_MESSAGE)
      }

      const authStore = useAuthStore()
      if (!authStore.currentUser) {
        throw new Error('User must be authenticated')
      }

      const userId = await getQueryUserId()
      if (!userId) {
        throw new Error('User ID not available')
      }

      const storeId = await getCurrentStoreId()
      if (!storeId) {
        throw new Error('No store selected')
      }

      const itemIdsUnique = [...new Set(lines.map((l) => l.itemId))]
      /** Present when the row was out on a stock loan before this sale (borrower sale / in-store receipt). */
      const loanIdByItemId = new Map<string, string>()
      for (const itemId of itemIdsUnique) {
        const itemRef = getInventoryItemDocument(db, userId, storeId, itemId)
        const snap = await getDoc(itemRef)
        if (!snap.exists()) {
          throw new Error(`Inventory item not found: ${itemId}`)
        }
        const loan = (snap.data() as Record<string, unknown> | undefined)?.sellerLoanOutId
        if (loan !== undefined && loan !== null && `${loan}`.trim() !== '') {
          loanIdByItemId.set(itemId, `${loan}`.trim())
        }
      }

      if (options.hasSerialNumbers) {
        const itemIds = lines.map((l) => l.itemId)
        await this.updateItemsDateOutWithLoanReconcile(folderId, itemIds, loanIdByItemId, {
          skipActivityLog: options.skipActivityLog,
        })
        return
      }

      let folder = this.getFolderById(folderId)
      if (!folder) {
        folder = (await this.fetchFolder(folderId)) ?? undefined
      }
      if (!folder) {
        throw new Error('Folder not found')
      }

      const merged = new Map<string, number>()
      for (const line of lines) {
        merged.set(line.itemId, (merged.get(line.itemId) ?? 0) + line.quantitySold)
      }

      try {
        for (const [itemId, qtySold] of merged) {
          const itemRef = getInventoryItemDocument(db, userId, storeId, itemId)
          const snap = await getDoc(itemRef)
          if (!snap.exists()) {
            throw new Error(`Inventory item not found: ${itemId}`)
          }
          const data = { id: itemId, ...(snap.data() as Record<string, unknown>) }
          const resolved = resolveBulkStockFieldAndValue(data, folder)
          if (!resolved) {
            throw new Error(
              `No quantity or stock field on item "${itemId}". Add a quantity, qty, or stock field.`
            )
          }
          const newQty = resolved.value - qtySold
          if (newQty < 0) {
            throw new Error('Insufficient stock for one or more products.')
          }
          await updateDoc(itemRef, {
            [resolved.fieldKey]: newQty,
            dateOut: deleteField(),
            pendingSaleReceiptId: deleteField(),
            pendingSaleAt: deleteField(),
            updatedAt: serverTimestamp(),
          })

          const folderItems = this.items[folderId]
          if (folderItems) {
            const index = folderItems.findIndex((item) => item.id === itemId)
            if (index > -1 && folderItems[index]) {
              const row = folderItems[index] as Record<string, unknown>
              row[resolved.fieldKey] = newQty
              delete folderItems[index].dateOut
              folderItems[index].updatedAt = new Date()
            }
          }
        }

        await this.updateLowStockCount(folderId)

        if (!options.skipActivityLog) {
          const userDisplayNameBulk = await getCurrentUserDisplayName().catch(() => 'Unknown')
          await logActivity({
            action: 'updated',
            entityType: 'items_batch',
            entityId: folderId,
            entityName: `Stock reduced for ${merged.size} product line(s)`,
            storeId,
            userId: authStore.currentUser!.uid,
            userDisplayName: userDisplayNameBulk,
          }).catch((e) => console.warn('[inventory] Activity log write failed:', e))
        }

        const soldWithLoan = Array.from(merged.keys())
          .map((itemId) => ({ itemId, loanId: loanIdByItemId.get(itemId) }))
          .filter((p): p is { itemId: string; loanId: string } => Boolean(p.loanId))
        if (soldWithLoan.length > 0) {
          await this.reconcileStockLoanDocsAfterSale(db, userId, storeId, soldWithLoan)
        }
      } catch (error: any) {
        console.error('Error applying bulk sale to inventory:', error)
        throw new Error(error.message || 'Failed to update stock')
      }
    },

    /**
     * Serial receipt sale: mark items sold and remove sold lines from related stock-loan docs (single batch).
     */
    async updateItemsDateOutWithLoanReconcile(
      folderId: string,
      itemIds: string[],
      loanIdByItemId: Map<string, string>,
      options?: { skipActivityLog?: boolean }
    ) {
      noteInventoryChanged()
      assertPlanWritable()
      const db = useFirestore().getFirestoreInstance()
      if (!db) {
        throw new Error(CLOUD_UNAVAILABLE_MESSAGE)
      }

      const authStore = useAuthStore()
      if (!authStore.currentUser) {
        throw new Error('User must be authenticated')
      }

      const userId = await getQueryUserId()
      if (!userId) {
        throw new Error('User ID not available')
      }

      const storeId = await getCurrentStoreId()
      if (!storeId) {
        throw new Error('No store selected')
      }

      const now = new Date()
      const soldByLoan = new Map<string, Set<string>>()
      for (const itemId of itemIds) {
        const lid = loanIdByItemId.get(itemId)
        if (lid) {
          if (!soldByLoan.has(lid)) soldByLoan.set(lid, new Set())
          soldByLoan.get(lid)!.add(itemId)
        }
      }

      /** Firestore batch write limit is 500 operations. */
      const batchOpCount = itemIds.length + soldByLoan.size
      if (batchOpCount > 500) {
        throw new Error(
          'This receipt has too many lines to commit in one step. Split into smaller receipts (store limit).'
        )
      }

      const loanSnapshots = new Map<string, Record<string, unknown>>()
      for (const loanId of soldByLoan.keys()) {
        const loanSnap = await getDoc(getSellerLoanOutDocument(db, userId, storeId, loanId))
        if (loanSnap.exists()) {
          loanSnapshots.set(loanId, loanSnap.data() as Record<string, unknown>)
        }
      }

      try {
        const batch = writeBatch(db)

        for (const itemId of itemIds) {
          const itemRef = getInventoryItemDocument(db, userId, storeId, itemId)
          batch.update(itemRef, {
            dateOut: now,
            pendingSaleReceiptId: deleteField(),
            pendingSaleAt: deleteField(),
            sellerLoanOutId: deleteField(),
            sellerLoanPartyName: deleteField(),
            sellerLoanPartyPhone: deleteField(),
            sellerLoanOutAt: deleteField(),
            updatedAt: serverTimestamp(),
          })
        }

        for (const [loanId, soldIds] of soldByLoan) {
          const data = loanSnapshots.get(loanId)
          if (!data || data.status === 'returned' || data.status === 'sold') continue
          const rawLines = Array.isArray(data.lines)
            ? (data.lines as Array<{ inventoryItemId: string }>)
            : []
          const newLines = rawLines.filter((l) => !soldIds.has(l.inventoryItemId))
          if (newLines.length === rawLines.length) continue

          const patch: Record<string, unknown> = {
            lines: newLines,
            updatedAt: serverTimestamp(),
          }
          if (newLines.length === 0) {
            patch.status = 'returned'
            patch.returnedAt = serverTimestamp()
          }
          batch.update(getSellerLoanOutDocument(db, userId, storeId, loanId), patch)
        }

        await batch.commit()

        const folderItems = this.items[folderId]
        if (folderItems) {
          itemIds.forEach((itemId) => {
            const index = folderItems.findIndex((item) => item.id === itemId)
            if (index > -1 && folderItems[index]) {
              folderItems[index].dateOut = now
              folderItems[index].updatedAt = now
              delete folderItems[index].sellerLoanOutId
              delete folderItems[index].sellerLoanPartyName
              delete folderItems[index].sellerLoanPartyPhone
              delete folderItems[index].sellerLoanOutAt
            }
          })
        }

        if (!options?.skipActivityLog) {
          const userDisplayNameDateOut = await getCurrentUserDisplayName().catch(() => 'Unknown')
          await logActivity({
            action: 'updated',
            entityType: 'items_batch',
            entityId: folderId,
            entityName: `${itemIds.length} item${itemIds.length !== 1 ? 's' : ''} marked as sold`,
            storeId,
            userId: authStore.currentUser!.uid,
            userDisplayName: userDisplayNameDateOut,
          }).catch((e) => console.warn('[inventory] Activity log write failed:', e))
        }
      } catch (error: any) {
        console.error('Error updating dateOut (with stock loan reconcile):', error)
        throw new Error(error.message || 'Failed to update dateOut')
      }
    },

    /**
     * After quantity-based sale: drop sold units from stock-loan line lists; close loan when empty.
     */
    async reconcileStockLoanDocsAfterSale(
      db: Firestore,
      userId: string,
      storeId: string,
      soldWithLoan: Array<{ itemId: string; loanId: string }>
    ) {
      const soldByLoan = new Map<string, Set<string>>()
      for (const { itemId, loanId } of soldWithLoan) {
        if (!soldByLoan.has(loanId)) soldByLoan.set(loanId, new Set())
        soldByLoan.get(loanId)!.add(itemId)
      }

      const loanSnapshots = new Map<string, Record<string, unknown>>()
      for (const loanId of soldByLoan.keys()) {
        const loanSnap = await getDoc(getSellerLoanOutDocument(db, userId, storeId, loanId))
        if (loanSnap.exists()) {
          loanSnapshots.set(loanId, loanSnap.data() as Record<string, unknown>)
        }
      }

      const batch = writeBatch(db)
      let writes = 0
      for (const [loanId, soldIds] of soldByLoan) {
        const data = loanSnapshots.get(loanId)
        if (!data || data.status === 'returned' || data.status === 'sold') continue
        const rawLines = Array.isArray(data.lines)
          ? (data.lines as Array<{ inventoryItemId: string }>)
          : []
        const newLines = rawLines.filter((l) => !soldIds.has(l.inventoryItemId))
        if (newLines.length === rawLines.length) continue

        const patch: Record<string, unknown> = {
          lines: newLines,
          updatedAt: serverTimestamp(),
        }
        if (newLines.length === 0) {
          patch.status = 'returned'
          patch.returnedAt = serverTimestamp()
        }
        batch.update(getSellerLoanOutDocument(db, userId, storeId, loanId), patch)
        writes++
      }
      if (writes > 0) {
        await batch.commit()
      }
    },

    // Update dateOut for items when receipt is generated
    async updateItemsDateOut(folderId: string, itemIds: string[]) {
      noteInventoryChanged()
      assertPlanWritable()
      const db = useFirestore().getFirestoreInstance()
      if (!db) {
        throw new Error(CLOUD_UNAVAILABLE_MESSAGE)
      }

      const authStore = useAuthStore()
      if (!authStore.currentUser) {
        throw new Error('User must be authenticated')
      }

      // Get userId for hierarchical path (superadmin's UID for staff)
      const userId = await getQueryUserId()
      if (!userId) {
        throw new Error('User ID not available')
      }

      const storeId = await getCurrentStoreId()
      if (!storeId) {
        throw new Error('No store selected')
      }

      try {
        const now = new Date()
        const batch = itemIds.map((itemId) => {
          // Use hierarchical path: users/{userId}/stores/{storeId}/inventoryItems/{itemId}
          const itemRef = getInventoryItemDocument(db, userId, storeId, itemId)
          return updateDoc(itemRef, {
            dateOut: now,
            sellerLoanOutId: deleteField(),
            sellerLoanPartyName: deleteField(),
            sellerLoanPartyPhone: deleteField(),
            sellerLoanOutAt: deleteField(),
            updatedAt: serverTimestamp(),
          })
        })

        await Promise.all(batch)

        // Update local state
        const folderItems = this.items[folderId]
        if (folderItems) {
          itemIds.forEach((itemId) => {
            const index = folderItems.findIndex((item) => item.id === itemId)
            if (index > -1 && folderItems[index]) {
              folderItems[index].dateOut = now
              folderItems[index].updatedAt = now
              delete folderItems[index].sellerLoanOutId
              delete folderItems[index].sellerLoanPartyName
              delete folderItems[index].sellerLoanPartyPhone
              delete folderItems[index].sellerLoanOutAt
            }
          })
        }

        const userDisplayNameDateOut = await getCurrentUserDisplayName().catch(() => 'Unknown')
        await logActivity({
          action: 'updated',
          entityType: 'items_batch',
          entityId: folderId,
          entityName: `${itemIds.length} item${itemIds.length !== 1 ? 's' : ''} marked as sold`,
          storeId,
          userId: authStore.currentUser!.uid,
          userDisplayName: userDisplayNameDateOut,
        }).catch((e) => console.warn('[inventory] Activity log write failed:', e))

        try {
          const { useStorefrontStore } = await import('~/stores/storefront')
          const sf = useStorefrontStore()
          for (const itemId of itemIds) {
            const local = this.items[folderId]?.find((i) => i.id === itemId) || null
            sf.queueItemSync(local, itemId, folderId)
          }
        } catch {
          /* optional */
        }
      } catch (error: any) {
        console.error('Error updating dateOut:', error)
        throw new Error(error.message || 'Failed to update dateOut')
      }
    },

    /**
     * Restore inventory after refund/delete: serial folders clear dateOut.
     * Non-serial folders add back sold quantities (and clear dateOut if present).
     */
    async returnItemsToStock(
      itemIds: string[],
      options?: {
        folderId?: string
        hasSerialNumbers?: boolean
        /** Per inventory row, units to add back (quantity-based folders only) */
        restoreQuantities?: Record<string, number>
      }
    ) {
      noteInventoryChanged()
      const db = useFirestore().getFirestoreInstance()
      if (!db) {
        throw new Error(CLOUD_UNAVAILABLE_MESSAGE)
      }

      const authStore = useAuthStore()
      if (!authStore.currentUser) {
        throw new Error('User must be authenticated')
      }

      const userId = await getQueryUserId()
      if (!userId) {
        throw new Error('User ID not available')
      }

      const storeId = await getCurrentStoreId()
      if (!storeId) {
        throw new Error('No store selected')
      }

      const useBulkRestore =
        options?.folderId &&
        options?.hasSerialNumbers === false &&
        options?.restoreQuantities &&
        Object.keys(options.restoreQuantities).length > 0

      try {
        if (useBulkRestore && options.folderId && options.restoreQuantities) {
          const bulkFolderId = options.folderId
          let folder = this.getFolderById(bulkFolderId)
          if (!folder) {
            folder = (await this.fetchFolder(bulkFolderId)) ?? undefined
          }
          if (!folder) {
            throw new Error('Folder not found')
          }

          for (const [itemId, qtyAdd] of Object.entries(options.restoreQuantities)) {
            if (qtyAdd <= 0) continue
            const itemRef = getInventoryItemDocument(db, userId, storeId, itemId)
            const snap = await getDoc(itemRef)
            if (!snap.exists()) continue
            const data = { id: itemId, ...(snap.data() as Record<string, unknown>) }
            const resolved = resolveBulkStockFieldAndValue(data, folder)
            if (!resolved) continue
            const newQty = resolved.value + qtyAdd
            await updateDoc(itemRef, {
              [resolved.fieldKey]: newQty,
              dateOut: deleteField(),
              updatedAt: serverTimestamp(),
            })

            const localFolderItems = this.items[bulkFolderId]
            if (localFolderItems) {
              const index = localFolderItems.findIndex((item: InventoryItem) => item.id === itemId)
              if (index > -1 && localFolderItems[index]) {
                const row = localFolderItems[index] as Record<string, unknown>
                row[resolved.fieldKey] = newQty
                delete localFolderItems[index].dateOut
                localFolderItems[index].updatedAt = new Date()
              }
            }
          }

          await this.updateLowStockCount(bulkFolderId)

          const userDisplayNameBulkReturn = await getCurrentUserDisplayName().catch(() => 'Unknown')
          await logActivity({
            action: 'updated',
            entityType: 'items_batch',
            entityId: bulkFolderId,
            entityName: `Stock restored for ${
              Object.keys(options.restoreQuantities).length
            } product line(s)`,
            storeId,
            userId: authStore.currentUser!.uid,
            userDisplayName: userDisplayNameBulkReturn,
          }).catch((e) => console.warn('[inventory] Activity log write failed:', e))
          return
        }

        const batch = itemIds.map((itemId) => {
          const itemRef = getInventoryItemDocument(db, userId, storeId, itemId)
          return updateDoc(itemRef, {
            dateOut: null,
            updatedAt: serverTimestamp(),
          })
        })

        await Promise.all(batch)

        Object.keys(this.items).forEach((fid) => {
          const folderItems = this.items[fid]
          if (folderItems) {
            itemIds.forEach((itemId) => {
              const index = folderItems.findIndex((item) => item.id === itemId)
              if (index > -1 && folderItems[index]) {
                folderItems[index].dateOut = undefined
                folderItems[index].updatedAt = new Date()
              }
            })
          }
        })

        const userDisplayNameReturn = await getCurrentUserDisplayName().catch(() => 'Unknown')
        await logActivity({
          action: 'updated',
          entityType: 'items_batch',
          entityId: storeId,
          entityName: `${itemIds.length} item${itemIds.length !== 1 ? 's' : ''} returned to stock`,
          storeId,
          userId: authStore.currentUser!.uid,
          userDisplayName: userDisplayNameReturn,
        }).catch((e) => console.warn('[inventory] Activity log write failed:', e))
      } catch (error: any) {
        console.error('Error returning items to stock:', error)
        throw new Error(error.message || 'Failed to return items to stock')
      }
    },

    // Helper function to get price field from item
    getItemPrice(item: InventoryItem): number {
      // Try common price field names
      const priceFields = ['price', 'Price', 'PRICE', 'cost', 'Cost', 'COST']
      for (const field of priceFields) {
        if (item[field] !== undefined && item[field] !== null) {
          return parseFloat(String(item[field])) || 0
        }
      }
      return 0
    },

    // Apply discount to a single item
    async applyDiscount(
      folderId: string,
      itemId: string,
      discountType: 'percentage' | 'amount',
      discountValue: number
    ) {
      const db = useFirestore().getFirestoreInstance()
      if (!db) {
        throw new Error(CLOUD_UNAVAILABLE_MESSAGE)
      }

      const authStore = useAuthStore()
      if (!authStore.currentUser) {
        throw new Error('User must be authenticated to apply discounts')
      }

      // Check permissions - super admins and staff granted products.edit can apply discounts
      const userStore = useUserStore()
      if (!userStore.userData) {
        await userStore.fetchUserData(authStore.currentUser.uid)
      }
      if (userStore.userData?.role === 'staff') {
        const staffStore = useStaffStore()
        const staffMember = await staffStore.fetchCurrentStaffMember()
        const permissions = staffMember ? resolveStaffPermissions(staffMember) : null
        if (!permissions || !getPermissionAction(permissions, 'products', 'edit')) {
          throw new Error('You do not have permission to apply discounts.')
        }
      }

      try {
        // Get the item to calculate discount
        const folderItems = this.items[folderId] || []
        const item = folderItems.find((i) => i.id === itemId)
        if (!item) {
          throw new Error('Item not found')
        }

        // Check if item has been sold
        if (item.dateOut) {
          const dateOutValue = item.dateOut
          const hasDateOut =
            dateOutValue !== null && dateOutValue !== undefined && dateOutValue !== ''
          if (hasDateOut) {
            throw new Error('Cannot apply discount to sold items')
          }
        }

        const originalPrice = item.originalPrice || this.getItemPrice(item)
        if (!originalPrice || originalPrice <= 0) {
          throw new Error('Item does not have a valid price to apply discount')
        }

        let discountPercentage: number | undefined
        let discountAmount: number | undefined
        let discountedPrice: number

        if (discountType === 'percentage') {
          if (discountValue < 0 || discountValue > 100) {
            throw new Error('Discount percentage must be between 0 and 100')
          }
          discountPercentage = discountValue
          discountAmount = (originalPrice * discountValue) / 100
          discountedPrice = originalPrice - discountAmount
        } else {
          if (discountValue < 0 || discountValue > originalPrice) {
            throw new Error('Discount amount cannot be negative or greater than the original price')
          }
          discountAmount = discountValue
          discountPercentage = (discountValue / originalPrice) * 100
          discountedPrice = originalPrice - discountAmount
        }

        // Path userId: store owner (getQueryUserId for managers)
        const userId = (await getQueryUserId()) ?? authStore.currentUser.uid
        const storeId = await getCurrentStoreId()
        if (!storeId) {
          throw new Error('No store selected')
        }

        // Update item in Firestore
        // Use hierarchical path: users/{userId}/stores/{storeId}/inventoryItems/{itemId}
        const itemRef = getInventoryItemDocument(db, userId, storeId, itemId)
        await updateDoc(itemRef, {
          discountPercentage,
          discountAmount,
          originalPrice: originalPrice,
          discountedPrice: Math.round(discountedPrice * 100) / 100, // Round to 2 decimal places
          updatedAt: serverTimestamp(),
        })

        // Update local state
        const index = folderItems.findIndex((i) => i.id === itemId)
        if (index > -1 && folderItems[index]) {
          folderItems[index].discountPercentage = discountPercentage
          folderItems[index].discountAmount = discountAmount
          folderItems[index].originalPrice = originalPrice
          folderItems[index].discountedPrice = Math.round(discountedPrice * 100) / 100
          folderItems[index].updatedAt = new Date()
        }

        const itemNameForLog = item.name ?? item.brand ?? item.model ?? itemId
        const userDisplayNameDiscount = await getCurrentUserDisplayName().catch(() => 'Unknown')
        await logActivity({
          action: 'updated',
          entityType: 'item',
          entityId: itemId,
          entityName: `Discount on ${String(itemNameForLog)}`,
          storeId,
          userId: authStore.currentUser!.uid,
          userDisplayName: userDisplayNameDiscount,
          details: {
            facts: [
              { label: 'Discount', value: discountPercentage ? `${discountPercentage}%` : null },
              { label: 'Amount off', value: discountAmount ?? null, money: true },
            ],
            changes: [
              {
                label: 'Selling price',
                from: originalPrice ?? null,
                to: Math.round(discountedPrice * 100) / 100,
                money: true,
              },
            ],
            link: { label: 'Open category', path: `/inventory/${folderId}` },
          },
        }).catch((e) => console.warn('[inventory] Activity log write failed:', e))

        return {
          discountPercentage,
          discountAmount,
          originalPrice,
          discountedPrice: Math.round(discountedPrice * 100) / 100,
        }
      } catch (error: any) {
        console.error('Error applying discount:', error)
        throw new Error(error.message || 'Failed to apply discount')
      }
    },

    // Apply discount to multiple items (bulk)
    async applyBulkDiscount(
      folderId: string,
      itemIds: string[],
      discountType: 'percentage' | 'amount',
      discountValue: number
    ) {
      const db = useFirestore().getFirestoreInstance()
      if (!db) {
        throw new Error(CLOUD_UNAVAILABLE_MESSAGE)
      }

      const authStore = useAuthStore()
      if (!authStore.currentUser) {
        throw new Error('User must be authenticated to apply discounts')
      }

      // Check permissions - super admins and staff granted products.edit can apply discounts
      const userStore = useUserStore()
      if (!userStore.userData) {
        await userStore.fetchUserData(authStore.currentUser.uid)
      }
      if (userStore.userData?.role === 'staff') {
        const staffStore = useStaffStore()
        const staffMember = await staffStore.fetchCurrentStaffMember()
        const permissions = staffMember ? resolveStaffPermissions(staffMember) : null
        if (!permissions || !getPermissionAction(permissions, 'products', 'edit')) {
          throw new Error('You do not have permission to apply discounts.')
        }
      }

      try {
        const folderItems = this.items[folderId] || []
        const updates: Array<{
          itemId: string
          discountPercentage?: number
          discountAmount?: number
          originalPrice: number
          discountedPrice: number
        }> = []

        // Calculate discounts for all items
        for (const itemId of itemIds) {
          const item = folderItems.find((i) => i.id === itemId)
          if (!item) continue

          // Skip sold items
          if (item.dateOut) {
            const dateOutValue = item.dateOut
            const hasDateOut =
              dateOutValue !== null && dateOutValue !== undefined && dateOutValue !== ''
            if (hasDateOut) continue
          }

          const originalPrice = item.originalPrice || this.getItemPrice(item)
          if (!originalPrice || originalPrice <= 0) continue

          let discountPercentage: number | undefined
          let discountAmount: number | undefined
          let discountedPrice: number

          if (discountType === 'percentage') {
            if (discountValue < 0 || discountValue > 100) continue
            discountPercentage = discountValue
            discountAmount = (originalPrice * discountValue) / 100
            discountedPrice = originalPrice - discountAmount
          } else {
            if (discountValue < 0 || discountValue > originalPrice) continue
            discountAmount = discountValue
            discountPercentage = (discountValue / originalPrice) * 100
            discountedPrice = originalPrice - discountAmount
          }

          updates.push({
            itemId,
            discountPercentage,
            discountAmount,
            originalPrice,
            discountedPrice: Math.round(discountedPrice * 100) / 100,
          })
        }

        // Path userId: store owner (getQueryUserId for managers)
        const userId = (await getQueryUserId()) ?? authStore.currentUser.uid
        const storeId = await getCurrentStoreId()
        if (!storeId) {
          throw new Error('No store selected')
        }

        // Apply updates in batch
        const batch = updates.map(
          ({ itemId, discountPercentage, discountAmount, originalPrice, discountedPrice }) => {
            // Use hierarchical path: users/{userId}/stores/{storeId}/inventoryItems/{itemId}
            const itemRef = getInventoryItemDocument(db, userId, storeId, itemId)
            return updateDoc(itemRef, {
              discountPercentage,
              discountAmount,
              originalPrice,
              discountedPrice,
              updatedAt: serverTimestamp(),
            })
          }
        )

        await Promise.all(batch)

        // Update local state
        updates.forEach(
          ({ itemId, discountPercentage, discountAmount, originalPrice, discountedPrice }) => {
            const index = folderItems.findIndex((i) => i.id === itemId)
            if (index > -1 && folderItems[index]) {
              folderItems[index].discountPercentage = discountPercentage
              folderItems[index].discountAmount = discountAmount
              folderItems[index].originalPrice = originalPrice
              folderItems[index].discountedPrice = discountedPrice
              folderItems[index].updatedAt = new Date()
            }
          }
        )

        const storeIdBulk = await getCurrentStoreId()
        if (storeIdBulk) {
          const userDisplayNameBulk = await getCurrentUserDisplayName().catch(() => 'Unknown')
          await logActivity({
            action: 'updated',
            entityType: 'items_batch',
            entityId: folderId,
            entityName: `Discount applied to ${updates.length} item${
              updates.length !== 1 ? 's' : ''
            }`,
            storeId: storeIdBulk,
            userId: authStore.currentUser!.uid,
            userDisplayName: userDisplayNameBulk,
          }).catch((e) => console.warn('[inventory] Activity log write failed:', e))
        }

        return updates.length
      } catch (error: any) {
        console.error('Error applying bulk discount:', error)
        throw new Error(error.message || 'Failed to apply bulk discount')
      }
    },

    /**
     * Sets or adjusts the unit/cost price of many items. The server (POST
     * /api/inventory/bulk-price) checks access, skips sold/loaned/held items and writes each
     * batch in one transaction; larger selections go in batches of BULK_PRICE_MAX_ITEMS.
     */
    async applyBulkPriceChange(
      folderId: string,
      target:
        | { itemIds: string[]; change: import('~/utils/inventory-bulk-price').BulkPriceChange }
        | { updates: Array<{ itemId: string; unitPrice?: number; costPrice?: number }> }
    ): Promise<{ updated: number; skipped: Record<string, number> }> {
      noteInventoryChanged()
      assertPlanWritable()
      const { BULK_PRICE_MAX_ITEMS, planBulkPriceChange } = await import(
        '~/utils/inventory-bulk-price'
      )
      type Change = import('~/utils/inventory-bulk-price').BulkPriceChange
      const perItem = 'updates' in target
      const itemIds = perItem ? target.updates.map((u) => u.itemId) : target.itemIds
      const perItemChange = new Map<string, Change>(
        perItem
          ? target.updates.map((u) => [
              u.itemId,
              {
                ...(u.unitPrice !== undefined && {
                  unitPrice: { mode: 'set' as const, value: u.unitPrice },
                }),
                ...(u.costPrice !== undefined && {
                  costPrice: { mode: 'set' as const, value: u.costPrice },
                }),
              },
            ])
          : []
      )
      const folderItems = this.items[folderId] || []
      const patchLocal = (id: string, patch: Record<string, number>) => {
        const index = folderItems.findIndex((i) => i.id === id)
        if (index > -1 && folderItems[index]) {
          folderItems[index] = { ...folderItems[index], ...patch, updatedAt: new Date() }
        }
      }

      const { isDemoModeActive } = await import('~/utils/demo-mode')
      if (isDemoModeActive()) {
        const wanted = new Set(itemIds)
        const all = await this.fetchItemsAllChunked(folderId)
        const summary = planBulkPriceChange(
          all.filter((i) => wanted.has(i.id)) as Array<Record<string, unknown> & { id: string }>,
          perItem ? (id) => perItemChange.get(id) ?? {} : target.change
        )
        const { applyDemoInventoryItemUpdate } = await import('~/utils/demo-bridge')
        for (const plan of summary.toUpdate) {
          patchLocal(plan.id, plan.patch)
          await applyDemoInventoryItemUpdate(plan.id, plan.patch as Partial<InventoryItem>)
        }
        return { updated: summary.toUpdate.length, skipped: summary.skippedByReason }
      }

      const { useSalesApi } = await import('~/composables/useSalesApi')
      const api = useSalesApi()
      let updated = 0
      const skipped: Record<string, number> = {}
      for (let i = 0; i < itemIds.length; i += BULK_PRICE_MAX_ITEMS) {
        const result = await api.bulkUpdatePrices(
          perItem
            ? { folderId, updates: target.updates.slice(i, i + BULK_PRICE_MAX_ITEMS) }
            : { folderId, itemIds: itemIds.slice(i, i + BULK_PRICE_MAX_ITEMS), ...target.change }
        )
        updated += result.updated
        for (const [reason, n] of Object.entries(result.skipped || {})) {
          skipped[reason] = (skipped[reason] ?? 0) + n
        }
        for (const item of result.items || []) patchLocal(item.id, item.patch)
      }

      try {
        const { useStorefrontStore } = await import('~/stores/storefront')
        const sf = useStorefrontStore()
        for (const id of itemIds) {
          const local = folderItems.find((i) => i.id === id)
          if (local) sf.queueItemSync(local, id, folderId)
        }
      } catch {
        /* optional */
      }
      return { updated, skipped }
    },

    // Remove discount from a single item
    async removeDiscount(folderId: string, itemId: string) {
      const db = useFirestore().getFirestoreInstance()
      if (!db) {
        throw new Error(CLOUD_UNAVAILABLE_MESSAGE)
      }

      const authStore = useAuthStore()
      if (!authStore.currentUser) {
        throw new Error('User must be authenticated to remove discounts')
      }

      // Check permissions - super admins and staff granted products.edit can remove discounts
      const userStore = useUserStore()
      if (!userStore.userData) {
        await userStore.fetchUserData(authStore.currentUser.uid)
      }
      if (userStore.userData?.role === 'staff') {
        const staffStore = useStaffStore()
        const staffMember = await staffStore.fetchCurrentStaffMember()
        const permissions = staffMember ? resolveStaffPermissions(staffMember) : null
        if (!permissions || !getPermissionAction(permissions, 'products', 'edit')) {
          throw new Error('You do not have permission to remove discounts.')
        }
      }

      try {
        // Check if item has been sold
        const folderItems = this.items[folderId] || []
        const item = folderItems.find((i) => i.id === itemId)
        if (item) {
          if (item.dateOut) {
            const dateOutValue = item.dateOut
            const hasDateOut =
              dateOutValue !== null && dateOutValue !== undefined && dateOutValue !== ''
            if (hasDateOut) {
              throw new Error('Cannot remove discount from sold items')
            }
          }
        }

        // Path userId: store owner (getQueryUserId for managers)
        const userId = (await getQueryUserId()) ?? authStore.currentUser.uid
        const storeId = await getCurrentStoreId()
        if (!storeId) {
          throw new Error('No store selected')
        }

        // Use hierarchical path: users/{userId}/stores/{storeId}/inventoryItems/{itemId}
        const itemRef = getInventoryItemDocument(db, userId, storeId, itemId)
        await updateDoc(itemRef, {
          discountPercentage: deleteField(),
          discountAmount: deleteField(),
          discountedPrice: deleteField(),
          updatedAt: serverTimestamp(),
          // Keep originalPrice in case we want to restore discount later
        })

        // Update local state
        const index = folderItems.findIndex((i) => i.id === itemId)
        if (index > -1 && folderItems[index]) {
          delete folderItems[index].discountPercentage
          delete folderItems[index].discountAmount
          delete folderItems[index].discountedPrice
          folderItems[index].updatedAt = new Date()
        }

        const itemForLog = folderItems.find((i) => i.id === itemId)
        const itemNameRemove = itemForLog?.name ?? itemForLog?.brand ?? itemForLog?.model ?? itemId
        const userDisplayNameRemove = await getCurrentUserDisplayName().catch(() => 'Unknown')
        await logActivity({
          action: 'updated',
          entityType: 'item',
          entityId: itemId,
          entityName: `Removed discount on ${String(itemNameRemove)}`,
          storeId,
          userId: authStore.currentUser!.uid,
          userDisplayName: userDisplayNameRemove,
          details: {
            facts: [
              {
                label: 'Price now',
                value: (itemForLog?.originalPrice as number | undefined) ?? null,
                money: true,
              },
            ],
            link: { label: 'Open category', path: `/inventory/${folderId}` },
          },
        }).catch((e) => console.warn('[inventory] Activity log write failed:', e))
      } catch (error: any) {
        console.error('Error removing discount:', error)
        throw new Error(error.message || 'Failed to remove discount')
      }
    },

    // Remove discount from multiple items (bulk)
    async removeBulkDiscount(folderId: string, itemIds: string[]) {
      const db = useFirestore().getFirestoreInstance()
      if (!db) {
        throw new Error(CLOUD_UNAVAILABLE_MESSAGE)
      }

      const authStore = useAuthStore()
      if (!authStore.currentUser) {
        throw new Error('User must be authenticated to remove discounts')
      }

      // Check permissions - super admins and staff granted products.edit can remove discounts
      const userStore = useUserStore()
      if (!userStore.userData) {
        await userStore.fetchUserData(authStore.currentUser.uid)
      }
      if (userStore.userData?.role === 'staff') {
        const staffStore = useStaffStore()
        const staffMember = await staffStore.fetchCurrentStaffMember()
        const permissions = staffMember ? resolveStaffPermissions(staffMember) : null
        if (!permissions || !getPermissionAction(permissions, 'products', 'edit')) {
          throw new Error('You do not have permission to remove discounts.')
        }
      }

      // Path userId: store owner (getQueryUserId for managers)
      const userId = (await getQueryUserId()) ?? authStore.currentUser.uid
      const storeId = await getCurrentStoreId()
      if (!storeId) {
        throw new Error('No store selected')
      }

      try {
        const batch = itemIds.map((itemId) => {
          // Use hierarchical path: users/{userId}/stores/{storeId}/inventoryItems/{itemId}
          const itemRef = getInventoryItemDocument(db, userId, storeId, itemId)
          return updateDoc(itemRef, {
            discountPercentage: deleteField(),
            discountAmount: deleteField(),
            discountedPrice: deleteField(),
            updatedAt: serverTimestamp(),
          })
        })

        await Promise.all(batch)

        // Update local state
        const folderItems = this.items[folderId] || []
        itemIds.forEach((itemId) => {
          const index = folderItems.findIndex((i) => i.id === itemId)
          if (index > -1 && folderItems[index]) {
            delete folderItems[index].discountPercentage
            delete folderItems[index].discountAmount
            delete folderItems[index].discountedPrice
            folderItems[index].updatedAt = new Date()
          }
        })

        const userDisplayNameBulkRemove = await getCurrentUserDisplayName().catch(() => 'Unknown')
        await logActivity({
          action: 'updated',
          entityType: 'items_batch',
          entityId: folderId,
          entityName: `Discount removed from ${itemIds.length} item${
            itemIds.length !== 1 ? 's' : ''
          }`,
          storeId,
          userId: authStore.currentUser!.uid,
          userDisplayName: userDisplayNameBulkRemove,
        }).catch((e) => console.warn('[inventory] Activity log write failed:', e))
      } catch (error: any) {
        console.error('Error removing bulk discount:', error)
        throw new Error(error.message || 'Failed to remove bulk discount')
      }
    },
  },
})
