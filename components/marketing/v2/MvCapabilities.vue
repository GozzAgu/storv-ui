<template>
  <section id="product" class="mv-section mvx" aria-labelledby="mvx-title">
    <div class="mk-container">
      <header class="mvx__head">
        <p class="mvx__eyebrow">A day at the counter</p>
        <h2 id="mvx-title" class="mv-h2 mv-mark-host">
          Your whole shop, <MvMark>screen by screen.</MvMark>
        </h2>
        <p class="mv-lede">The four screens you will use every day. Scroll and watch each one.</p>
      </header>

      <!-- The flow: steps on the left; on wide screens the app screen on the right stays put
           and changes to match the step in the middle of the window -->
      <div class="mvx__flow" :style="{ '--tone': blocks[active]!.tone }">
        <ol class="mvx__steps">
          <li
            v-for="(block, i) in blocks"
            :key="block.id"
            :ref="(el) => (stepEls[i] = el as HTMLElement | null)"
            class="mvx__step"
            :class="{ 'is-active': active === i, 'is-done': i < active }"
            :style="{ '--c': block.tone }"
          >
            <span class="mvx__dot" aria-hidden="true">{{ i + 1 }}</span>
            <article class="mvx__copy" :aria-labelledby="`mvx-${block.id}`">
              <p class="mvx__tag">
                <component :is="block.icon" :size="16" :stroke-width="2" aria-hidden="true" />
                {{ block.tag }}
              </p>
              <h3 :id="`mvx-${block.id}`" class="mvx__title mv-mark-host">
                {{ block.title }}
                <MvMark class="mvx__accent">{{ block.accent }}</MvMark>
              </h3>
              <p class="mvx__text">{{ block.text }}</p>
              <p class="mvx__note" aria-hidden="true">{{ block.note }}</p>
              <NuxtLink
                :to="block.to"
                class="mvx__btn"
                :aria-label="`See how: ${block.title} ${block.accent}`"
              >
                See how
                <ArrowRight :size="16" :stroke-width="2" aria-hidden="true" />
              </NuxtLink>

              <!-- Phones and tablets: each step carries its own screen -->
              <figure class="mvx__inline">
                <button
                  type="button"
                  class="mvx__zoom"
                  :aria-label="`View larger: ${block.alt}`"
                  @click="openPreview(block, $event)"
                >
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
                </button>
              </figure>
            </article>
          </li>
        </ol>

        <!-- Wide screens: one window that follows the steps -->
        <div class="mvx__stage" aria-hidden="true">
          <div class="mvx__stage-inner">
            <span class="mvx__wash" />
            <button
              type="button"
              class="mvx__zoom mvx__zoom--stage"
              tabindex="-1"
              @click="openPreview(blocks[active]!, $event)"
            >
              <span class="mvx__chrome">
                <span class="mvx__dots"><i /><i /><i /></span>
                <span class="mvx__url">app.storvv.com/{{ blocks[active]!.path }}</span>
              </span>
              <span class="mvx__shots">
                <img
                  v-for="(block, i) in blocks"
                  :key="block.id"
                  class="mvx__shot"
                  :class="{ 'is-shown': active === i }"
                  :src="block.src"
                  alt=""
                  width="1440"
                  height="900"
                  loading="lazy"
                  decoding="async"
                />
              </span>
              <span class="mvx__zoom-tag">
                <Maximize2 :size="14" :stroke-width="2" />
                View larger
              </span>
            </button>
            <p class="mvx__pager">
              <span
                v-for="(block, i) in blocks"
                :key="block.id"
                class="mvx__pip"
                :class="{ 'is-active': active === i }"
                :style="{ '--c': block.tone }"
              />
            </p>
          </div>
        </div>
      </div>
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
import '@fontsource-variable/caveat'
import MvMark from '~/components/marketing/v2/MvMark.vue'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { ArrowLeftRight, ArrowRight, Maximize2, Receipt, Repeat, ScanBarcode, X } from '~/icons'
import { appShot } from '~/utils/marketing-shots'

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

// Every line is something the app does today; the notes are the owner's side of it
const blocks = [
  {
    id: 'imei',
    tag: 'Inventory',
    icon: ScanBarcode,
    tone: '#3d63f2',
    title: 'Every item,',
    accent: 'tracked by its code.',
    text: 'Each phone saved once by IMEI, each laptop by serial. Duplicates are refused.',
    note: 'No more selling the same phone twice!',
    to: '/features?area=inventory#explore',
    path: 'inventory',
    src: appShot('inventory'),
    alt: 'Storvv inventory: categories with stock value, item counts and a low-stock flag',
  },
  {
    id: 'selling',
    tag: 'Sales',
    icon: Receipt,
    tone: '#16a34a',
    title: 'Ring up a sale',
    accent: 'in seconds.',
    text: 'Split it or let them pay bit by bit. The warranty prints on the receipt.',
    note: 'Cash, transfer or POS. All recorded.',
    to: '/features?area=sales#explore',
    path: 'sales',
    src: appShot('sales'),
    alt: 'Storvv sales: receipts with customer, items, total and payment status',
  },
  {
    id: 'tradeins',
    tag: 'Trade-ins',
    icon: Repeat,
    tone: '#ea580c',
    title: 'Their old phone,',
    accent: 'off the new price.',
    text: 'Take it in as part payment. The credit shows on the receipt.',
    note: 'The maths is done for you.',
    to: '/features?area=sales#explore',
    path: 'buybacks',
    src: appShot('tradeins'),
    alt: 'Storvv customer trade-ins: an iPhone and accessories taken in from customers, with what was paid and how',
  },
  {
    id: 'branches',
    tag: 'Branches',
    icon: ArrowLeftRight,
    tone: '#7c3aed',
    title: 'One stock count,',
    accent: 'every branch.',
    text: 'Move stock between shops and see it arrive. Staff only see their own job.',
    note: 'No more driving round to count.',
    to: '/features?area=branches#explore',
    path: 'branches',
    src: appShot('branches'),
    alt: 'Storvv branch transfers: stock moving between branches, with the items and whether it was received',
  },
]

/*
 * The step nearest the middle of the window is the active one: it lights up, and the window
 * on the right shows its screen. Watched with an observer on a thin band across the middle.
 */
const active = ref(0)
const stepEls = ref<(HTMLElement | null)[]>([])
let stepObserver: IntersectionObserver | null = null

onMounted(() => {
  if (!('IntersectionObserver' in window)) return
  stepObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        const i = stepEls.value.indexOf(entry.target as HTMLElement)
        if (i >= 0) active.value = i
      }
    },
    { rootMargin: '-45% 0px -45% 0px' }
  )
  for (const el of stepEls.value) if (el) stepObserver.observe(el)
})

onBeforeUnmount(() => stepObserver?.disconnect())
</script>

<style>
.mv .mvx {
  --hand: 'Caveat Variable', 'Noteworthy', 'Bradley Hand', 'Segoe Print', cursive;
}

.mv .mvx__head {
  max-width: 720px;
  margin: 0 auto clamp(40px, 6vw, 72px);
  text-align: center;
}

.mv .mvx__head .mv-lede {
  margin-inline: auto;
}

.mv .mvx__eyebrow {
  margin: 0 0 14px;
  color: var(--mv-accent);
  font: 600 0.8125rem / 1 var(--s-font-sans);
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

/* ── The flow: steps beside a window that stays in view ─────────────────── */

.mv .mvx__flow {
  display: grid;
  grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.25fr);
  gap: clamp(32px, 5vw, 80px);
}

.mv .mvx__steps {
  position: relative;
  margin: 0;
  padding: 0;
  list-style: none;
}

/* The rail: a dotted line down the left, the numbered dots sit on it */
.mv .mvx__steps::before {
  position: absolute;
  top: 24px;
  bottom: 24px;
  left: 19px;
  border-left: 2px dotted var(--mv-line);
  content: '';
}

.mv .mvx__step {
  position: relative;
  display: grid;
  grid-template-columns: 40px minmax(0, 1fr);
  gap: 24px;
  align-items: start;
  min-height: 72vh;
  padding: 8vh 0;
}

.mv .mvx__step:first-child {
  padding-top: 0;
}

.mv .mvx__step:last-child {
  min-height: 0;
  padding-bottom: 12vh;
}

.mv .mvx__dot {
  position: relative;
  z-index: 1;
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 999px;
  background: var(--mv-surface);
  box-shadow: 0 0 0 2px var(--mv-line);
  color: var(--mv-ink-3);
  font: 700 0.9375rem / 1 var(--s-font-sans);
  transition: background-color 0.35s ease, color 0.35s ease, box-shadow 0.35s ease,
    transform 0.35s cubic-bezier(0.3, 1.5, 0.5, 1);
}

.mv .mvx__step.is-done .mvx__dot {
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--c) 45%, transparent);
  color: var(--c);
}

.mv .mvx__step.is-active .mvx__dot {
  background: var(--c);
  box-shadow: 0 0 0 6px color-mix(in srgb, var(--c) 18%, transparent);
  color: #ffffff;
  transform: scale(1.1);
}

/* Steps not in focus rest a little quieter */
.mv .mvx__copy {
  opacity: 0.4;
  transition: opacity 0.4s ease;
}

.mv .mvx__step.is-active .mvx__copy {
  opacity: 1;
}

.mv .mvx__tag {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  margin: 6px 0 16px;
  padding: 6px 11px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--c) 10%, transparent);
  color: var(--c);
  font: 600 0.8125rem / 1 var(--s-font-sans);
}

.mv .mvx__title {
  margin: 0;
  color: var(--mv-ink);
  font: 700 clamp(1.875rem, 3.2vw, 2.75rem) / 1.08 var(--mv-font-display);
  letter-spacing: -0.035em;
  text-wrap: balance;
}

.mv .mvx__accent {
  color: inherit;
}

.mv .mvx__text {
  max-width: 440px;
  margin: 18px 0 0;
  color: var(--mv-ink-2);
  font: 400 1.0625rem / 1.6 var(--s-font-sans);
}

/* The owner's side of it, in hand-writing */
.mv .mvx__note {
  margin: 14px 0 0;
  color: var(--c);
  font: 600 1.5rem / 1.1 var(--hand);
  rotate: -2deg;
  transform-origin: 0 50%;
}

.mv .mvx__btn {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-height: 46px;
  margin-top: 24px;
  padding: 0 20px;
  border-radius: 999px;
  background: var(--mv-ink);
  color: #ffffff;
  font: 600 0.9375rem / 1 var(--s-font-sans);
  text-decoration: none;
  transition: background-color 0.25s ease, transform 0.2s ease;
}

.mv .mvx__step.is-active .mvx__btn {
  background: var(--c);
}

.mv .mvx__btn svg {
  transition: transform 0.2s ease;
}

.mv .mvx__btn:hover {
  transform: translateY(-1px);
}

.mv .mvx__btn:hover svg {
  transform: translateX(3px);
}

.mv .mvx__btn:focus-visible {
  outline: 2px solid var(--c);
  outline-offset: 3px;
}

/* ── The window on the right ────────────────────────────────────────────── */

.mv .mvx__stage {
  position: relative;
}

.mv .mvx__stage-inner {
  position: sticky;
  top: calc(50vh - min(26vw, 260px));
  display: grid;
  gap: 18px;
  justify-items: center;
}

/* A soft wash of the step's colour behind the window, shifting as the steps change */
.mv .mvx__wash {
  position: absolute;
  z-index: -1;
  inset: -8% -6% 4%;
  border-radius: 40px;
  background: radial-gradient(
      60% 70% at 30% 20%,
      color-mix(in srgb, var(--tone) 22%, transparent),
      transparent 70%
    ),
    radial-gradient(
      50% 60% at 80% 90%,
      color-mix(in srgb, var(--tone) 14%, transparent),
      transparent 70%
    ),
    var(--mv-band-grey);
  transition: background 0.6s ease;
}

.mv .mvx__shots {
  position: relative;
  display: grid;
}

.mv .mvx__shots .mvx__shot {
  grid-area: 1 / 1;
  opacity: 0;
  transform: scale(1.02);
  transition: opacity 0.5s ease, transform 0.6s ease;
}

.mv .mvx__shots .mvx__shot.is-shown {
  opacity: 1;
  transform: none;
}

.mv .mvx__pager {
  display: flex;
  gap: 8px;
  margin: 0;
}

.mv .mvx__pip {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: var(--mv-line);
  transition: width 0.35s ease, background-color 0.35s ease;
}

.mv .mvx__pip.is-active {
  width: 28px;
  background: var(--c);
}

/* ── The window itself: a browser frame around the screenshot ──────────── */

.mv .mvx__inline {
  display: none;
  margin: 24px 0 0;
}

.mv .mvx__zoom {
  position: relative;
  display: block;
  width: 100%;
  padding: 0;
  overflow: hidden;
  border: 0;
  border-radius: 14px;
  background: #f6f7fb;
  box-shadow: 0 0 0 1px rgb(11 18 32 / 0.08), 0 0 0 6px rgb(255 255 255 / 0.7),
    0 0 0 7px rgb(11 26 58 / 0.06), 0 32px 64px -32px rgb(11 26 58 / 0.4);
  cursor: zoom-in;
  transition: transform 0.3s ease;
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
  outline: 2px solid var(--mv-accent);
  outline-offset: 4px;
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
  .mv .mvx__zoom-tag,
  .mv .mvx__dot,
  .mv .mvx__copy,
  .mv .mvx__wash,
  .mv .mvx__shots .mvx__shot {
    animation: none;
    transition: none;
  }
}

/* ── Phones and tablets: one step after another, each with its screen ──── */

@media (max-width: 899px) {
  .mv .mvx__flow {
    grid-template-columns: 1fr;
  }

  .mv .mvx__stage {
    display: none;
  }

  .mv .mvx__inline {
    display: block;
  }

  .mv .mvx__step,
  .mv .mvx__step:last-child {
    min-height: 0;
    padding: 0 0 56px;
  }

  .mv .mvx__copy {
    opacity: 1;
  }

  .mv .mvx__step .mvx__dot {
    background: var(--c);
    box-shadow: 0 0 0 6px color-mix(in srgb, var(--c) 18%, transparent);
    color: #ffffff;
  }

  .mv .mvx__btn {
    background: var(--c);
  }
}

@media (max-width: 479px) {
  .mv .mvx__step {
    grid-template-columns: 32px minmax(0, 1fr);
    gap: 14px;
  }

  .mv .mvx__dot {
    width: 32px;
    height: 32px;
    font-size: 0.8125rem;
  }

  .mv .mvx__steps::before {
    left: 15px;
  }

  .mv .mvx__note {
    font-size: 1.3125rem;
  }

  .mv .mvx__zoom {
    border-radius: 8px;
  }
}
</style>
