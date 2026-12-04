<template>
  <!-- Block and page loaders show the Storvv mark with its lid lifting; inside buttons and text
       (under 20px) the plain ring stays, since the mark's motion is lost that small -->
  <span
    v-if="size >= BRAND_MIN"
    class="s-loader"
    :style="{ width: `${size}px`, height: `${size}px` }"
    :aria-hidden="label ? undefined : 'true'"
    :aria-label="label"
    :role="label ? 'status' : undefined"
  >
    <img src="/brand/storvv-loader.svg" alt="" :width="size" :height="size" decoding="async" />
  </span>
  <Loader2
    v-else
    class="s-spin"
    :size="size"
    :stroke-width="2"
    :aria-hidden="label ? undefined : 'true'"
    :aria-label="label"
    :role="label ? 'status' : undefined"
  />
</template>

<script setup lang="ts">
import { Loader2 } from '~/icons'

withDefaults(
  defineProps<{
    size?: number
    /** Announced to screen readers; omit when a parent already conveys the busy state. */
    label?: string
  }>(),
  { size: 16 }
)

const BRAND_MIN = 20
</script>

<style>
.s-loader {
  display: inline-block;
  flex: none;
  line-height: 0;
}

.s-loader img {
  display: block;
  width: 100%;
  height: 100%;
}
</style>
