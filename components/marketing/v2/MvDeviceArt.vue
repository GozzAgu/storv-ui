<template>
  <!-- A simple drawn product: a phone with a lit screen, an open laptop, a sneaker or a sack -->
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
  <svg
    v-else-if="kind === 'shoe'"
    class="mvda mvda--shoe"
    viewBox="0 0 160 84"
    aria-hidden="true"
    focusable="false"
  >
    <defs>
      <linearGradient :id="glow" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" :stop-color="tone[0]" />
        <stop offset="1" :stop-color="tone[1]" />
      </linearGradient>
    </defs>
    <!-- Upper -->
    <path
      d="M10 62c0-14 6-30 18-34 10-3 18 4 28 6 14 3 30-8 44-2 10 4 18 14 32 18 12 3 20 7 20 14v6H10z"
      :fill="`url(#${glow})`"
    />
    <!-- Laces -->
    <path
      d="M56 36l8 8M66 32l8 8M76 30l8 8"
      stroke="#ffffff"
      stroke-width="3"
      stroke-linecap="round"
      opacity="0.8"
    />
    <!-- Sole -->
    <rect x="4" y="64" width="152" height="14" rx="7" fill="#f1f5f9" />
    <rect x="4" y="72" width="152" height="6" rx="3" fill="#cbd5e1" />
  </svg>
  <svg
    v-else-if="kind === 'sack'"
    class="mvda mvda--sack"
    viewBox="0 0 90 120"
    aria-hidden="true"
    focusable="false"
  >
    <defs>
      <linearGradient :id="glow" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" :stop-color="tone[0]" />
        <stop offset="1" :stop-color="tone[1]" />
      </linearGradient>
    </defs>
    <!-- Tied neck, then the filled sack -->
    <path d="M32 6h26l-4 14H36z" fill="#d6c7a8" />
    <rect x="30" y="18" width="30" height="6" rx="3" fill="#8b6f47" />
    <path
      d="M34 24h22c16 8 30 26 30 52 0 26-12 40-41 40S4 102 4 76c0-26 14-44 30-52z"
      fill="#efe6d2"
    />
    <!-- Printed band and label -->
    <rect x="10" y="60" width="70" height="30" rx="6" :fill="`url(#${glow})`" />
    <rect x="22" y="70" width="46" height="4" rx="2" fill="#ffffff" opacity="0.85" />
    <rect x="30" y="78" width="30" height="4" rx="2" fill="#ffffff" opacity="0.55" />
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
  kind: 'phone' | 'laptop' | 'shoe' | 'sack'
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

.mvda--shoe {
  width: 100%;
  max-width: 160px;
}

.mvda--sack {
  width: 100%;
  max-width: 90px;
}
</style>
