<template>
  <!-- Key words in a heading, marked by hand: a marker underline, or a loose circle -->
  <span
    ref="markEl"
    class="mv-mark"
    :class="[`mv-mark--${variant}`, { 'is-wrapped': wrapped && variant === 'underline' }]"
  >
    <slot />
    <svg
      v-if="variant === 'circle'"
      viewBox="0 0 300 100"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <path
        pathLength="1"
        d="M160 8C80 4 12 22 8 52c-4 34 90 44 160 40 70-4 128-20 124-48C288 14 200 4 120 12"
      />
    </svg>
    <svg
      v-else
      viewBox="0 0 300 24"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <path pathLength="1" d="M4 16C70 8 170 5 296 10" />
    </svg>
  </span>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

withDefaults(defineProps<{ variant?: 'underline' | 'circle' }>(), { variant: 'underline' })

/*
 * When the words run onto two lines (narrow screens), one stroke under the whole box would
 * stretch past the text. Then the mark is laid out inline and each line gets its own stroke.
 * Measured as inline text: more than one line box means it wraps.
 */
const markEl = ref<HTMLElement | null>(null)
const wrapped = ref(false)
let observer: ResizeObserver | null = null

function measure() {
  const el = markEl.value
  if (!el) return
  const before = el.style.display
  el.style.display = 'inline'
  wrapped.value = el.getClientRects().length > 1
  el.style.display = before
}

onMounted(() => {
  measure()
  if (!('ResizeObserver' in window) || !markEl.value?.parentElement) return
  observer = new ResizeObserver(measure)
  observer.observe(markEl.value.parentElement)
})

onBeforeUnmount(() => observer?.disconnect())
</script>
