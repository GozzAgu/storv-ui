<template>
  <SAvatar
    :name="walkIn ? 'Walk-in customer' : name"
    :size="size"
    class="s-avatar--person"
    :class="{ 's-avatar--walk-in': walkIn }"
  >
    <UserRound :size="size === 'sm' ? 13 : 16" :stroke-width="1.75" aria-hidden="true" />
  </SAvatar>
</template>

<script setup lang="ts">
import { UserRound } from '~/icons'
import SAvatar from '~/components/s/SAvatar.vue'

/** Customer avatar: a person icon. Named customers get the brand tint; walk-ins a muted circle. */
withDefaults(defineProps<{ name?: string; walkIn?: boolean; size?: 'sm' | 'md' | 'lg' }>(), {
  name: '',
  walkIn: false,
  size: 'md',
})
</script>
