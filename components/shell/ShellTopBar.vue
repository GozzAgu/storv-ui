<template>
  <header class="s-topbar">
    <button
      v-if="showMenu !== false"
      type="button"
      class="s-topbar__menu"
      :aria-label="menuOpen ? 'Close menu' : 'Open menu'"
      aria-controls="shell-sidebar"
      :aria-expanded="menuOpen ? 'true' : 'false'"
      @click="emit('menu')"
    >
      <X v-if="menuOpen" :size="22" :stroke-width="1.75" aria-hidden="true" />
      <Menu v-else :size="22" :stroke-width="1.75" aria-hidden="true" />
    </button>

    <div v-if="$slots.lead" class="s-topbar__lead">
      <slot name="lead" />
    </div>

    <h1 class="s-topbar__title">{{ title }}</h1>

    <button type="button" class="s-topbar__search" aria-label="Search" @click="emit('search')">
      <Search class="s-topbar__search-icon" :size="16" :stroke-width="1.75" aria-hidden="true" />
      <span class="s-topbar__search-text">Search products, sales, customers</span>
      <kbd class="s-kbd">{{ shortcutLabel }}</kbd>
    </button>

    <div class="s-topbar__actions">
      <slot name="actions" />
    </div>
  </header>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { Menu, Search, X } from '~/icons'

defineProps<{
  title: string
  /** Phones and tablets: whether the slide-in sidebar is open. */
  menuOpen?: boolean
  /** Hide the hamburger when there is no slide-in sidebar (e.g. native, where the bottom bar navigates). */
  showMenu?: boolean
}>()

const emit = defineEmits<{
  search: []
  menu: []
}>()

const shortcutLabel = ref('Ctrl K')

onMounted(() => {
  if (/Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent)) {
    shortcutLabel.value = '⌘K'
  }
})
</script>
