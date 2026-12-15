<template>
  <span class="s-item-icon" :class="`s-item-icon--${size}`" aria-hidden="true">
    <component :is="ICONS[kind]" :size="size === 'sm' ? 13 : 15" :stroke-width="1.75" />
  </span>
</template>

<script setup lang="ts">
import { Building2, Package, Store } from '~/icons'

/**
 * Row mark for things that are not people: a stock item (box), a department (building) or a
 * branch (shop), in a circle like the avatars, so they never read as a person's initials.
 */
withDefaults(defineProps<{ kind?: 'item' | 'department' | 'branch'; size?: 'sm' | 'md' }>(), {
  kind: 'item',
  size: 'md',
})

const ICONS = { item: Package, department: Building2, branch: Store } as const
</script>
