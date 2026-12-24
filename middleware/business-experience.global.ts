import { getAuthWaitMs, waitForAuthStore, ensureUserProfileLoaded } from '~/utils/wait-for-auth'
import {
  canAccessDashboardPathByBusinessExperience,
  getRequiredBusinessCapabilityForPath,
  experienceUnavailablePath,
  isBusinessExperienceExemptPath,
  normalizeExperienceGuardPath,
} from '~/utils/business-experience-routes'
import {
  getOperationsModuleForPath,
  isOperationsModuleEnabled,
  type OperationsToolSettings,
} from '~/utils/operations-modules'

/**
 * Page-level business experience guards (Solo progressive unlock).
 * Runs after auth.global.ts; does not replace subscription or role checks.
 */
export default defineNuxtRouteMiddleware(async (to) => {
  if (import.meta.server) return

  const { isDemoRoutePath } = await import('~/utils/demo-mode')
  if (isDemoRoutePath(to.path)) return

  const normalized = normalizeExperienceGuardPath(to.path)
  if (!normalized.startsWith('/dashboard')) return
  if (isBusinessExperienceExemptPath(normalized)) return

  const moduleKey = getOperationsModuleForPath(normalized)
  const required = getRequiredBusinessCapabilityForPath(normalized)
  if (!moduleKey && !required) return

  const authStore = useAuthStore()
  await waitForAuthStore(authStore, getAuthWaitMs())
  if (!authStore.currentUser) return

  const userStore = useUserStore()
  await ensureUserProfileLoaded(userStore, authStore.currentUser.uid, getAuthWaitMs())
  if (!userStore.userData) return

  // Solo workspaces can't reach staff-complexity routes (e.g. Cash-up).
  if (
    required &&
    !canAccessDashboardPathByBusinessExperience(normalized, userStore.userData.storeDetails)
  ) {
    return navigateTo(experienceUnavailablePath(required), { replace: true })
  }

  // A store can switch an operations tool off (Settings → Operations tools).
  const operations = (
    userStore.userData.storeDetails as { settings?: { operations?: OperationsToolSettings } }
  )?.settings?.operations
  if (moduleKey && !isOperationsModuleEnabled(moduleKey, operations)) {
    return navigateTo('/dashboard', { replace: true })
  }
})
