<template>
  <!-- Two crossed ribbons of big words that slide against each other as the page scrolls -->
  <div ref="bandEl" class="mvb" aria-hidden="true">
    <div v-for="(row, r) in rows" :key="r" class="mvb__row" :class="`mvb__row--${r + 1}`">
      <div :ref="(el) => (trackEls[r] = el as HTMLElement | null)" class="mvb__track">
        <template v-for="copy in COPIES" :key="copy">
          <span v-for="word in row" :key="`${copy}-${word}`" class="mvb__word">{{ word }}</span>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { useScrollGlide } from '~/composables/useScrollGlide'

const rows = [
  ['Scan it', 'Sell it', 'Swap it', 'Track it', 'Receipt it'],
  ['Every serial', 'Every sale', 'Every naira', 'Every branch'],
]
/** Enough repeats to fill very wide screens while the words loop. */
const COPIES = 4
/** Ribbon pixels per scrolled pixel. */
const SPEED = 0.6
/** Higher is silkier, and drifts longer. */
const GLIDE = 0.45

const bandEl = ref<HTMLElement | null>(null)
const trackEls = ref<(HTMLElement | null)[]>([])
let loops: number[] = []
let sizes: ResizeObserver | null = null

function draw(position: number) {
  trackEls.value.forEach((track, r) => {
    const loop = loops[r]
    if (!track || !loop) return
    // Wrapped to one repeat of the words, so a ribbon never runs out
    const offset = ((position % loop) + loop) % loop
    const x = r === 0 ? -offset : offset - loop
    track.style.transform = `translate3d(${x.toFixed(3)}px, 0, 0)`
  })
}

const { snap } = useScrollGlide(bandEl, {
  target: () => window.scrollY * SPEED,
  draw,
  glide: GLIDE,
  settle: 0.05,
})

onMounted(() => {
  sizes = new ResizeObserver(() => {
    loops = rows.map((_, r) => (trackEls.value[r]?.offsetWidth ?? 0) / COPIES)
    snap()
  })
  for (const track of trackEls.value) if (track) sizes.observe(track)
})

onBeforeUnmount(() => sizes?.disconnect())
</script>

<style>
.mv .mvb {
  position: relative;
  overflow: clip;
  padding-block: clamp(48px, 7vw, 104px);
}

.mv .mvb__row {
  width: 110vw;
  margin-left: -5vw;
  padding-block: clamp(12px, 1.6vw, 24px);
  background: var(--mv-accent);
  color: #ffffff;
  rotate: -2.5deg;
}

.mv .mvb__row--2 {
  position: relative;
  margin-top: 1.4vw;
  background: #0b1220;
  color: var(--mv-marker);
  rotate: 2deg;
}

.mv .mvb__track {
  display: flex;
  width: max-content;
  will-change: transform;
}

.mv .mvb__word {
  display: inline-flex;
  align-items: center;
  font: 800 clamp(2.25rem, 6.5vw, 6rem) / 1 var(--mv-font-display);
  letter-spacing: -0.045em;
  white-space: nowrap;
}

.mv .mvb__word::after {
  width: 0.2em;
  height: 0.2em;
  margin-inline: 0.32em;
  border-radius: 50%;
  background: currentColor;
  opacity: 0.6;
  content: '';
}
</style>
