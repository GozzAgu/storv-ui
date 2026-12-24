<template>
  <div class="s-c s-notify" :class="`s-notify--${variant}`">
    <div class="s-notify__head">
      <div class="s-notify__heading">
        <h2 v-if="variant === 'dropdown'" class="s-notify__title">Notifications</h2>
        <span v-if="unreadCount > 0" class="s-notify__count">{{ unreadCount }} new</span>
      </div>
      <button
        v-if="unreadCount > 0"
        type="button"
        class="s-notify__mark"
        :disabled="notificationsStore.loading"
        @click="handleMarkAllAsRead"
      >
        <CheckCheck :size="15" :stroke-width="2" aria-hidden="true" />
        Mark all read
      </button>
    </div>

    <!-- Slim tabs: everything, or just what's new -->
    <div class="s-notify__tabs" role="tablist" aria-label="Notification filters">
      <button
        v-for="tab in tabs"
        :key="tab.value"
        type="button"
        role="tab"
        class="s-notify__tab"
        :aria-selected="activeTab === tab.value"
        @click="activeTab = tab.value"
      >
        {{ tab.label }}
        <span v-if="tab.count" class="s-notify__tab-count">{{ tab.count }}</span>
      </button>
    </div>

    <div class="s-notify__body">
      <ul
        v-if="notificationsStore.loading && notifications.length === 0"
        class="s-notify__list"
        aria-label="Loading notifications"
        aria-busy="true"
      >
        <li v-for="i in 4" :key="i" class="s-notify__item" aria-hidden="true">
          <SSkeleton width="36px" height="36px" />
          <div class="s-notify__content">
            <SSkeleton width="45%" height="14px" />
            <SSkeleton width="85%" height="12px" />
          </div>
        </li>
      </ul>

      <div v-else-if="filteredNotifications.length === 0" class="s-notify__empty">
        <span class="s-notify__empty-icon" aria-hidden="true">
          <CheckCheck v-if="activeTab === 'unread'" :size="22" :stroke-width="1.75" />
          <Bell v-else :size="22" :stroke-width="1.75" />
        </span>
        <p class="s-notify__empty-title">
          {{ activeTab === 'unread' ? 'You’re all caught up' : 'No notifications yet' }}
        </p>
        <p class="s-notify__empty-text">
          {{
            activeTab === 'unread'
              ? 'New sales, stock and team activity will show up here.'
              : 'Sales, stock and team activity will show up here.'
          }}
        </p>
      </div>

      <template v-else>
        <section v-for="group in groupedNotifications" :key="group.label" class="s-notify__group">
          <h3 class="s-notify__group-label">{{ group.label }}</h3>
          <ul class="s-notify__list">
            <li v-for="notification in group.items" :key="notification.id">
              <button
                type="button"
                class="s-notify__item"
                :class="{ 's-notify__item--unread': !notification.read }"
                @click="handleNotificationClick(notification)"
              >
                <span class="s-notify__icon" aria-hidden="true">
                  <component :is="getIcon(notification)" :size="17" :stroke-width="1.85" />
                </span>
                <span class="s-notify__content">
                  <span class="s-notify__row">
                    <span class="s-notify__item-title">{{ notification.title }}</span>
                    <span class="s-notify__time">{{ formatTime(notification.createdAt) }}</span>
                  </span>
                  <span v-if="notification.message" class="s-notify__message">
                    {{ formatMessageWithAccountCurrency(notification.message) }}
                  </span>
                </span>
                <span v-if="!notification.read" class="s-notify__dot">
                  <span class="ds-sr-only">Unread</span>
                </span>
              </button>
            </li>
          </ul>
        </section>

        <div v-if="notificationsStore.hasMore" class="s-notify__more">
          <SButton
            variant="ghost"
            size="sm"
            block
            :loading="notificationsStore.loading"
            @click="loadMoreNotifications"
          >
            Load more
          </SButton>
        </div>
      </template>
    </div>

    <NuxtLink
      v-if="variant !== 'page'"
      to="/dashboard/notifications"
      class="s-notify__foot"
      @click="emit('close')"
    >
      View all notifications
      <ArrowRight :size="15" :stroke-width="2" aria-hidden="true" />
    </NuxtLink>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, type Component } from 'vue'
import {
  ArrowRight,
  BadgeCheck,
  Bell,
  Building2,
  CheckCheck,
  ArrowLeftRight,
  FileDown,
  HandCoins,
  Network,
  Package,
  Receipt,
  Repeat,
  Store,
  Tag,
  Target,
  UserRound,
  WifiOff,
} from '~/icons'
import SButton from '~/components/s/SButton.vue'
import SSkeleton from '~/components/s/SSkeleton.vue'
import { groupNotificationsByDay } from '~/utils/notification-groups'
import { useNotificationsStore, type Notification } from '~/stores/notifications'
import { useRouter } from 'vue-router'
import { useAppToast } from '~/composables/useAppToast'
import { usePreferences } from '~/composables/usePreferences'

const props = withDefaults(
  defineProps<{
    variant?: 'page' | 'dropdown' | 'drawer'
  }>(),
  { variant: 'page' }
)

const emit = defineEmits<{
  close: []
}>()

const notificationsStore = useNotificationsStore()
const router = useRouter()
const toast = useAppToast()
const { formatCurrency } = usePreferences()

const activeTab = ref<'all' | 'unread'>('all')

const notifications = computed(() => notificationsStore.notifications)
const unreadNotifications = computed(() => notificationsStore.unreadNotifications)
const unreadCount = computed(() => unreadNotifications.value.length)

const tabs = computed<Array<{ value: 'all' | 'unread'; label: string; count?: number }>>(() => [
  { value: 'all', label: 'All' },
  { value: 'unread', label: 'Unread', count: unreadCount.value || undefined },
])

const filteredNotifications = computed(() =>
  activeTab.value === 'unread' ? unreadNotifications.value : notifications.value
)

const groupedNotifications = computed(() => groupNotificationsByDay(filteredNotifications.value))

function getIcon(notification: Notification): Component {
  const type = notification.type || ''
  if (type.startsWith('payment_') || type === 'till_count_difference' || type === 'payout_changed')
    return BadgeCheck
  if (type.startsWith('receipt')) return Receipt
  if (type.startsWith('item') || type.startsWith('folder')) return Package
  if (type.startsWith('staff')) return UserRound
  if (type.startsWith('department')) return Building2
  if (type.startsWith('lead')) return Target
  if (type === 'storefront_inquiry') return Store
  if (type.startsWith('trade_')) return Network
  if (type.startsWith('transfer_')) return ArrowLeftRight
  if (type.startsWith('stock_loan_')) return HandCoins
  if (type === 'swap_in_completed') return Repeat
  if (type === 'swap_in_needs_price') return Tag
  if (type === 'offline_sale_refused') return WifiOff
  if (type === 'import_completed' || type === 'export_completed') return FileDown
  return Bell
}

function formatMessageWithAccountCurrency(message: string): string {
  if (!message) return message
  return message.replace(/\$[0-9,]+(?:\.[0-9]{2})?/g, (match) => {
    const numStr = match.slice(1).replace(/,/g, '')
    const num = parseFloat(numStr)
    if (Number.isNaN(num)) return match
    return formatCurrency(num)
  })
}

function formatTime(date: Date | unknown): string {
  if (!date) return 'Just now'
  const now = new Date()
  const notificationDate = date instanceof Date ? date : new Date(date as string | number)
  const diffInSeconds = Math.floor((now.getTime() - notificationDate.getTime()) / 1000)
  if (diffInSeconds < 60) return 'Just now'
  if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)} min ago`
  if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)} hr ago`
  if (diffInSeconds < 604800)
    return `${Math.floor(diffInSeconds / 86400)} day${
      Math.floor(diffInSeconds / 86400) > 1 ? 's' : ''
    } ago`
  return notificationDate.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

async function handleNotificationClick(notification: Notification) {
  if (!notification.read) {
    notificationsStore.markAsRead(notification.id).catch((error: unknown) => {
      console.warn('Failed to mark notification as read:', error)
    })
  }

  const meta = notification.metadata
  if (meta) {
    if (notification.type.startsWith('transfer_')) {
      router.push('/dashboard/multi-store-sync?tab=history')
    } else if (notification.type.startsWith('stock_loan_')) {
      router.push(
        notification.type === 'stock_loan_awaiting_approval'
          ? '/dashboard/seller-loans?tab=pending_approval'
          : '/dashboard/seller-loans'
      )
    } else if (notification.type === 'swap_in_needs_price') {
      router.push('/dashboard/inventory?tab=swap-ins&status=no-price')
    } else if (notification.type === 'offline_sale_refused') {
      router.push('/dashboard/receipts')
    } else if (notification.type === 'till_count_difference') {
      router.push('/dashboard/payments/till')
    } else if (notification.type === 'payout_changed') {
      router.push('/dashboard/payment-links')
    } else if (
      notification.type === 'trade_request' ||
      notification.type === 'trade_reply' ||
      notification.type === 'trade_sale' ||
      notification.type === 'trade_paid'
    ) {
      router.push('/dashboard/partners?tab=requests')
    } else if (notification.type === 'trade_loan' || notification.type === 'trade_loan_due') {
      router.push('/dashboard/partners?tab=loans')
    } else if (notification.type.startsWith('trade_')) {
      router.push('/dashboard/partners')
    } else if (
      (notification.type === 'payment_awaiting_confirmation' ||
        notification.type === 'payment_rejected' ||
        notification.type === 'payment_link_problem' ||
        notification.type === 'payment_received' ||
        notification.type === 'payment_link_sale_cancelled') &&
      meta.receiptId
    ) {
      router.push(`/dashboard/receipts?receipt=${encodeURIComponent(meta.receiptId)}`)
    } else if (meta.receiptId) {
      router.push(`/dashboard/receipts?highlight=${encodeURIComponent(meta.receiptId)}`)
    } else if (meta.leadId) {
      router.push(`/dashboard/leads/${meta.leadId}`)
    } else if (meta.inquiryId || notification.type === 'storefront_inquiry') {
      router.push('/dashboard/storefront')
    } else if (meta.folderId) router.push(`/dashboard/inventory/${meta.folderId}`)
    else if (meta.departmentId) router.push(`/dashboard/departments/${meta.departmentId}`)
    if (props.variant === 'dropdown') emit('close')
  }
}

async function handleMarkAllAsRead() {
  try {
    await notificationsStore.markAllAsRead()
    toast.success('All notifications marked as read')
  } catch (error: unknown) {
    toast.error((error as Error).message || 'Failed to mark all notifications as read')
  }
}

async function loadMoreNotifications() {
  try {
    await notificationsStore.fetchNotifications(true)
  } catch (error: unknown) {
    toast.error((error as Error).message || 'Failed to load more notifications')
  }
}

onMounted(async () => {
  if (notifications.value.length === 0) {
    await notificationsStore.fetchNotifications()
  }
})
</script>
