import { getAuthWaitMs, waitForAuthStore, ensureUserProfileLoaded } from '~/utils/wait-for-auth'
import { isDemoRoutePath, toDemoDashboardPath } from '~/utils/demo-mode'

/** Staff & roles is the store owner's page. Staff, including branch admins, go back to Overview. */
export default defineNuxtRouteMiddleware(async (to) => {
  if (import.meta.server) return

  const authStore = useAuthStore()
  await waitForAuthStore(authStore, getAuthWaitMs())
  if (!authStore.currentUser) return

  const userStore = useUserStore()
  await ensureUserProfileLoaded(userStore, authStore.currentUser.uid, getAuthWaitMs())
  if (userStore.isSuperAdmin) return

  const home = isDemoRoutePath(to.path) ? toDemoDashboardPath('/dashboard') : '/dashboard'
  return navigateTo(home, { replace: true })
})
