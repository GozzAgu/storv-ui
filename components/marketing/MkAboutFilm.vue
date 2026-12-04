<template>
  <section ref="root" class="mk-film" aria-label="Storvv film">
    <!-- Silent brand film on a loop; the words it shows are repeated for screen readers below -->
    <video
      ref="video"
      class="mk-film__video"
      :poster="portrait ? POSTER_VERTICAL : POSTER"
      muted
      loop
      playsinline
      preload="metadata"
      disablepictureinpicture
      aria-hidden="true"
      @play="playing = true"
      @pause="playing = false"
    >
      <source :src="portrait ? FILM_VERTICAL : FILM" type="video/mp4" />
    </video>

    <p class="ds-sr-only">
      A short film: the Storvv mark opens and closes, then the words "Every phone. Every payment.
      Every branch." and the Storvv name with storvv.com.
    </p>

    <button
      type="button"
      class="mk-film__toggle"
      :aria-label="playing ? 'Pause the film' : 'Play the film'"
      @click="toggle"
    >
      <component :is="playing ? Pause : Play" :size="18" :stroke-width="2" aria-hidden="true" />
    </button>
  </section>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { Pause, Play } from '~/icons'

const FILM = '/marketing/about/storvv-about-1080p.mp4'
const FILM_VERTICAL = '/marketing/about/storvv-about-vertical.mp4'
const POSTER = '/marketing/about/storvv-about-poster.jpg'
const POSTER_VERTICAL = '/marketing/about/storvv-about-poster-vertical.jpg'

const root = ref<HTMLElement | null>(null)
const video = ref<HTMLVideoElement | null>(null)
const playing = ref(false)
// Tall screens get the 9:16 cut so the words are never cropped off the sides
const portrait = ref(false)
// A visitor who pressed pause keeps it paused, even after scrolling away and back
const pausedByVisitor = ref(false)

let observer: IntersectionObserver | null = null
let portraitQuery: MediaQueryList | null = null

function play() {
  video.value?.play().catch(() => {
    // Autoplay refused (low power mode and the like): the poster and play button stay up
  })
}

function toggle() {
  if (!video.value) return
  if (video.value.paused) {
    pausedByVisitor.value = false
    play()
  } else {
    pausedByVisitor.value = true
    video.value.pause()
  }
}

function onOrientation() {
  const next = !!portraitQuery?.matches
  if (next === portrait.value) return
  portrait.value = next
  // The source changed, so load it and carry on in the same state
  requestAnimationFrame(() => {
    video.value?.load()
    if (playing.value || !pausedByVisitor.value) play()
  })
}

onMounted(() => {
  portraitQuery = window.matchMedia('(max-aspect-ratio: 4/5)')
  if (portraitQuery.matches) {
    // The server rendered the wide cut; swap before anything plays
    portrait.value = true
    nextTick(() => video.value?.load())
  }
  portraitQuery.addEventListener('change', onOrientation)

  // Reduced motion: show the still and let the visitor start it
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) pausedByVisitor.value = true

  // Only play while on screen, to save data and battery
  observer = new IntersectionObserver(
    ([entry]) => {
      if (!video.value) return
      if (entry?.isIntersecting) {
        if (!pausedByVisitor.value) play()
      } else if (!video.value.paused) {
        video.value.pause()
      }
    },
    { threshold: 0.25 }
  )
  if (root.value) observer.observe(root.value)
})

onBeforeUnmount(() => {
  observer?.disconnect()
  portraitQuery?.removeEventListener('change', onOrientation)
})
</script>

<style>
/* Full-bleed, one screen tall, on the film's own navy so there's no flash before it loads */
.mk-film {
  position: relative;
  height: 100vh;
  height: 100svh;
  min-height: 480px;
  overflow: hidden;
  background: #0e1640 url('/marketing/about/storvv-about-poster.jpg') center / cover no-repeat;
}

.mk-film__video {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}

.mk-film__toggle {
  position: absolute;
  /* Bottom left, clear of the WhatsApp bubble on the right */
  left: clamp(16px, 3vw, 32px);
  bottom: clamp(16px, 3vw, 32px);
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border: 0;
  border-radius: 999px;
  background: rgb(255 255 255 / 0.12);
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.2);
  color: #fff;
  cursor: pointer;
  -webkit-backdrop-filter: blur(10px);
  backdrop-filter: blur(10px);
  transition: background 0.2s ease;
}

.mk-film__toggle:hover {
  background: rgb(255 255 255 / 0.2);
}

.mk-film__toggle:focus-visible {
  outline: 2px solid #fff;
  outline-offset: 3px;
}
</style>
