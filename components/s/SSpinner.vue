<template>
  <!-- Block and page loaders show the animated Storvv mark; inside buttons and text
       (under 20px) the plain ring stays, since the mark's motion is lost that small -->
  <span
    v-if="size >= BRAND_MIN"
    class="s-loader"
    :style="{ width: `${size}px`, height: `${size}px` }"
    :aria-hidden="label ? undefined : 'true'"
    :aria-label="label"
    :role="label ? 'status' : undefined"
  >
    <!-- Light and dark GIFs are both in the markup; CSS shows the one that suits the theme -->
    <img
      class="s-loader__light"
      src="/brand/storvv-loader.gif"
      alt=""
      :width="size"
      :height="size"
      decoding="async"
    />
    <img
      class="s-loader__dark"
      src="/brand/storvv-loader-dark.gif"
      alt=""
      :width="size"
      :height="size"
      loading="lazy"
      decoding="async"
    />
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

/* The light GIF sits on white; multiply drops the white so it blends into any light surface */
.s-loader__light {
  mix-blend-mode: multiply;
}

.s-loader .s-loader__dark,
html.dark .s-loader .s-loader__light {
  display: none;
}

/* The dark GIF has a see-through background, made for dark surfaces */
html.dark .s-loader .s-loader__dark {
  display: block;
}
</style>
