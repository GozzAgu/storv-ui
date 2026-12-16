import { defineStore } from 'pinia'
import {
  addDoc,
  deleteDoc,
  doc,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore'
import { fetchAllOrdered } from '~/utils/firestore-ordered-page'
import { useFirestore } from '~/composables/useFirestore'
import { useAuthStore } from '~/stores/auth'
import {
  getExpensesCollection,
  getQueryUserId,
  getRecurringExpensesCollection,
} from '~/composables/useFirestorePaths'
import { getCurrentStoreId } from '~/composables/useCurrentStore'
import { getCurrentUserDisplayName } from '~/composables/useActivityLog'
import { receiptsScopeStart } from '~/stores/receipts'
import {
  addMonths,
  expandRecurringExpenses,
  isExpenseCategory,
  isMonthKey,
  recurringStopMonth,
  toDayKey,
  toMonthKey,
  validateExpenseInput,
  type Expense,
  type ExpenseInput,
  type RecurringExpense,
} from '~/types/expenses'

/**
 * Business expenses for the current branch, read and written straight to Firestore (the rules
 * check who may do what). Loads the same 13 months the profit and loss page reads sales for.
 * Demo mode keeps them in memory.
 */

function iso(v: unknown): string | null {
  if (!v) return null
  if (typeof v === 'object' && v !== null && 'toDate' in v) {
    const fn = (v as { toDate: unknown }).toDate
    if (typeof fn === 'function') return (fn.call(v) as Date).toISOString()
  }
  if (v instanceof Date) return v.toISOString()
  if (typeof v === 'string') return v
  return null
}
const str = (v: unknown) => (typeof v === 'string' ? v : '')

export function mapExpenseDoc(id: string, data: DocumentData): Expense {
  return {
    id,
    storeId: str(data.storeId),
    category: isExpenseCategory(data.category) ? data.category : 'other',
    amount: typeof data.amount === 'number' && Number.isFinite(data.amount) ? data.amount : 0,
    spentOn: str(data.spentOn),
    note: str(data.note),
    createdByName: str(data.createdByName),
    createdAt: iso(data.createdAt),
    updatedByName: str(data.updatedByName),
    updatedAt: iso(data.updatedAt),
  }
}

export function mapRecurringExpenseDoc(id: string, data: DocumentData): RecurringExpense {
  const day = typeof data.dayOfMonth === 'number' ? Math.trunc(data.dayOfMonth) : 1
  return {
    id,
    storeId: str(data.storeId),
    category: isExpenseCategory(data.category) ? data.category : 'other',
    amount: typeof data.amount === 'number' && Number.isFinite(data.amount) ? data.amount : 0,
    note: str(data.note),
    dayOfMonth: Math.min(31, Math.max(1, day)),
    startMonth: isMonthKey(data.startMonth) ? data.startMonth : '',
    endMonth: isMonthKey(data.endMonth) ? data.endMonth : '',
    createdByName: str(data.createdByName),
    createdAt: iso(data.createdAt),
    updatedByName: str(data.updatedByName),
    updatedAt: iso(data.updatedAt),
  }
}

/** Still-running ones first, then by amount (biggest costs at the top). */
function sortRecurring(list: RecurringExpense[]): RecurringExpense[] {
  const running = (r: RecurringExpense) => (r.endMonth ? 1 : 0)
  return list.sort((a, b) => running(a) - running(b) || b.amount - a.amount)
}

/** Newest first; same day by when it was entered. */
function sortExpenses(list: Expense[]): Expense[] {
  return list.sort(
    (a, b) =>
      b.spentOn.localeCompare(a.spentOn) || (b.createdAt ?? '').localeCompare(a.createdAt ?? '')
  )
}

function cleanInput(input: ExpenseInput): ExpenseInput {
  const error = validateExpenseInput(input)
  if (error) throw new Error(error)
  return {
    category: input.category,
    amount: Math.round(Number(input.amount) * 100) / 100,
    spentOn: input.spentOn,
    note: input.note.trim(),
  }
}

/** Its first payment day, for checking an edit with the one-off rules. */
function recurringDayInFirst(r: RecurringExpense): string {
  return `${r.startMonth}-01`
}

async function actorName(): Promise<string> {
  return (await getCurrentUserDisplayName()).slice(0, 120)
}

/** A month of sample running costs so the demo's profit and loss has something to show. */
function demoExpenses(storeId: string): Expense[] {
  const now = new Date()
  const rows: Array<[number, Expense['category'], number, string]> = [
    [0, 'power_fuel', 45000, 'Generator diesel'],
    [0, 'internet_airtime', 12000, 'Data bundle'],
    [-1, 'power_fuel', 38000, 'Generator diesel'],
    [-1, 'marketing', 25000, 'Instagram ads'],
    [-1, 'bank_charges', 6500, 'POS charges'],
  ]
  return sortExpenses(
    rows.map(([monthOffset, category, amount, note], i) => {
      const day = new Date(now.getFullYear(), now.getMonth() + monthOffset, 2 + i)
      const spentOn = toDayKey(day > now ? now : day)
      return {
        id: `demo-exp-${i}`,
        storeId,
        category,
        amount,
        spentOn,
        note,
        createdByName: 'Demo owner',
        createdAt: null,
        updatedByName: '',
        updatedAt: null,
      }
    })
  )
}

/** Rent and salaries repeat every month in the demo, from two months ago. */
function demoRecurring(storeId: string): RecurringExpense[] {
  const start = addMonths(toMonthKey(new Date()), -2)
  const base = {
    storeId,
    endMonth: '',
    startMonth: start,
    createdByName: 'Demo owner',
    createdAt: null,
    updatedByName: '',
    updatedAt: null,
  }
  return [
    {
      ...base,
      id: 'demo-rec-rent',
      category: 'rent',
      amount: 250000,
      note: 'Shop rent',
      dayOfMonth: 1,
    },
    {
      ...base,
      id: 'demo-rec-salaries',
      category: 'salaries',
      amount: 180000,
      note: 'Two sales staff',
      dayOfMonth: 1,
    },
  ]
}

/** The earliest day to load: an explicit date, the full history (`null`), or the last 13 months. */
function expenseSinceDate(since: Date | null | undefined, loaded: string | undefined): Date | null {
  if (since !== undefined) return since
  if (loaded === '') return null
  if (loaded) {
    const [y, m, d] = loaded.split('-').map(Number) as [number, number, number]
    return new Date(y, m - 1, d)
  }
  return receiptsScopeStart('year')
}

async function writeContext(action: string) {
  const db = useFirestore().getFirestoreInstance()
  const uid = useAuthStore().currentUser?.uid
  const userId = await getQueryUserId()
  const storeId = (await getCurrentStoreId()) || ''
  if (!db || !uid || !userId || !storeId) throw new Error(`Sign in again to ${action}.`)
  return { db, uid, userId, storeId, col: getRecurringExpensesCollection(db, userId, storeId) }
}

export const useExpensesStore = defineStore('expenses', {
  state: () => ({
    expenses: [] as Expense[],
    recurring: [] as RecurringExpense[],
    loading: false,
    error: null as string | null,
    lastFetchedStoreId: null as string | null,
    /**
     * Earliest `spentOn` day loaded for this store. `''` means the full history.
     * `undefined` means nothing has been loaded yet.
     */
    fetchedExpenseSince: undefined as string | undefined,
  }),

  getters: {
    /** One-off expenses plus each month's share of the repeating ones, newest first. */
    allExpenses(state): Expense[] {
      return sortExpenses([
        ...state.expenses,
        ...expandRecurringExpenses(state.recurring, new Date()),
      ])
    },
  },

  actions: {
    /**
     * Loads expenses from `since`, or the last 13 months when `since` is omitted.
     * Pass `null` for the full history. A later call never narrows what is already loaded,
     * and a forced refresh keeps the wider window.
     */
    async fetchExpenses(force = false, since?: Date | null) {
      const storeId = (await getCurrentStoreId()) || ''
      const { isDemoModeActive } = await import('~/utils/demo-mode')
      if (isDemoModeActive()) {
        if (this.lastFetchedStoreId !== storeId) {
          this.expenses = demoExpenses(storeId)
          this.recurring = sortRecurring(demoRecurring(storeId))
          this.lastFetchedStoreId = storeId
        }
        return
      }
      const db = useFirestore().getFirestoreInstance()
      const authStore = useAuthStore()
      const userId = await getQueryUserId()
      if (!db || !authStore.currentUser || !userId || !storeId) {
        this.expenses = []
        this.recurring = []
        return
      }
      const requested = expenseSinceDate(since, this.fetchedExpenseSince)
      const sinceKey = requested ? toDayKey(requested) : ''
      const alreadyWide =
        this.lastFetchedStoreId === storeId &&
        this.fetchedExpenseSince !== undefined &&
        (this.fetchedExpenseSince === '' ||
          (sinceKey !== '' && this.fetchedExpenseSince <= sinceKey))
      if (!force && alreadyWide) return
      this.loading = true
      this.error = null
      try {
        // Repeating ones are few and all count, however long ago they started
        const [rows, recurring] = await Promise.all([
          fetchAllOrdered(getExpensesCollection(db, userId, storeId), {
            orderField: 'spentOn',
            filters: sinceKey ? [where('spentOn', '>=', sinceKey)] : [],
            map: (id, data) => mapExpenseDoc(id, data),
          }),
          fetchAllOrdered(getRecurringExpensesCollection(db, userId, storeId), {
            orderField: 'startMonth',
            map: (id, data) => mapRecurringExpenseDoc(id, data),
          }),
        ])
        this.expenses = sortExpenses(rows)
        this.recurring = sortRecurring(recurring.filter((r) => r.startMonth))
        this.lastFetchedStoreId = storeId
        this.fetchedExpenseSince = sinceKey
      } catch (err) {
        console.error('[expenses] fetch failed', err)
        this.error = 'We couldn’t load expenses.'
      } finally {
        this.loading = false
      }
    },

    async create(input: ExpenseInput) {
      const clean = cleanInput(input)
      const storeId = (await getCurrentStoreId()) || ''
      const name = await actorName()
      const { isDemoModeActive } = await import('~/utils/demo-mode')
      if (isDemoModeActive()) {
        this.expenses = sortExpenses([
          {
            id: `local-exp-${Date.now()}`,
            storeId,
            ...clean,
            createdByName: name,
            createdAt: new Date().toISOString(),
            updatedByName: '',
            updatedAt: null,
          },
          ...this.expenses,
        ])
        return
      }
      const db = useFirestore().getFirestoreInstance()
      const uid = useAuthStore().currentUser?.uid
      const userId = await getQueryUserId()
      if (!db || !uid || !userId || !storeId) throw new Error('Sign in again to record expenses.')
      await addDoc(getExpensesCollection(db, userId, storeId), {
        storeId,
        ...clean,
        createdBy: uid,
        createdByName: name,
        createdAt: serverTimestamp(),
      })
      await this.fetchExpenses(true)
    },

    async update(id: string, input: ExpenseInput) {
      const clean = cleanInput(input)
      const name = await actorName()
      const { isDemoModeActive } = await import('~/utils/demo-mode')
      if (isDemoModeActive()) {
        const row = this.expenses.find((e) => e.id === id)
        if (row) {
          Object.assign(row, clean, { updatedByName: name, updatedAt: new Date().toISOString() })
          sortExpenses(this.expenses)
        }
        return
      }
      const db = useFirestore().getFirestoreInstance()
      const uid = useAuthStore().currentUser?.uid
      const userId = await getQueryUserId()
      const storeId = (await getCurrentStoreId()) || ''
      if (!db || !uid || !userId || !storeId) throw new Error('Sign in again to edit expenses.')
      await updateDoc(doc(getExpensesCollection(db, userId, storeId), id), {
        ...clean,
        updatedBy: uid,
        updatedByName: name,
        updatedAt: serverTimestamp(),
      })
      await this.fetchExpenses(true)
    },

    async remove(id: string) {
      const { isDemoModeActive } = await import('~/utils/demo-mode')
      if (!isDemoModeActive()) {
        const db = useFirestore().getFirestoreInstance()
        const userId = await getQueryUserId()
        const storeId = (await getCurrentStoreId()) || ''
        if (!db || !userId || !storeId) throw new Error('Sign in again to remove expenses.')
        await deleteDoc(doc(getExpensesCollection(db, userId, storeId), id))
      }
      this.expenses = this.expenses.filter((e) => e.id !== id)
    },

    /** Starts a repeating expense: `input.spentOn` is the first payment day. */
    async createRecurring(input: ExpenseInput) {
      const clean = cleanInput(input)
      const name = await actorName()
      const fields = {
        category: clean.category,
        amount: clean.amount,
        note: clean.note,
        dayOfMonth: Number(clean.spentOn.slice(8, 10)),
        startMonth: clean.spentOn.slice(0, 7),
        endMonth: '',
      }
      const { isDemoModeActive } = await import('~/utils/demo-mode')
      if (isDemoModeActive()) {
        const storeId = (await getCurrentStoreId()) || ''
        this.recurring = sortRecurring([
          ...this.recurring,
          {
            id: `local-rec-${Date.now()}`,
            storeId,
            ...fields,
            createdByName: name,
            createdAt: new Date().toISOString(),
            updatedByName: '',
            updatedAt: null,
          },
        ])
        return
      }
      const { uid, storeId, col } = await writeContext('record expenses')
      await addDoc(col, {
        storeId,
        ...fields,
        createdBy: uid,
        createdByName: name,
        createdAt: serverTimestamp(),
      })
      await this.fetchExpenses(true)
    },

    /**
     * Changes a repeating expense from this month on. Earlier months keep the old amount: the
     * old one ends last month and a new one starts this month. A note-only change, or one that
     * hasn't started yet, is changed in place.
     */
    async updateRecurring(id: string, input: Pick<ExpenseInput, 'category' | 'amount' | 'note'>) {
      const current = this.recurring.find((r) => r.id === id)
      if (!current) throw new Error('That repeating expense was removed. Refresh and try again.')
      const clean = cleanInput({ ...input, spentOn: recurringDayInFirst(current) })
      const name = await actorName()
      const thisMonth = toMonthKey(new Date())
      const inPlace =
        current.startMonth >= thisMonth ||
        (clean.category === current.category && clean.amount === current.amount)
      const changes = { category: clean.category, amount: clean.amount, note: clean.note }
      const { isDemoModeActive } = await import('~/utils/demo-mode')
      if (isDemoModeActive()) {
        const now = new Date().toISOString()
        if (inPlace) {
          Object.assign(current, changes, { updatedByName: name, updatedAt: now })
        } else {
          this.recurring.push({
            ...current,
            ...changes,
            id: `local-rec-${Date.now()}`,
            startMonth: thisMonth,
            createdByName: name,
            createdAt: now,
            updatedByName: '',
            updatedAt: null,
          })
          Object.assign(current, {
            endMonth: addMonths(thisMonth, -1),
            updatedByName: name,
            updatedAt: now,
          })
        }
        sortRecurring(this.recurring)
        return
      }
      const { db, uid, storeId, col } = await writeContext('edit expenses')
      const stamp = { updatedBy: uid, updatedByName: name, updatedAt: serverTimestamp() }
      if (inPlace) {
        await updateDoc(doc(col, id), { ...changes, ...stamp })
      } else {
        const batch = writeBatch(db)
        batch.update(doc(col, id), { endMonth: addMonths(thisMonth, -1), ...stamp })
        batch.set(doc(col), {
          storeId,
          ...changes,
          dayOfMonth: current.dayOfMonth,
          startMonth: thisMonth,
          endMonth: current.endMonth,
          createdBy: uid,
          createdByName: name,
          createdAt: serverTimestamp(),
        })
        await batch.commit()
      }
      await this.fetchExpenses(true)
    },

    /** Stops it repeating; months already paid stay counted. */
    async stopRecurring(id: string) {
      const current = this.recurring.find((r) => r.id === id)
      if (!current) return
      const endMonth = recurringStopMonth(current)
      // It never counted, so there is nothing to keep
      if (endMonth === null) return this.removeRecurring(id)
      const name = await actorName()
      const { isDemoModeActive } = await import('~/utils/demo-mode')
      if (isDemoModeActive()) {
        Object.assign(current, {
          endMonth,
          updatedByName: name,
          updatedAt: new Date().toISOString(),
        })
        sortRecurring(this.recurring)
        return
      }
      const { uid, col } = await writeContext('stop expenses')
      await updateDoc(doc(col, id), {
        endMonth,
        updatedBy: uid,
        updatedByName: name,
        updatedAt: serverTimestamp(),
      })
      await this.fetchExpenses(true)
    },

    /** Deletes it from every month, past ones included. */
    async removeRecurring(id: string) {
      const { isDemoModeActive } = await import('~/utils/demo-mode')
      if (!isDemoModeActive()) {
        const { col } = await writeContext('remove expenses')
        await deleteDoc(doc(col, id))
      }
      this.recurring = this.recurring.filter((r) => r.id !== id)
    },

    clearForStoreSwitch() {
      this.recurring = []
      this.expenses = []
      this.lastFetchedStoreId = null
      this.fetchedExpenseSince = undefined
      this.error = null
    },
  },
})
