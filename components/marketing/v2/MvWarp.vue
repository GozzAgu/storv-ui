<template>
  <!--
    A pinned scene: scrolling flies you through a tunnel of everything a shop tracks, one line at
    a time, until it lands on the last one. The moves are keyframes in marketing-scroll.css; the
    script plays them with momentum. Where scroll-driven animation or motion isn't available it
    is a plain headline band.
  -->
  <section ref="sceneEl" class="mvwp" aria-labelledby="mvwp-title">
    <div class="mvwp__stage">
      <div class="mvwp__space" aria-hidden="true">
        <span v-for="n in GATES" :key="n" class="mvwp__gate" :style="range(n - 1, GATES, 34)" />
        <span
          v-for="(chip, i) in chips"
          :key="chip.text"
          class="mvwp__chip"
          :style="{
            left: `${chip.x}%`,
            top: `${chip.y}%`,
            '--c': chip.color,
            '--tilt': `${chip.tilt}deg`,
            ...range(i, chips.length, 36),
          }"
        >
          <component :is="chip.icon" :size="20" :stroke-width="2.25" />
          {{ chip.text }}
        </span>
      </div>

      <h2 id="mvwp-title" class="mvwp__title">
        <span v-for="(line, i) in LINES" :key="line" class="mvwp__line" :style="range(i, 3, 30)">{{
          `${line} `
        }}</span>
        <span class="mvwp__line mvwp__line--last" :style="{ '--from': '74%', '--to': '94%' }"
          >All in one place.</span
        >
      </h2>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { Banknote, FileText, Landmark, ScanBarcode, Store, Wallet } from '~/icons'
import { useScrollGlide } from '~/composables/useScrollGlide'

const LINES = ['Every sale.', 'Every serial.', 'Every branch.']
const GATES = 8

/** Share of the pinned scroll the fly-through takes; the rest belongs to the last line. */
const FLIGHT = 78

/** When item `i` of `count` sets off and passes the camera, in % of the pinned scroll. */
function range(i: number, count: number, length: number) {
  const from = (i / Math.max(1, count - 1)) * (FLIGHT - length)
  return { '--from': `${from.toFixed(1)}%`, '--to': `${(from + length).toFixed(1)}%` }
}

/** Higher is silkier, and drifts longer. */
const GLIDE = 0.35

const sceneEl = ref<HTMLElement | null>(null)
let flights: { animation: Animation; from: number; to: number }[] = []

/** Take the keyframes over from the browser's scroll timeline, so they can be eased. */
function takeOver(scene: HTMLElement) {
  scene.classList.add('is-driven')
  const parts = scene.querySelectorAll<HTMLElement>('.mvwp__gate, .mvwp__chip, .mvwp__line')
  flights = [...parts].flatMap((part) => {
    const [animation] = part.getAnimations()
    if (!animation) return []
    const from = parseFloat(part.style.getPropertyValue('--from'))
    const to = parseFloat(part.style.getPropertyValue('--to'))
    return [{ animation, from, to }]
  })
}

useScrollGlide(sceneEl, {
  // How far through the pinned scroll the page is, 0 to 100
  target: () => {
    const box = sceneEl.value?.getBoundingClientRect()
    const length = box ? box.height - window.innerHeight : 0
    return box && length > 0 ? Math.min(100, Math.max(0, (-box.top / length) * 100)) : 0
  },
  draw: (progress) => {
    // Turning reduced motion off again starts fresh animations
    if (sceneEl.value && (!flights.length || flights[0]!.animation.playState === 'idle')) {
      takeOver(sceneEl.value)
    }
    for (const { animation, from, to } of flights) {
      // The keyframes last one second (.is-driven in marketing-scroll.css)
      animation.currentTime = Math.min(1, Math.max(0, (progress - from) / (to - from))) * 1000
    }
  },
  glide: GLIDE,
  settle: 0.004,
})

// Made-up samples, kept off the middle so they rush past the words and not over them
const chips = [
  { text: '₦485,000 paid', icon: Banknote, x: 16, y: 20, tilt: -8, color: '#4ade80' },
  { text: 'IMEI saved', icon: ScanBarcode, x: 86, y: 80, tilt: 7, color: '#8ea2ff' },
  { text: 'Receipt sent', icon: FileText, x: 84, y: 18, tilt: 10, color: '#f5b941' },
  { text: 'Ikeja branch', icon: Store, x: 15, y: 82, tilt: -6, color: '#fb7185' },
  { text: 'Balance due', icon: Wallet, x: 42, y: 10, tilt: 4, color: '#fbbf24' },
  { text: 'Transfer received', icon: Landmark, x: 92, y: 30, tilt: -9, color: '#60a5fa' },
  { text: 'Trade-in added', icon: ScanBarcode, x: 10, y: 68, tilt: 8, color: '#c084fc' },
  { text: 'Low stock: 3 left', icon: Store, x: 60, y: 90, tilt: -4, color: '#fb923c' },
]
</script>

<style>
.mv .mvwp {
  background: #070d1f;
  color: #ffffff;
}

.mv .mvwp__stage {
  display: grid;
  place-items: center;
  padding: clamp(80px, 12vw, 160px) 20px;
}

.mv .mvwp__space {
  display: none;
}

.mv .mvwp__title {
  margin: 0;
  font: 800 clamp(2.75rem, 9.5vw, 9rem) / 1 var(--mv-font-display);
  letter-spacing: -0.05em;
  text-align: center;
}

.mv .mvwp__line {
  display: block;
}

.mv .mvwp__line--last {
  color: var(--mv-marker);
}
</style>
