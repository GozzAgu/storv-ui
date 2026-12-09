<template>
  <figure class="mk-frame">
    <div class="mk-frame__bar" aria-hidden="true">
      <span class="mk-frame__dots"><span /><span /><span /></span>
      <span class="mk-frame__url">{{ url }}</span>
    </div>
    <img
      :src="imageSrc"
      :alt="alt"
      class="mk-frame__img"
      width="1440"
      height="900"
      :loading="eager ? 'eager' : 'lazy'"
      :fetchpriority="eager ? 'high' : undefined"
      decoding="async"
    />
  </figure>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  src: string
  /** Unused: the marketing site is light only. Kept so existing callers still type-check. */
  darkSrc?: string
  alt: string
  url: string
  eager?: boolean
}>()

const imageSrc = computed(() => props.src)
</script>
