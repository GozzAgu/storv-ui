import { defineStore } from 'pinia'
import {
  addDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type DocumentData,
} from 'firebase/firestore'
import { getCurrentUserDisplayName } from '~/composables/useActivityLog'
import { getCurrentStoreId } from '~/composables/useCurrentStore'
import { useFirestore } from '~/composables/useFirestore'
import {
  getQueryUserId,
  getShopRuleConfirmationsCollection,
  getShopRulesCollection,
  getStoreDocument,
} from '~/composables/useFirestorePaths'
import { useAuthStore } from '~/stores/auth'
import { useStaffStore } from '~/stores/staff'
import { useUserStore } from '~/stores/user'
import {
  cleanShopRuleText,
  rulesToConfirm,
  SHOP_RULE_REMINDER_DEFAULT,
  shopRuleConfirmationId,
  shopRuleReminderMinutes,
  validateShopRuleText,
  type ShopRule,
  type ShopRuleConfirmation,
} from '~/types/shop-rules'
import { shopRuleErrorMessage } from '~/utils/shop-rule-error'

/**
 * Shop rules for the current branch, read and written straight to Firestore (the rules check who
 * may do what). Owners and branch admins load everyone's confirmations, other staff only their
 * own. Demo mode keeps them in memory.
 */

const str = (v: unknown) => (typeof v === 'string' ? v : '')
function iso(v: unknown): string | null {
  const date = (v as { toDate?: () => Date } | null)?.toDate?.()
  return date ? date.toISOString() : null
}

function mapRule(id: string, data: DocumentData): ShopRule {
  return {
    id,
    text: str(data.text),
    version: typeof data.version === 'number' ? data.version : 1,
    active: data.active !== false,
    createdByName: str(data.createdByName),
    createdAt: iso(data.createdAt),
    updatedByName: str(data.updatedByName),
    updatedAt: iso(data.updatedAt),
  }
}

function mapConfirmation(id: string, data: DocumentData): ShopRuleConfirmation {
  return {
    id,
    ruleId: str(data.ruleId),
    version: typeof data.version === 'number' ? data.version : 1,
    text: str(data.text),
    staffUid: str(data.staffUid),
    staffName: str(data.staffName),
    confirmedAt: iso(data.confirmedAt),
  }
}

/** Oldest first, so the list reads in the order it was written. */
function sortRules(rules: ShopRule[]): ShopRule[] {
  return rules.sort((a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? ''))
}

async function demoActive(): Promise<boolean> {
  const { isDemoModeActive } = await import('~/utils/demo-mode')
  return isDemoModeActive()
}

async function demoData(storeId: string) {
  const { getDemoStaff } = await import('~/utils/demo-bridge')
  const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString()
  const rule = (id: string, text: string, days: number): ShopRule => ({
    id,
    text,
    version: 1,
    active: true,
    createdByName: 'Demo owner',
    createdAt: daysAgo(days),
    updatedByName: '',
    updatedAt: null,
  })
  const rules = [
    rule('demo-rule-1', "Never release goods until the money shows in the shop's own account.", 12),
    rule('demo-rule-2', 'No refund after 7 days.', 10),
    rule('demo-rule-3', 'Call me before giving any discount above ₦10,000.', 2),
  ]
  const staff = getDemoStaff(storeId)
  const confirmations = rules.flatMap((r, i) =>
    staff.slice(0, Math.max(0, staff.length - i)).map((person, j) => ({
      id: shopRuleConfirmationId(r.id, 1, person.authUid || person.id),
      ruleId: r.id,
      version: 1,
      text: r.text,
      staffUid: person.authUid || person.id,
      staffName: `${person.firstName} ${person.lastName}`.trim(),
      confirmedAt: daysAgo(Math.max(0, 9 - i * 4 - j * 0.3)),
    }))
  )
  return { rules, confirmations }
}

async function context() {
  const db = useFirestore().getFirestoreInstance()
  const uid = useAuthStore().currentUser?.uid
  const userId = await getQueryUserId()
  const storeId = await getCurrentStoreId()
  if (!db || !uid || !userId || !storeId) throw new Error('Sign in again to use shop rules.')
  return {
    uid,
    storeId,
    storeRef: getStoreDocument(db, userId, storeId),
    rulesCol: getShopRulesCollection(db, userId, storeId),
    confirmationsCol: getShopRuleConfirmationsCollection(db, userId, storeId),
  }
}

async function actorName(): Promise<string> {
  return (await getCurrentUserDisplayName()).slice(0, 120)
}

let loadId = 0
let latestLoad: Promise<void> = Promise.resolve()

export const useShopRulesStore = defineStore('shopRules', {
  state: () => ({
    rules: [] as ShopRule[],
    confirmations: [] as ShopRuleConfirmation[],
    /** How often staff are reminded; 0 is never. */
    reminderMinutes: SHOP_RULE_REMINDER_DEFAULT,
    loading: false,
    error: null as string | null,
    loadedFor: null as string | null,
  }),

  getters: {
    /** Rules the signed-in staff member still has to confirm. */
    toConfirm(state): ShopRule[] {
      const uid = useAuthStore().currentUser?.uid
      return uid ? rulesToConfirm(state.rules, state.confirmations, uid) : []
    },
  },

  actions: {
    /** Resolves once the newest load has finished, even if that isn't the one started here. */
    async fetch(force = false) {
      latestLoad = this.load(force)
      let waitedFor
      do {
        waitedFor = latestLoad
        await waitedFor
      } while (waitedFor !== latestLoad)
    },

    async load(force: boolean) {
      const id = ++loadId
      this.loading = true
      this.error = null
      try {
        if (await demoActive()) {
          const storeId = (await getCurrentStoreId()) || ''
          if (this.loadedFor === storeId) return
          const data = await demoData(storeId)
          if (id !== loadId) return
          this.$patch({ ...data, loadedFor: storeId })
          return
        }
        const { uid, storeId, storeRef, rulesCol, confirmationsCol } = await context()
        const key = `${storeId}:${uid}`
        if (!force && this.loadedFor === key) return
        // Never show one branch's rules under another while the new ones load.
        if (this.loadedFor !== key) this.$patch({ rules: [], confirmations: [], loadedFor: null })
        const seesEveryone =
          useUserStore().isSuperAdmin || useStaffStore().getCurrentStaffMember?.admin === true
        const [store, rules, confirmations] = await Promise.all([
          getDoc(storeRef),
          getDocs(rulesCol),
          getDocs(
            seesEveryone ? confirmationsCol : query(confirmationsCol, where('staffUid', '==', uid))
          ),
        ])
        if (id !== loadId) return
        this.reminderMinutes = shopRuleReminderMinutes(store.data()?.shopRuleReminderMinutes)
        this.rules = sortRules(rules.docs.map((d) => mapRule(d.id, d.data())))
        this.confirmations = confirmations.docs.map((d) => mapConfirmation(d.id, d.data()))
        this.loadedFor = key
      } catch (err) {
        if (id !== loadId) return
        console.error('[shop rules] fetch failed', err)
        this.error = shopRuleErrorMessage(err)
      } finally {
        if (id === loadId) this.loading = false
      }
    },

    /** Owner only: it lives on the branch itself, which nobody else can change. */
    async setReminder(minutes: number) {
      if (!(await demoActive())) {
        const { storeRef } = await context()
        await updateDoc(storeRef, {
          shopRuleReminderMinutes: minutes,
          updatedAt: serverTimestamp(),
        })
      }
      this.reminderMinutes = minutes
    },

    async create(input: string) {
      const problem = validateShopRuleText(input)
      if (problem) throw new Error(problem)
      const text = cleanShopRuleText(input)
      const name = await actorName()
      if (await demoActive()) {
        this.rules.push({
          id: `local-rule-${Date.now()}`,
          text,
          version: 1,
          active: true,
          createdByName: name,
          createdAt: new Date().toISOString(),
          updatedByName: '',
          updatedAt: null,
        })
        return
      }
      const { uid, storeId, rulesCol } = await context()
      await addDoc(rulesCol, {
        storeId,
        text,
        version: 1,
        active: true,
        createdBy: uid,
        createdByName: name,
        createdAt: serverTimestamp(),
      })
      await this.fetch(true)
    },

    /** New wording is a new version, so everyone is asked to confirm again. */
    async updateText(rule: ShopRule, input: string) {
      const problem = validateShopRuleText(input)
      if (problem) throw new Error(problem)
      const text = cleanShopRuleText(input)
      if (text === rule.text) return
      await this.change(rule.id, { text, version: rule.version + 1 })
    },

    async setActive(rule: ShopRule, active: boolean) {
      await this.change(rule.id, { active })
    },

    async change(ruleId: string, changes: Partial<Pick<ShopRule, 'text' | 'version' | 'active'>>) {
      const name = await actorName()
      if (await demoActive()) {
        const row = this.rules.find((r) => r.id === ruleId)
        if (row) {
          Object.assign(row, changes, { updatedByName: name, updatedAt: new Date().toISOString() })
        }
        return
      }
      const { uid, rulesCol } = await context()
      await updateDoc(doc(rulesCol, ruleId), {
        ...changes,
        updatedBy: uid,
        updatedByName: name,
        updatedAt: serverTimestamp(),
      })
      await this.fetch(true)
    },

    async confirm(rule: ShopRule) {
      const name = await actorName()
      if (await demoActive()) {
        const uid = useAuthStore().currentUser?.uid ?? ''
        this.confirmations.push({
          id: shopRuleConfirmationId(rule.id, rule.version, uid),
          ruleId: rule.id,
          version: rule.version,
          text: rule.text,
          staffUid: uid,
          staffName: name,
          confirmedAt: new Date().toISOString(),
        })
        return
      }
      const { uid, storeId, confirmationsCol } = await context()
      const id = shopRuleConfirmationId(rule.id, rule.version, uid)
      try {
        await setDoc(doc(confirmationsCol, id), {
          storeId,
          ruleId: rule.id,
          version: rule.version,
          text: rule.text,
          staffUid: uid,
          staffName: name,
          confirmedAt: serverTimestamp(),
        })
      } catch (err) {
        // Refused when the rule changed since it was loaded, or it's confirmed on another phone.
        await this.fetch(true)
        if (this.confirmations.some((c) => c.id === id)) return
        const latest = this.rules.find((r) => r.id === rule.id)
        if (latest?.version !== rule.version || !latest.active) {
          throw new Error('This rule has just changed. Read the new version, then confirm it.')
        }
        throw err
      }
      await this.fetch(true)
    },
  },
})
