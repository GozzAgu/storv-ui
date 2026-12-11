import { ref } from 'vue'
import { useAuthenticatedFetch } from '~/composables/useAuthenticatedFetch'
import { useAppToast } from '~/composables/useAppToast'
import { isDemoModeActive } from '~/utils/demo-mode'
import { friendlyDisplayMessage } from '~/utils/friendly-error'

/** Emails the owner today's summary now. Used by the dashboard and the Daily summary settings. */
export function useSendDailySummary() {
  const toast = useAppToast()
  const { authFetch } = useAuthenticatedFetch()
  const sending = ref(false)

  async function sendTodaysSummary() {
    if (sending.value) return
    if (isDemoModeActive()) {
      toast.info("In your own account, today's summary would be emailed to you.")
      return
    }
    sending.value = true
    try {
      const res = await authFetch<{ testSentTo?: string }>('/api/notifications/daily-summary', {
        method: 'POST',
        body: { test: true },
      })
      toast.success(`Today's summary was sent to ${res.testSentTo || 'your email'}.`)
    } catch (error) {
      const err = error as { data?: { message?: string }; message?: string }
      toast.error(
        friendlyDisplayMessage(
          err?.data?.message || err?.message || '',
          'Could not send the summary. Try again.'
        )
      )
    } finally {
      sending.value = false
    }
  }

  return { sending, sendTodaysSummary }
}
