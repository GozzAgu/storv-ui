<template>
  <section id="product" class="mv-section mvx" aria-label="What Storvv does">
    <div class="mk-container">
      <!-- Each area is a card; on larger screens they stick and stack as you scroll -->
      <ol ref="stackEl" class="mvx__stack">
        <li
          v-for="(block, i) in blocks"
          :key="block.id"
          class="mvx__card"
          :class="{ 'mvx__card--dark': i % 2 === 1 }"
          :style="{ '--i': i }"
        >
          <article class="mvx__grid" :aria-labelledby="`mvx-${block.id}`">
            <div class="mvx__copy">
              <p class="mvx__kicker">
                <span class="mv-num">{{ String(i + 1).padStart(2, '0') }}</span>
                <span class="mvx__kicker-rule" aria-hidden="true" />
                <span class="mvx__kicker-total">{{ String(blocks.length).padStart(2, '0') }}</span>
              </p>
              <h2 :id="`mvx-${block.id}`" class="mvx__title">
                {{ block.title }}
                <span class="mvx__accent">{{ block.accent }}</span>
              </h2>
              <p class="mvx__text">{{ block.text }}</p>
              <NuxtLink
                :to="block.to"
                class="mvx__btn"
                :aria-label="`See how: ${block.title} ${block.accent}`"
              >
                See how
                <ArrowRight :size="16" :stroke-width="2" aria-hidden="true" />
              </NuxtLink>
            </div>

            <figure class="mvx__visual">
              <button
                type="button"
                class="mvx__zoom"
                :aria-label="`View larger: ${block.alt}`"
                @click="openPreview(block, $event)"
              >
                <!-- A browser window around the screen, so it reads as the real app -->
                <span class="mvx__chrome" aria-hidden="true">
                  <span class="mvx__dots"><i /><i /><i /></span>
                  <span class="mvx__url">app.storvv.com/{{ block.path }}</span>
                </span>
                <img
                  class="mvx__shot"
                  :src="block.src"
                  :alt="block.alt"
                  width="1440"
                  height="900"
                  loading="lazy"
                  decoding="async"
                />
                <span class="mvx__zoom-tag" aria-hidden="true">
                  <Maximize2 :size="14" :stroke-width="2" />
                  View larger
                </span>
              </button>
            </figure>
          </article>
        </li>
      </ol>
    </div>

    <!-- A large look at any screen: Escape, the close button or a click outside closes it -->
    <dialog
      ref="previewEl"
      class="mvx-preview"
      aria-label="Screen preview"
      data-lenis-prevent
      @click="onPreviewClick"
      @close="onPreviewClose"
    >
      <figure v-if="preview" class="mvx-preview__figure">
        <img
          class="mvx-preview__img"
          :src="preview.src"
          :alt="preview.alt"
          width="1440"
          height="900"
        />
        <figcaption class="mvx-preview__caption">
          {{ preview.title }} {{ preview.accent }}
        </figcaption>
      </figure>
      <button
        type="button"
        class="mvx-preview__close"
        aria-label="Close preview"
        @click="closePreview"
      >
        <X :size="20" :stroke-width="2" />
      </button>
    </dialog>
  </section>
</template>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ArrowRight, Maximize2, X } from '~/icons'
import { appShot } from '~/utils/marketing-shots'
import { useMarketingMotion } from '~/composables/useMarketingMotion'

type Block = (typeof blocks)[number]

const previewEl = ref<HTMLDialogElement | null>(null)
const preview = ref<Block | null>(null)
let opener: HTMLElement | null = null

function openPreview(block: Block, event: MouseEvent) {
  opener = event.currentTarget as HTMLElement
  preview.value = block
  previewEl.value?.showModal()
  document.documentElement.classList.add('mvx-preview-open')
}

function closePreview() {
  previewEl.value?.close()
}

/* A click on the dark backdrop (the dialog itself, not its picture) closes it */
function onPreviewClick(event: MouseEvent) {
  if (event.target === previewEl.value) closePreview()
}

function onPreviewClose() {
  document.documentElement.classList.remove('mvx-preview-open')
  preview.value = null
  opener?.focus()
}

// Every line is something the app does today
const blocks = [
  {
    id: 'imei',
    title: 'Every device,',
    accent: 'tracked by IMEI.',
    text: 'Each unit saved once. Duplicates refused.',
    to: '/features?area=inventory#explore',
    path: 'inventory',
    src: appShot('inventory'),
    alt: 'Storvv inventory: categories with stock value, item counts and a low-stock flag',
  },
  {
    id: 'selling',
    title: 'Ring up a sale',
    accent: 'in seconds.',
    text: 'Split or part-pay. Warranty on the receipt.',
    to: '/features?area=sales#explore',
    path: 'sales',
    src: appShot('sales'),
    alt: 'Storvv sales: receipts with customer, items, total and payment status',
  },
  {
    id: 'tradeins',
    title: 'Old phone off',
    accent: 'the new price.',
    text: 'The credit shows on the receipt.',
    to: '/features?area=sales#explore',
    path: 'buybacks',
    src: appShot('tradeins'),
    alt: 'Storvv customer trade-ins: an iPhone and accessories taken in from customers, with what was paid and how',
  },
  {
    id: 'branches',
    title: 'One stock count,',
    accent: 'every branch.',
    text: 'Staff see only their own job.',
    to: '/features?area=branches#explore',
    path: 'branches',
    src: appShot('branches'),
    alt: 'Storvv branch transfers: stock moving between branches, with the items and whether it was received',
  },
]

/*
 * The stack effect. While a card is pinned and the next one slides over it, the pinned card
 * sinks back (smaller, dimmer) and the incoming card's screen tilts up into place. Both are
 * driven by scroll position through two CSS variables: --p (0..1, how covered a card is) and
 * --e (0..1, how far a card has come in). Off for reduced motion, the site-wide pause, and
 * small screens where the cards do not stick.
 */
const { still } = useMarketingMotion()
const stackEl = ref<HTMLElement | null>(null)
let frame = 0
let sticky: MediaQueryList | null = null

function paint() {
  frame = 0
  const cards = stackEl.value ? ([...stackEl.value.children] as HTMLElement[]) : []
  const on = !still.value && !!sticky?.matches
  const vh = window.innerHeight
  cards.forEach((card, i) => {
    if (!on) {
      card.style.removeProperty('--p')
      card.style.removeProperty('--e')
      return
    }
    const rect = card.getBoundingClientRect()
    const next = cards[i + 1]?.getBoundingClientRect()
    const covered = next ? (rect.bottom - next.top) / rect.height : 0
    const entered = (vh - rect.top) / (vh * 0.7)
    card.style.setProperty('--p', Math.min(1, Math.max(0, covered)).toFixed(3))
    card.style.setProperty('--e', Math.min(1, Math.max(0, entered)).toFixed(3))
  })
}

function schedule() {
  if (!frame) frame = requestAnimationFrame(paint)
}

onMounted(() => {
  sticky = window.matchMedia('(min-width: 900px) and (min-height: 680px)')
  window.addEventListener('scroll', schedule, { passive: true })
  window.addEventListener('resize', schedule)
  sticky.addEventListener('change', schedule)
  schedule()
})

watch(still, schedule)

onBeforeUnmount(() => {
  window.removeEventListener('scroll', schedule)
  window.removeEventListener('resize', schedule)
  sticky?.removeEventListener('change', schedule)
  if (frame) cancelAnimationFrame(frame)
})
</script>

<style>
.mv .mvx__stack {
  display: grid;
  gap: 24px;
  margin: 0;
  padding: 0;
  list-style: none;
}

/* ── Card ──────────────────────────────────────────────────────────────── */

/* Matte cards in the logo's two blues: a pale wash of its light blue, then its deep blue.
   Flat solid colours with one crisp edge, no gradients or glow. */
.mv .mvx__card {
  --mvx-bg: #e3e8ff;
  --mvx-edge: #c9d3ff;
  --mvx-ink: #0c1938;
  --mvx-ink-2: #3c4766;
  --mvx-accent: #3d63f2;
  --mvx-btn-bg: #0c1938;
  --mvx-btn-ink: #ffffff;
  position: relative;
  overflow: hidden;
  border-radius: 28px;
  /* Brand backgrounds: the light mark, or the white mark on the blue cards */
  background: var(--mvx-bg) var(--mvx-art) center / cover no-repeat;
  --mvx-art: url('/marketing/bg/mark-light.svg');
  box-shadow: 0 0 0 1px var(--mvx-edge), 0 1px 2px rgb(11 18 32 / 0.04),
    0 30px 60px -40px rgb(11 26 58 / 0.35);
}

/* Light cards: the screen sits on the left, over the mark's shapes, so the mark fades out
   there and only its soft blue glow shows behind the copy */
.mv .mvx__card:not(.mvx__card--dark) {
  background: linear-gradient(
      90deg,
      var(--mvx-bg) 0%,
      color-mix(in srgb, var(--mvx-bg) 85%, transparent) 45%,
      transparent 85%
    ),
    var(--mvx-bg) var(--mvx-art) center / cover no-repeat;
}

/* A hairline of light along the card's top edge */
.mv .mvx__card::before {
  position: absolute;
  z-index: 1;
  top: 0;
  right: 8%;
  left: 8%;
  height: 1px;
  background: linear-gradient(90deg, transparent, var(--mvx-accent), transparent);
  opacity: 0.6;
  pointer-events: none;
  content: '';
}

.mv .mvx__card--dark {
  --mvx-bg: #3d63f2;
  --mvx-edge: #3456db;
  --mvx-ink: #ffffff;
  --mvx-ink-2: rgb(255 255 255 / 0.9);
  --mvx-accent: #c9d3ff;
  --mvx-btn-bg: #ffffff;
  --mvx-btn-ink: #2346cf;
  --mvx-art: url('/marketing/bg/mark-white.svg');
}

/* Dark mode: the same two blues, deepened so they sit calmly on a dark page */
html.dark .mv .mvx__card {
  --mvx-bg: #161c3d;
  --mvx-edge: #252d5a;
  --mvx-ink: #ffffff;
  --mvx-ink-2: rgb(226 232 255 / 0.74);
  --mvx-accent: #8ea2ff;
  --mvx-btn-bg: #ffffff;
  --mvx-btn-ink: #0c1938;
}

html.dark .mv .mvx__card {
  --mvx-art: url('/marketing/bg/mark-navy-clear.svg');
}

html.dark .mv .mvx__card.mvx__card--dark {
  --mvx-art: url('/marketing/bg/mark-white.svg');
}

html.dark .mv .mvx__card--dark {
  --mvx-bg: #2f4fd0;
  --mvx-edge: #3c5ce0;
  --mvx-accent: #c9d3ff;
  --mvx-btn-ink: #2346cf;
}

.mv .mvx__grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.6fr);
  gap: clamp(28px, 4vw, 64px);
  align-items: center;
  padding: clamp(28px, 4vw, 64px);
}

/* Light cards put the screen first; dark cards mirror, like a page turning */
.mv .mvx__card:not(.mvx__card--dark) .mvx__grid {
  grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr);
}

.mv .mvx__card:not(.mvx__card--dark) .mvx__visual {
  order: -1;
}

/* ── Copy ──────────────────────────────────────────────────────────────── */

.mv .mvx__kicker {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  margin: 0 0 24px;
  padding: 7px 12px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--mvx-ink) 6%, transparent);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--mvx-ink) 10%, transparent);
  color: var(--mvx-ink-2);
  font: 500 0.75rem / 1 var(--mv-font-mono);
  letter-spacing: 0.1em;
  font-variant-numeric: tabular-nums;
}

.mv .mvx__kicker .mv-num {
  color: var(--mvx-accent);
  font-weight: 700;
}

.mv .mvx__kicker-rule {
  width: 20px;
  height: 1px;
  background: currentColor;
  opacity: 0.4;
}

.mv .mvx__kicker-total {
  opacity: 0.6;
}

.mv .mvx__title {
  margin: 0;
  color: var(--mvx-ink);
  font: 700 clamp(2rem, 4vw, 3.25rem) / 1.06 var(--mv-font-display);
  letter-spacing: -0.035em;
  text-wrap: balance;
}

/* The title reads as one plain sentence; the counter pill carries the colour */
.mv .mvx__accent {
  color: inherit;
}

.mv .mvx__text {
  max-width: 480px;
  margin: 24px 0 0;
  color: var(--mvx-ink-2);
  font: 400 1.0625rem / 1.65 var(--s-font-sans);
}

.mv .mvx__btn {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-height: 48px;
  margin-top: 32px;
  padding: 0 20px;
  border-radius: 10px;
  background: var(--mvx-btn-bg);
  color: var(--mvx-btn-ink);
  font: 600 0.9375rem / 1 var(--s-font-sans);
  text-decoration: none;
  transition: transform 0.2s ease, box-shadow 0.2s ease;
}

.mv .mvx__btn svg {
  transition: transform 0.2s ease;
}

.mv .mvx__btn:hover {
  box-shadow: 0 6px 16px -12px rgb(11 18 32 / 0.45);
  transform: translateY(-1px);
}

.mv .mvx__btn:hover svg {
  transform: translateX(3px);
}

.mv .mvx__btn:focus-visible {
  outline: 2px solid var(--mvx-accent);
  outline-offset: 3px;
}

/* ── Visual: the whole screen, no panel behind it; click for a large view ─ */

.mv .mvx__visual {
  margin: 0;
}

/* The screen sits in a browser window: a slim title bar over the full screenshot */
.mv .mvx__zoom {
  position: relative;
  display: block;
  width: 100%;
  padding: 0;
  overflow: hidden;
  border: 0;
  border-radius: 14px;
  background: #f6f7fb;
  /* A double bezel: the window's edge, a pale 6px rim, then a long shadow */
  box-shadow: 0 0 0 1px rgb(11 18 32 / 0.08), 0 0 0 6px rgb(255 255 255 / 0.55),
    0 0 0 7px rgb(11 26 58 / 0.08), 0 32px 64px -32px rgb(11 26 58 / 0.45);
  cursor: zoom-in;
  transition: transform 0.3s ease, box-shadow 0.3s ease;
}

.mv .mvx__card--dark .mvx__zoom {
  box-shadow: 0 0 0 1px rgb(255 255 255 / 0.2), 0 0 0 6px rgb(255 255 255 / 0.12),
    0 0 0 7px rgb(255 255 255 / 0.14), 0 32px 64px -32px rgb(0 0 0 / 0.55);
}

.mv .mvx__chrome {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr) auto;
  align-items: center;
  gap: 12px;
  height: 32px;
  padding: 0 12px;
  border-bottom: 1px solid #e4e7f0;
  background: linear-gradient(180deg, #ffffff, #f4f6fa);
}

/* Keeps the address centred: an empty slot the width of the dots on the right */
.mv .mvx__chrome::after {
  width: 42px;
  content: '';
}

.mv .mvx__dots {
  display: inline-flex;
  gap: 6px;
}

.mv .mvx__dots i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #d5d9e5;
}

.mv .mvx__url {
  justify-self: center;
  max-width: 100%;
  overflow: hidden;
  padding: 3px 12px;
  border-radius: 6px;
  background: #ffffff;
  box-shadow: inset 0 0 0 1px #e4e7f0;
  color: #5b6478;
  font: 500 0.6875rem / 1.2 var(--s-font-sans);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mv .mvx__shot {
  display: block;
  width: 100%;
  height: auto;
}

@media (hover: hover) {
  .mv .mvx__zoom:hover {
    transform: translateY(-2px);
  }
}

.mv .mvx__zoom-tag {
  position: absolute;
  right: 12px;
  bottom: 12px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 10px;
  border-radius: 8px;
  background: rgb(11 18 32 / 0.78);
  color: #ffffff;
  font: 600 0.75rem / 1 var(--s-font-sans);
  opacity: 0;
  transform: translateY(4px);
  transition: opacity 0.2s ease, transform 0.2s ease;
  -webkit-backdrop-filter: blur(6px);
  backdrop-filter: blur(6px);
}

.mv .mvx__zoom:hover .mvx__zoom-tag,
.mv .mvx__zoom:focus-visible .mvx__zoom-tag {
  opacity: 1;
  transform: none;
}

.mv .mvx__zoom:focus-visible {
  outline: 2px solid var(--mvx-accent);
  outline-offset: 4px;
}

html.dark .mv .mvx__zoom,
html.dark .mv .mvx__chrome {
  background: #11162b;
}

html.dark .mv .mvx__chrome {
  border-bottom-color: #242b47;
}

html.dark .mv .mvx__dots i {
  background: #2c3454;
}

html.dark .mv .mvx__url {
  background: #0b1020;
  box-shadow: inset 0 0 0 1px #242b47;
  color: #9aa3c0;
}

/* Touch screens have no hover: keep the tag showing */
@media (hover: none) {
  .mv .mvx__zoom-tag {
    opacity: 1;
    transform: none;
  }
}

/* ── Large preview ─────────────────────────────────────────────────────── */

.mvx-preview {
  width: min(1400px, calc(100vw - 32px));
  max-width: none;
  max-height: calc(100vh - 32px);
  margin: auto;
  padding: 0;
  overflow: visible;
  border: 0;
  background: none;
}

.mvx-preview::backdrop {
  background: rgb(6 10 24 / 0.82);
  -webkit-backdrop-filter: blur(6px);
  backdrop-filter: blur(6px);
}

.mvx-preview[open] {
  animation: mvx-preview-in 0.22s ease both;
}

@keyframes mvx-preview-in {
  from {
    opacity: 0;
    transform: scale(0.98);
  }
}

.mvx-preview__figure {
  margin: 0;
}

.mvx-preview__img {
  display: block;
  width: 100%;
  height: auto;
  max-height: calc(100vh - 96px);
  object-fit: contain;
  border-radius: 12px;
  box-shadow: 0 0 0 1px rgb(255 255 255 / 0.1);
}

.mvx-preview__caption {
  margin-top: 12px;
  color: rgb(232 237 250 / 0.75);
  font: 500 0.75rem / 1 var(--s-font-sans);
  letter-spacing: 0.1em;
  text-align: center;
  text-transform: uppercase;
}

.mvx-preview__close {
  position: absolute;
  top: -14px;
  right: -14px;
  display: grid;
  width: 40px;
  height: 40px;
  place-items: center;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: #ffffff;
  color: #0b1220;
  cursor: pointer;
  box-shadow: 0 4px 12px -6px rgb(0 0 0 / 0.5);
}

.mvx-preview__close:focus-visible {
  outline: 2px solid #8ea2ff;
  outline-offset: 2px;
}

/* No page scroll behind the preview */
html.mvx-preview-open {
  overflow: hidden;
}

@media (max-width: 639px) {
  .mvx-preview__close {
    top: -48px;
    right: 0;
  }
}

@media (prefers-reduced-motion: reduce) {
  .mvx-preview[open],
  .mv .mvx__zoom,
  .mv .mvx__zoom-tag {
    animation: none;
    transition: none;
  }
}

/* ── Stack: cards stick under the nav and the next one slides over ─────── */

@media (min-width: 900px) and (min-height: 680px) {
  .mv .mvx__stack {
    gap: 40px;
  }

  .mv .mvx__card {
    position: sticky;
    top: calc(96px + var(--i) * 14px);
    display: grid;
    align-items: center;
    min-height: min(640px, calc(100vh - 140px));
    box-shadow: 0 0 0 1px var(--mvx-edge), 0 -1px 3px rgb(11 18 32 / 0.05);
    /* Covered by the next card: sink back from the top edge and dim */
    transform: scale(calc(1 - var(--p, 0) * 0.06));
    transform-origin: 50% 0;
    filter: brightness(calc(1 - var(--p, 0) * 0.22)) saturate(calc(1 - var(--p, 0) * 0.3));
    will-change: transform, filter;
  }

  .mv .mvx__grid {
    opacity: calc(1 - var(--p, 0) * 0.55);
  }

  /* Coming in: the screen tilts up off the card and settles flat */
  .mv .mvx__visual {
    transform: perspective(1600px) rotateX(calc((1 - var(--e, 1)) * 14deg))
      translateY(calc((1 - var(--e, 1)) * 48px)) scale(calc(0.96 + var(--e, 1) * 0.04));
    transform-origin: 50% 100%;
  }

  .mv .mvx__copy {
    opacity: calc(0.2 + var(--e, 1) * 0.8);
    transform: translateY(calc((1 - var(--e, 1)) * 24px));
  }
}

@media (max-width: 899px) {
  .mv .mvx__grid,
  .mv .mvx__card:not(.mvx__card--dark) .mvx__grid {
    grid-template-columns: 1fr;
    gap: 28px;
  }

  .mv .mvx__card:not(.mvx__card--dark) .mvx__visual {
    order: 0;
  }

  .mv .mvx__visual {
    order: 2;
  }

  .mv .mvx__card {
    border-radius: 22px;
  }
}

@media (max-width: 479px) {
  .mv .mvx__grid {
    padding: 28px 20px 20px;
  }

  .mv .mvx__shot,
  .mv .mvx__zoom {
    border-radius: 8px;
  }
}
</style>
