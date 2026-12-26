import { collection, doc, setDoc, getDoc, updateDoc, serverTimestamp } from 'firebase/firestore'
import { useFirestore } from './useFirestore'
import { PERMISSION_DENIED_MESSAGE, CLOUD_UNAVAILABLE_MESSAGE } from '~/utils/cloud-user-messages'
import type { SubscriptionAddOnEntry, SubscriptionPlan, TrialEndsAt } from '~/types/subscription'
import type { PlanViewOnlyReason } from '~/utils/plan-access'
import type { SubscriptionBillingCycle } from '~/types/subscription-billing'
import type { WarrantySettings } from '~/utils/warranty'
import type { UserPreferences } from '~/composables/usePreferences'
import type { BusinessCapability, ExperienceMode } from '~/types/business-experience'
import { sanitizeUserData } from '~/utils/sanitize-user-data'
import { getFirebaseClientAuth } from '~/utils/firebase-client-auth'
import { fetchOwnerWorkspaceContext, ownerContextToUserData } from '~/utils/owner-workspace-context'

export interface StoreSettings {
  inventory?: {
    lowStockThreshold?: number
    autoReorder?: boolean
    defaultCategory?: string
  }
  receipt?: {
    prefix?: string
    nextNumber?: number
    autoPrint?: boolean
    /** Printed / emailed receipts; set from Profile (super admin). */
    salesTerms?: string
    refundPolicy?: string
    warrantyPolicy?: string
  }
  payment?: {
    paymentMethods?: string[]
  }
  /** Which operations pages the shop uses. */
  operations?: { cashUp?: boolean; stocktake?: boolean; debtors?: boolean }
  /** How long sold items are covered; read it with resolveWarrantySettings. */
  warranty?: WarrantySettings
}

export interface StoreDetails {
  storeName: string
  storeAddress?: string
  storePhone?: string
  storeEmail?: string
  storeDescription?: string
  /** Adaptive experience: solo (simple) or business (full). Omit → business. */
  experienceMode?: ExperienceMode
  /** Progressive unlock for solo accounts (e.g. staffManagement). */
  enabledCapabilities?: BusinessCapability[]
  /** Set when a new account explicitly chose an experience during onboarding. */
  onboardingExperienceChosen?: boolean
  settings?: StoreSettings
}

export interface UserData {
  uid: string
  email: string
  name: string
  role: 'superAdmin' | 'admin' | 'user' | 'staff'
  subscription: SubscriptionPlan
  subscriptionBillingCycle?: SubscriptionBillingCycle
  /** Paystack auto-renew lifecycle: active, past_due, canceled, none. */
  subscriptionStatus?: 'active' | 'past_due' | 'canceled' | 'none'
  /** ISO date when the current paid period ends (next Paystack charge). */
  subscriptionCurrentPeriodEnd?: string
  /** Enterprise extra stores / staff seats, written by the billing server. */
  subscriptionAddOns?: SubscriptionAddOnEntry[]
  /**
   * End of the free trial, written by the server only. A Firestore Timestamp on the owner's own
   * doc; an ISO string when it reaches staff through the owner context.
   */
  trialEndsAt?: TrialEndsAt
  /** Which Medium terms apply, written by the billing server (see resolvePlanTerms). */
  planTerms?: number
  /** Staff only, from the owner context: set when the plan leaves this account view only. */
  planViewOnly?: PlanViewOnlyReason | null
  /** A Paystack charge the billing server received but could not apply (cleared by the next good charge). */
  subscriptionPaymentIssue?: {
    reference: string | null
    amountKobo: number
    problem: string
    at: string
  }
  paystackSubscriptionCode?: string
  paystackCustomerCode?: string
  photoURL?: string
  /** Company logo for the account, shown on receipts and store cards (not the user avatar). */
  storeLogoUrl?: string
  storeDetails?: StoreDetails
  preferences?: UserPreferences
  hasCompletedOnboarding: boolean
  hasCompletedTutorial: boolean
  mustChangePassword?: boolean // Staff: must change password on next login
  twoFactorEnabled?: boolean
  twoFactorMethod?: 'totp' | 'phone' | null
  twoFactorSecret?: string | null
  twoFactorEnabledAt?: string | null
  createdAt: any
  updatedAt: any
  /** Funnel milestones for product analytics (owner accounts). */
  activationFunnel?: import('~/types/growth').ActivationFunnel
  growthFeedback?: import('~/types/growth').GrowthFeedback
  backupPreferences?: import('~/types/growth').BackupPreferences
  /** Evening summary email (Settings → Daily summary). Written only by the server. */
  dailySummary?: {
    enabled?: boolean
    lastSentDay?: string
    lastError?: string | null
  }
}

/**
 * Composable for user data management in Firestore
 */
export const useUser = () => {
  const { getFirestoreInstance } = useFirestore()

  // Create or update user document
  const createUserDocument = async (uid: string, userData: Partial<UserData>) => {
    const { isDemoModeActive } = await import('~/utils/demo-mode')
    if (isDemoModeActive()) {
      const { getDemoUserDocument } = await import('~/utils/demo-bridge')
      return (
        getDemoUserDocument(uid) ??
        ({
          uid,
          email: userData.email || 'demo@storvv.app',
          name: userData.name || 'Demo User',
          role: 'superAdmin',
          subscription: 'storvv_enterprise',
          hasCompletedOnboarding: true,
          hasCompletedTutorial: true,
          createdAt: new Date(),
          updatedAt: new Date(),
        } as UserData)
      )
    }

    const db = getFirestoreInstance()
    if (!db) {
      throw new Error(CLOUD_UNAVAILABLE_MESSAGE)
    }

    try {
      const userRef = doc(db, 'users', uid)
      const userDoc = await getDoc(userRef)

      if (!userDoc.exists()) {
        // Create new user document
        const newUserData: UserData = {
          uid,
          email: userData.email || '',
          name: userData.name || '',
          role: 'superAdmin', // First user is always superAdmin
          hasCompletedOnboarding: false,
          hasCompletedTutorial: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          ...userData,
          // Ensure default subscription isn't overwritten by undefined
          subscription: (userData.subscription as SubscriptionPlan) || 'storvv_micro',
        }

        await setDoc(userRef, newUserData)
        const { requestTrialStart } = await import('~/utils/account-trial-client')
        const trialEndsAt = await requestTrialStart()
        return trialEndsAt ? { ...newUserData, trialEndsAt } : newUserData
      } else {
        // Update existing user document
        await updateDoc(userRef, {
          ...userData,
          updatedAt: serverTimestamp(),
        })

        const updatedDoc = await getDoc(userRef)
        return sanitizeUserData(updatedDoc.data() as UserData)
      }
    } catch (error: any) {
      // Handle Firestore permission errors specifically
      if (error.code === 'permission-denied') {
        throw new Error(`PERMISSION_DENIED: ${PERMISSION_DENIED_MESSAGE}`)
      }
      // Handle other database errors
      if (error.code) {
        throw new Error(`Cloud error (${error.code}): ${error.message}`)
      }
      throw error
    }
  }

  // Get user document
  const getUserDocument = async (uid: string): Promise<UserData | null> => {
    const { isDemoModeActive } = await import('~/utils/demo-mode')
    if (isDemoModeActive()) {
      const { getDemoUserDocument } = await import('~/utils/demo-bridge')
      return getDemoUserDocument(uid)
    }

    const signedInUid = getFirebaseClientAuth()?.currentUser?.uid
    if (signedInUid && signedInUid !== uid) {
      const context = await fetchOwnerWorkspaceContext()
      return context?.ownerId === uid ? ownerContextToUserData(context) : null
    }

    const db = getFirestoreInstance()
    if (!db) {
      console.warn(CLOUD_UNAVAILABLE_MESSAGE)
      return null
    }

    try {
      const userRef = doc(db, 'users', uid)
      const userDoc = await getDoc(userRef)

      if (!userDoc.exists()) {
        return null
      }

      return sanitizeUserData(userDoc.data() as UserData)
    } catch (error: any) {
      // Log error but don't throw - allow auth to proceed even if Firestore fails
      console.error('Error getting user document:', error)
      if (error.code === 'permission-denied') {
        console.error('Firestore permission denied. Please set up security rules.')
      }
      return null
    }
  }

  // Update user document
  const updateUserDocument = async (uid: string, updates: Partial<UserData>) => {
    const { isDemoModeActive } = await import('~/utils/demo-mode')
    if (isDemoModeActive()) {
      const { applyDemoUserDocumentUpdate } = await import('~/utils/demo-bridge')
      return applyDemoUserDocumentUpdate(updates)
    }

    const db = getFirestoreInstance()
    if (!db) {
      throw new Error(CLOUD_UNAVAILABLE_MESSAGE)
    }

    const userRef = doc(db, 'users', uid)
    await updateDoc(userRef, {
      ...updates,
      updatedAt: serverTimestamp(),
    })

    const updatedDoc = await getDoc(userRef)
    return updatedDoc.data() as UserData
  }

  // Update store details
  const updateStoreDetails = async (uid: string, storeDetails: StoreDetails) => {
    return updateUserDocument(uid, {
      storeDetails,
      hasCompletedOnboarding: true,
    })
  }

  // Mark tutorial as completed
  const completeTutorial = async (uid: string) => {
    return updateUserDocument(uid, {
      hasCompletedTutorial: true,
    })
  }

  const resetTutorial = async (uid: string) => {
    return updateUserDocument(uid, {
      hasCompletedTutorial: false,
    })
  }

  return {
    createUserDocument,
    getUserDocument,
    updateUserDocument,
    updateStoreDetails,
    completeTutorial,
    resetTutorial,
  }
}
