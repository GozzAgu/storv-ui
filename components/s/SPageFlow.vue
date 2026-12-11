<template>
  <div v-if="open" class="s-c s-flow" :class="{ 's-flow--aside': $slots.aside }">
    <SPageHeader :title="title ?? ''" :description="description" :back="back" />
    <div class="s-flow__grid">
      <section class="s-flow__panel s-flow__main" :aria-label="title">
        <slot />
      </section>
      <aside v-if="$slots.aside || $slots.footer" class="s-flow__panel s-flow__aside">
        <div v-if="$slots.aside" class="s-flow__aside-body"><slot name="aside" /></div>
        <footer v-if="$slots.footer" class="s-flow__foot"><slot name="footer" /></footer>
      </aside>
    </div>
  </div>
</template>

<script setup lang="ts">
import SPageHeader from '~/components/s/SPageHeader.vue'

/**
 * A full-page version of a side drawer: the same title, body and footer slots as SDialog, laid
 * out as a page. The body sits in a wide panel; on wide screens an `aside` (a cart or summary)
 * and the footer's buttons stay pinned beside it. Below that the footer sticks to the bottom.
 */
defineProps<{
  open: boolean
  title?: string
  description?: string
  back?: { to: string; label: string }
  /** Accepted so a component can pass SDialog's props unchanged; unused on a page. */
  placement?: string
  size?: string
  dismissible?: boolean
}>()

defineEmits<{ 'update:open': [value: boolean] }>()
</script>
