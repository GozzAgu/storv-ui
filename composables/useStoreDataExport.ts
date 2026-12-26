import {
  DATA_EXPORT_DATASETS,
  type DataExportBook,
  type DataExportDataset,
  type DataExportPage,
} from '~/utils/data-export-catalog'
import {
  buildDatasetSheets,
  buildDetailsSheet,
  buildExportWorkbook,
  type ExportSheet,
} from '~/utils/data-export-workbook'
import { getQueryUserId } from '~/composables/useFirestorePaths'
import { resolveBusinessNameFromUserData } from '~/utils/receipt-business-name'
import type { InventoryFolder, InventoryItem } from '~/stores/inventory'

type ExportRow = Record<string, unknown>

export interface DataExportResult {
  blob: Blob
  filename: string
  branches: number
  records: number
}

const AT_ONCE = 4
const TRIES = 3

const statusOf = (error: unknown) =>
  (error as { statusCode?: number; status?: number })?.statusCode ??
  (error as { status?: number })?.status

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Settings → Data export: everything the business has recorded, in one ZIP of Excel files with a
 * folder per branch. A record that can't be read stops the export, so a file that downloads is
 * never quietly missing something.
 */
export function useStoreDataExport() {
  const userStore = useUserStore()
  const storesStore = useStoresStore()
  const { authFetch } = useAuthenticatedFetch()

  const exporting = ref(false)
  const exportStatus = ref('')

  async function readPage(
    ownerUserId: string,
    storeId: string,
    dataset: DataExportDataset,
    cursor: string | null
  ): Promise<DataExportPage> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await authFetch<DataExportPage>('/api/workspace/export', {
          query: { ownerUserId, storeId, dataset: dataset.key, ...(cursor && { cursor }) },
          retry: 0,
        })
      } catch (error) {
        const status = statusOf(error)
        const passing = !status || status === 429 || status >= 500
        if (!passing || attempt >= TRIES) throw error
        await pause(status === 429 ? 15_000 : attempt * 1_000)
      }
    }
  }

  /** Every record of one kind, or null when this person may not see that kind. */
  async function readAll(
    ownerUserId: string,
    storeId: string,
    dataset: DataExportDataset,
    demo: boolean
  ): Promise<ExportRow[] | null> {
    if (demo) {
      const { readDemoExport } = await import('~/utils/data-export-demo')
      return readDemoExport(dataset, storeId)
    }
    const records: ExportRow[] = []
    let cursor: string | null = null
    try {
      do {
        const page: DataExportPage = await readPage(ownerUserId, storeId, dataset, cursor)
        records.push(...page.records)
        cursor = page.next
      } while (cursor)
    } catch (error) {
      if (statusOf(error) === 403 && !userStore.isSuperAdmin) return null
      console.error('[data-export]', dataset.key, error)
      throw new Error(
        `We couldn't read "${dataset.sheet}", so nothing was downloaded. Check your connection and try again.`
      )
    }
    return records
  }

  async function exportAllData(storeIds: string[]): Promise<DataExportResult> {
    exporting.value = true
    try {
      const { isDemoModeActive } = await import('~/utils/demo-mode')
      const demo = isDemoModeActive()
      const ownerUserId = (await getQueryUserId()) ?? ''
      if (!ownerUserId && !demo) throw new Error('Sign in again to export your data.')
      const branches = storesStore.stores.filter((store) => storeIds.includes(store.id))
      if (!branches.length) throw new Error('Pick a branch to export.')

      const isOwner = userStore.isSuperAdmin
      const businessName = resolveBusinessNameFromUserData(userStore.userData)
      const [{ default: JSZip }, XLSX, inventory] = await Promise.all([
        import('jszip'),
        import('xlsx'),
        import('~/utils/store-data-export'),
      ])
      const zip = new JSZip()
      const day = new Date().toISOString().slice(0, 10)
      const rootName = `Storvv export ${day}`
      const root = zip.folder(rootName)!
      const usedFolders = new Set<string>()

      const names = new Map(storesStore.stores.map((store) => [store.id, store.name]))
      if (isOwner && userStore.userData?.name) names.set(ownerUserId, userStore.userData.name)

      /** Product columns the shop set up on its categories, stored under their name or their id. */
      const ownColumns = new Map<string, string>()

      const summary: string[] = []
      let total = 0

      /** Reads a set of datasets a few at a time, reporting progress. */
      async function readSet(datasets: DataExportDataset[], storeId: string, title: string) {
        const results = new Map<string, ExportRow[] | null>()
        const queue = [...datasets]
        await Promise.all(
          Array.from({ length: AT_ONCE }, async () => {
            for (let next = queue.shift(); next; next = queue.shift()) {
              exportStatus.value = `${title}: ${next.sheet} (${results.size + 1} of ${
                datasets.length
              })`
              results.set(next.key, await readAll(ownerUserId, storeId, next, demo))
            }
          })
        )
        return results
      }

      async function writeBooks(
        folder: import('jszip'),
        datasets: DataExportDataset[],
        results: Map<string, ExportRow[] | null>,
        extra: Partial<Record<DataExportBook, ExportSheet[]>> = {}
      ) {
        const books = new Map<DataExportBook, ExportSheet[]>()
        for (const [book, sheets] of Object.entries(extra)) {
          books.set(book as DataExportBook, [...sheets])
        }
        for (const dataset of datasets) {
          const records = results.get(dataset.key) ?? null
          total += records?.length ?? 0
          if (records === null) {
            summary.push(`  ${dataset.sheet}: not included, you do not have access`)
          } else if (records.length) summary.push(`  ${dataset.sheet}: ${records.length}`)
          const sheets = buildDatasetSheets(
            dataset,
            records ?? [],
            names,
            dataset.key === 'inventoryItems' ? ownColumns : undefined
          )
          if (sheets.length)
            books.set(dataset.book, [...(books.get(dataset.book) ?? []), ...sheets])
        }
        for (const [book, sheets] of books) {
          const workbook = await buildExportWorkbook(sheets)
          folder.file(`${book}.xlsx`, XLSX.write(workbook, { bookType: 'xlsx', type: 'array' }))
        }
      }

      const perBranch = DATA_EXPORT_DATASETS.filter(
        (dataset) => dataset.scope === 'store' && (isOwner || dataset.staff)
      )
      for (const branch of branches) {
        const results = await readSet(perBranch, branch.id, branch.name)
        const folders = (results.get('inventoryFolders') ?? []) as unknown as InventoryFolder[]
        const items = (results.get('inventoryItems') ?? []) as unknown as InventoryItem[]
        for (const folder of folders) {
          names.set(folder.id, folder.name)
          for (const field of folder.template?.fields ?? []) {
            for (const key of [field.name, field.id]) {
              if (key && key !== 'id') ownColumns.set(key, field.label || field.name)
            }
          }
        }
        for (const row of results.get('departments') ?? []) {
          names.set(String(row.id), String(row.name ?? ''))
        }
        for (const person of results.get('staff') ?? []) {
          const name = [person.firstName, person.lastName].filter(Boolean).join(' ')
          for (const id of [person.id, person.authUid]) if (id && name) names.set(String(id), name)
        }

        exportStatus.value = `${branch.name}: making the Excel files`
        const folder = root.folder(inventory.uniqueFolderPath(branch.name, usedFolders))!
        summary.push('', branch.name)
        await writeBooks(folder, perBranch, results)
        if (folders.length) {
          const itemsByFolder: Record<string, InventoryItem[]> = {}
          for (const item of items) (itemsByFolder[item.folderId] ??= []).push(item)
          await inventory.addInventoryFolders(
            folder.folder('Products by category')!,
            folders,
            itemsByFolder,
            {
              storeName: businessName,
              branchName: branch.name,
            }
          )
        }
      }

      if (isOwner) {
        const shared = DATA_EXPORT_DATASETS.filter((dataset) => dataset.scope === 'owner')
        const results = await readSet(shared, '', 'Whole business')
        summary.push('', 'Whole business')
        for (const member of results.get('loyaltyMembers') ?? []) {
          names.set(String(member.id), String(member.name ?? ''))
        }
        const details = userStore.userData?.storeDetails
        await writeBooks(root, shared, results, {
          ...(details && { Business: [buildDetailsSheet({ ...details })] }),
        })
      }

      root.file(
        'READ ME FIRST.txt',
        [
          'Storvv data export',
          `Business: ${businessName}`,
          `Made on: ${new Date().toLocaleString()}`,
          '',
          'Each branch has its own folder of Excel files.',
          'Amounts are in your shop currency. Dates are written year-month-day.',
          'Photos, links and record ids are left out.',
          ...(isOwner ? [] : ['Only what you can see in Storvv is included.']),
          'Passwords, approval PINs and payment connection codes are never exported.',
          '',
          'What is inside, and how many records:',
          ...summary,
        ].join('\r\n')
      )

      exportStatus.value = 'Packing the file'
      const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' })
      return {
        blob,
        filename: `${rootName.toLowerCase().replace(/ /g, '-')}.zip`,
        branches: branches.length,
        records: total,
      }
    } finally {
      exporting.value = false
      exportStatus.value = ''
    }
  }

  return { exporting, exportStatus, exportAllData }
}
