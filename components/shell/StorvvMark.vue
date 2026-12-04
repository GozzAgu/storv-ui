<template>
  <svg
    class="s-storvv-mark"
    :width="size"
    :height="size"
    viewBox="-36 -36 473.21 472"
    fill="currentColor"
    aria-hidden="true"
    focusable="false"
  >
    <path :d="LID" />
    <path :d="BASE" fill-opacity="0.5" />
  </svg>
</template>

<script setup lang="ts">
/**
 * The Storvv symbol (Sketch two, small-size cut), tinted by the surrounding text colour so it can
 * sit among stroke icons: the lid solid, the base at half strength.
 */
withDefaults(defineProps<{ size?: number }>(), { size: 22 })

// Traced from the brand kit's storvv-symbol-small master, cropped to its 401 x 400 art box
const LID =
  'M1.4 253.3 1 257.4 1.5 261.1 2.9 264.8 5 267.9 8 270.6 11.2 272.4 14.7 273.4 18.3 273.6 140.6 253 147.9 251.1 154.6 248.1 162.9 242.5 357.1 77.3 360.4 73.1 362.2 67.7 362.2 62.4 360.4 57.2 339.8 26.8 330.8 17 322.8 10.9 315.2 6.6 306.1 3 296.4 0.8 286.3 0 226.8 0 213 0.5 203.4 1.5 185.3 4.6 171.4 8.3 154.1 14.6 137.2 22.6 125.1 29.7 117 35.2 106.2 43.5 95.7 52.8 86 62.9 79.6 70.4 71.3 81.6 63.9 93.1 57 105.8 51.3 118.6 3.6 245.8Z'
const BASE =
  'M59.5 370.5 67.1 379.8 76 387.5 87.2 393.9 98.7 398 106.4 399.4 113.1 400 179.2 399.9 193.3 399.1 207.2 397.1 224.9 393.1 238.4 388.8 251.4 383.6 264 377.4 276.1 370.3 287.9 362.1 305.5 347.2 312.3 340.2 321.6 329.6 329.7 318.8 337.3 306.9 347.9 286 399.3 148.9 401 139.2 401 129.2 398.9 118.2 395.8 112 391.1 107.8 384.9 105.7 378.3 106.1 372.4 109 184.8 268.6 178.5 273.4 170.4 278.3 161.2 282.5 150 285.8 42.4 304.2 38.9 305.4 35.5 307.4 31.8 311.3 29.6 316.1 29.1 321.5 30.2 326.7 31.9 329.9Z'
</script>
