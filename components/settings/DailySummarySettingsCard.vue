<template>
  <SCard
    title="Daily summary"
    description="An email every evening at 8pm with each branch's sales, best sellers, top staff and money still owed."
  >
    <div class="s-settings__rows">
      <div class="s-settings__row">
        <SCheckbox
          :model-value="enabled"
          variant="switch"
          label="Email me a summary of my day"
          :description="
            email
              ? `Sent to ${email}. Turn it off any time.`
              : 'Sent to your account email. Turn it off any time.'
          "
          :disabled="saving || isDemo"
          @update:model-value="toggle"
        />
      </div>
      <p v-if="isDemo" class="s-form-meta">
        In the quick look nothing is emailed. Create your free account to get the summary.
      </p>
      <p v-else-if="lastError && enabled" class="s-form-meta" role="alert">
        The last summary could not be sent: {{ lastError }}
      </p>
    </div>
    <template v-if="!isDemo" #footer>
      <SButton variant="ghost" :loading="testing" :disabled="testing" @click="sendTest">
        <template #leading>
          <EnvelopeIcon v-if="!testing" :size="16" :stroke-width="1.75" aria-hidden="true" />
        </template>
        Send today's summary now
      </SButton>
    </template>
  </SCard>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import SButton from '~/components/s/SButton.vue'
import SCard from '~/components/s/SCard.vue'
import SCheckbox from '~/components/s/SCheckbox.vue'
import { EnvelopeIcon } from '~/utils/app-icons'
import { useAuthenticatedFetch } from '~/composables/useAuthenticatedFetch'
import { useAppToast } from '~/composables/useAppToast'
import { isDemoModeActive } from '~/utils/demo-mode'
import { friendlyDisplayMessage } from '~/utils/friendly-error'

const userStore = useUserStore()
const toast = useAppToast()
const { authFetch } = useAuthenticatedFetch()
const isDemo = isDemoModeActive()

const enabled = ref(userStore.userData?.dailySummary?.enabled === true)
watch(
  () => userStore.userData?.dailySummary?.enabled,
  (value) => {
    enabled.value = value === true
  }
)
const email = computed(() => userStore.userData?.email || '')
const lastError = computed(() => userStore.userData?.dailySummary?.lastError || '')
const saving = ref(false)
const testing = ref(false)

function errorText(error: unknown, fallback: string): string {
  const err = error as { data?: { message?: string }; message?: string }
  return friendlyDisplayMessage(err?.data?.message || err?.message || '', fallback)
}

function remember(value: boolean) {
  if (userStore.userData) {
    userStore.userData.dailySummary = { ...userStore.userData.dailySummary, enabled: value }
  }
}

async function toggle(value: boolean) {
  if (isDemo || saving.value) return
  const previous = enabled.value
  enabled.value = value
  saving.value = true
  try {
    await authFetch('/api/notifications/daily-summary', {
      method: 'POST',
      body: { enabled: value },
    })
    remember(value)
    toast.success(
      value ? 'Daily summary is on. It arrives at 8pm each day.' : 'Daily summary is off.'
    )
  } catch (error) {
    enabled.value = previous
    toast.error(errorText(error, 'Could not save. Try again.'))
  } finally {
    saving.value = false
  }
}

async function sendTest() {
  if (isDemo || testing.value) return
  testing.value = true
  try {
    const res = await authFetch<{ testSentTo?: string }>('/api/notifications/daily-summary', {
      method: 'POST',
      body: { test: true },
    })
    toast.success(`Today's summary was sent to ${res.testSentTo || 'your email'}.`)
  } catch (error) {
    toast.error(errorText(error, 'Could not send the summary. Try again.'))
  } finally {
    testing.value = false
  }
}
</script>
