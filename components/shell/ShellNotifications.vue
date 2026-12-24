<template>
  <SIconButton
    label="Notifications"
    :badge="unreadCount"
    aria-haspopup="dialog"
    :aria-expanded="open"
    @click.stop="open = true"
  >
    <Bell :size="26" :stroke-width="1.75" aria-hidden="true" />
  </SIconButton>

  <SDialog
    :open="open"
    placement="right"
    size="sm"
    title="Notifications"
    @update:open="open = $event"
  >
    <NotificationsPanel variant="drawer" @close="open = false" />
  </SDialog>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { Bell } from '~/icons'
import NotificationsPanel from '~/components/notifications/NotificationsPanel.vue'
import SDialog from '~/components/s/SDialog.vue'
import SIconButton from '~/components/s/SIconButton.vue'
import { useNotificationsStore } from '~/stores/notifications'

const notificationsStore = useNotificationsStore()
const unreadCount = computed(() => notificationsStore.unreadCount)
const open = ref(false)
</script>
