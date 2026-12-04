<template>
  <!-- A simple drawn device: a phone with a lit screen, or an open laptop -->
  <svg
    v-if="kind === 'phone'"
    class="mvda mvda--phone"
    viewBox="0 0 60 120"
    aria-hidden="true"
    focusable="false"
  >
    <defs>
      <linearGradient :id="glow" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" :stop-color="tone[0]" />
        <stop offset="1" :stop-color="tone[1]" />
      </linearGradient>
    </defs>
    <rect x="1" y="1" width="58" height="118" rx="13" fill="#11141c" />
    <rect x="4" y="4" width="52" height="112" rx="10" :fill="`url(#${glow})`" />
    <rect x="21" y="8" width="18" height="5" rx="2.5" fill="#11141c" />
    <rect x="12" y="84" width="36" height="4" rx="2" fill="#ffffff" opacity="0.5" />
    <rect x="17" y="92" width="26" height="4" rx="2" fill="#ffffff" opacity="0.3" />
  </svg>
  <svg v-else class="mvda mvda--laptop" viewBox="0 0 160 104" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient :id="glow" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" :stop-color="tone[0]" />
        <stop offset="1" :stop-color="tone[1]" />
      </linearGradient>
    </defs>
    <rect x="18" y="2" width="124" height="86" rx="7" fill="#11141c" />
    <rect x="23" y="7" width="114" height="76" rx="3" :fill="`url(#${glow})`" />
    <rect x="40" y="58" width="80" height="4" rx="2" fill="#ffffff" opacity="0.45" />
    <rect x="52" y="66" width="56" height="4" rx="2" fill="#ffffff" opacity="0.28" />
    <path d="M4 90h152l-6 10a6 6 0 0 1-5 3H15a6 6 0 0 1-5-3z" fill="#2a2f3c" />
    <rect x="66" y="90" width="28" height="3" rx="1.5" fill="#11141c" />
  </svg>
</template>

<script setup lang="ts">
import { useId } from 'vue'

defineProps<{
  kind: 'phone' | 'laptop'
  /** Screen gradient, top-left to bottom-right */
  tone: [string, string]
}>()

// Each drawing needs its own gradient id, or several on a page would share the first one
const glow = `mvda-${useId()}`
</script>

<style>
.mvda {
  display: block;
  height: auto;
}

.mvda--phone {
  width: 100%;
  max-width: 60px;
}

.mvda--laptop {
  width: 100%;
  max-width: 160px;
}
</style>
