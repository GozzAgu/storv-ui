<template>
  <!-- Key words in a heading, marked by hand: a marker underline, or a loose circle -->
  <span class="mv-mark" :class="`mv-mark--${variant}`">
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
withDefaults(defineProps<{ variant?: 'underline' | 'circle' }>(), { variant: 'underline' })
</script>
