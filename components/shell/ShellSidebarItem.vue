<template>
  <NuxtLink
    :to="item.href"
    class="s-nav-item"
    :class="{ 's-nav-item--active': active }"
    :aria-current="active ? 'page' : undefined"
    :aria-label="ariaLabel"
    :data-tutorial="item.name.toLowerCase().replace(/\s+/g, '-')"
    :data-nav-name="item.name"
    @mouseenter="emit('tip', $event, item.label)"
    @focus="emit('tip', $event, item.label)"
    @mouseleave="emit('untip')"
    @blur="emit('untip')"
  >
    <span class="s-nav-item__tile" :style="{ '--c': color }" aria-hidden="true">
      <component :is="icon" class="s-nav-item__icon" :size="16" :stroke-width="2" />
    </span>
    <span v-if="!collapsed" class="s-nav-item__label">{{ item.label }}</span>
    <span v-if="item.badge" class="s-nav-item__badge" aria-hidden="true">
      {{ item.badge > 99 ? '99+' : item.badge }}
    </span>
  </NuxtLink>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { DASHBOARD_NAV_COLORS, DASHBOARD_NAV_ICONS } from '~/utils/dashboard-nav-icons'
import type { ShellNavItem } from '~/utils/shell-nav'

const props = defineProps<{
  item: ShellNavItem
  active: boolean
  collapsed: boolean
}>()

const emit = defineEmits<{
  tip: [event: Event, text: string]
  untip: []
}>()

const ariaLabel = computed(() => {
  if (props.item.badge) return `${props.item.label}, ${props.item.badge} waiting for you`
  return props.collapsed ? props.item.label : undefined
})
const icon = computed(() => DASHBOARD_NAV_ICONS[props.item.iconKey])
const color = computed(() => DASHBOARD_NAV_COLORS[props.item.iconKey])
</script>
