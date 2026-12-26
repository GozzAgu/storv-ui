<template>
  <SDialog
    v-model:open="open"
    size="sm"
    :title="count === 1 ? 'You have 1 shop rule to read' : `You have ${count} shop rules to read`"
    description="Read each one and confirm you understand it."
  >
    <template #footer>
      <SDialogActions
        cancel-label="Later"
        primary-label="Read now"
        @cancel="open = false"
        @primary="readNow"
      />
    </template>
  </SDialog>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { navigateTo, useRoute } from '#app'
import SDialog from '~/components/s/SDialog.vue'
import SDialogActions from '~/components/s/SDialogActions.vue'
import { useDashboardPaths } from '~/composables/useDashboardPaths'
import { useAuthStore } from '~/stores/auth'
import { useShopRulesStore } from '~/stores/shop-rules'
import { useStoresStore } from '~/stores/stores'
import { isShopRuleReminderDue } from '~/types/shop-rules'

/**
 * Mounted once in the dashboard shell for staff. Keeps the unread count fresh, and pops up at the
 * owner's interval while any rule is unconfirmed. It waits while someone is typing or has another
 * dialog open, so it never lands in the middle of a sale.
 */
const CHECK_MS = 60_000
const REFRESH_MS = 10 * 60_000

const shopRules = useShopRulesStore()
const storesStore = useStoresStore()
const authStore = useAuthStore()
const route = useRoute()
const { dashPath } = useDashboardPaths()

const open = ref(false)
const count = computed(() => shopRules.toConfirm.length)
const storageKey = computed(
  () =>
    `storvv:shop-rule-reminder:${authStore.currentUser?.uid ?? ''}:${
      storesStore.currentStoreId ?? ''
    }`
)

/** Used when the browser refuses storage, so it still can't pop up every minute. */
const shownAt = new Map<string, number>()
function lastShown(): number | null {
  try {
    const saved = Number(localStorage.getItem(storageKey.value))
    if (saved > 0) return saved
  } catch {
    /* storage blocked */
  }
  return shownAt.get(storageKey.value) ?? null
}
function markShown() {
  shownAt.set(storageKey.value, Date.now())
  try {
    localStorage.setItem(storageKey.value, String(Date.now()))
  } catch {
    /* storage blocked */
  }
}

const due = () =>
  count.value > 0 && isShopRuleReminderDue(shopRules.reminderMinutes, lastShown(), Date.now())

function isBusy(): boolean {
  if (document.hidden || route.path.endsWith('/shop-rules')) return true
  if (document.querySelector('[aria-modal="true"]')) return true
  const focused = document.activeElement as HTMLElement | null
  return !!focused?.matches('input, textarea, select, [contenteditable="true"]')
}

let refreshedAt = 0
let checking = false
async function check() {
  if (checking || document.hidden) return
  checking = true
  try {
    const remind = due() && !isBusy()
    // Read again before reminding: they may have confirmed on another phone.
    if (remind || Date.now() - refreshedAt >= REFRESH_MS) {
      refreshedAt = Date.now()
      await shopRules.fetch(true)
    }
    if (!shopRules.error && due() && !isBusy()) {
      markShown()
      open.value = true
    }
  } finally {
    checking = false
  }
}

function readNow() {
  open.value = false
  void navigateTo(dashPath('shop-rules'))
}

watch(count, (left) => {
  if (left === 0) open.value = false
})
watch(
  () => storesStore.currentStoreId,
  () => {
    open.value = false
    void shopRules.fetch()
  }
)

let timer: ReturnType<typeof setInterval> | undefined
onMounted(() => {
  void check()
  timer = setInterval(check, CHECK_MS)
  document.addEventListener('visibilitychange', check)
})
onBeforeUnmount(() => {
  clearInterval(timer)
  document.removeEventListener('visibilitychange', check)
})
</script>
