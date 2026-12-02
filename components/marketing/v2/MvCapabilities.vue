<template>
  <section id="product" class="mv-section mvx" aria-label="What Storvv does">
    <div class="mk-container">
      <!-- Each area is a card; on larger screens they stick and stack as you scroll -->
      <ol class="mvx__stack">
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
                {{ block.kicker }}
              </p>
              <h2 :id="`mvx-${block.id}`" class="mvx__title">
                {{ block.title }}
                <span class="mvx__accent">{{ block.accent }}</span>
              </h2>
              <p class="mvx__text">{{ block.text }}</p>
              <NuxtLink :to="block.to" class="mvx__btn">
                {{ block.link }}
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
        <figcaption class="mvx-preview__caption">{{ preview.kicker }}</figcaption>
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
import { ref } from 'vue'
import { ArrowRight, Maximize2, X } from '~/icons'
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

// Every line is something the app does today
const blocks = [
  {
    id: 'inventory',
    kicker: 'Inventory and branches',
    title: 'One stock count,',
    accent: 'every branch.',
    text: 'See what each shop holds by category or by its own number, from IMEI and serial to engine and chassis, and move stock between branches without a phone call.',
    link: 'See inventory features',
    to: '/features?area=inventory#explore',
    src: appShot('branches'),
    alt: 'Storvv branch transfers: stock moving between branches, with the items and whether it was received',
  },
  {
    id: 'selling',
    kicker: 'Selling and receipts',
    title: 'Ring up a sale',
    accent: 'in seconds.',
    text: 'Scan or search, take cash, transfer, card or a split, and send the receipt on WhatsApp before the customer leaves. Keep selling when the internet drops.',
    link: 'See selling features',
    to: '/features?area=sales#explore',
    src: appShot('sales'),
    alt: 'Storvv sales: receipts with customer, items, total and payment status',
  },
  {
    id: 'stock',
    kicker: 'Low stock and write-offs',
    title: 'Know what is low,',
    accent: 'and where it went.',
    text: 'Set a low-stock level, export a reorder list to Excel, and see a reason for every unit that leaves without a sale.',
    link: 'See stock features',
    to: '/features?area=inventory#explore',
    src: appShot('inventory'),
    alt: 'Storvv inventory: categories with stock value, item counts and a low-stock flag',
  },
  {
    id: 'team',
    kicker: 'Staff and roles',
    title: 'Everyone sees',
    accent: 'what their job needs.',
    text: 'Cashiers sell, managers approve, and only the people you choose see costs and profit. Every change is logged with a name.',
    link: 'See team features',
    to: '/features?area=team#explore',
    src: appShot('team'),
    alt: 'Storvv team: departments with their staff and managers',
  },
]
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
  border-radius: 22px;
  background: var(--mvx-bg);
  box-shadow: 0 0 0 1px var(--mvx-edge);
}

.mv .mvx__card--dark {
  --mvx-bg: #3d63f2;
  --mvx-edge: #3456db;
  --mvx-ink: #ffffff;
  --mvx-ink-2: rgb(255 255 255 / 0.9);
  --mvx-accent: #c9d3ff;
  --mvx-btn-bg: #ffffff;
  --mvx-btn-ink: #2346cf;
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
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0 0 20px;
  color: var(--mvx-ink-2);
  font: 500 0.75rem / 1 var(--s-font-sans);
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.mv .mvx__kicker .mv-num {
  color: var(--mvx-accent);
}

.mv .mvx__title {
  margin: 0;
  color: var(--mvx-ink);
  font: 700 clamp(2rem, 4vw, 3.25rem) / 1.06 var(--s-font-sans);
  letter-spacing: -0.035em;
  text-wrap: balance;
}

.mv .mvx__accent {
  display: block;
  color: var(--mvx-accent);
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

.mv .mvx__zoom {
  position: relative;
  display: block;
  width: 100%;
  padding: 0;
  border: 0;
  border-radius: 12px;
  background: none;
  cursor: zoom-in;
}

.mv .mvx__shot {
  display: block;
  width: 100%;
  height: auto;
  border-radius: 12px;
  box-shadow: 0 0 0 1px var(--mvx-edge), 0 8px 20px -16px rgb(11 18 32 / 0.3);
  transition: transform 0.3s ease;
}

.mv .mvx__card--dark .mvx__shot {
  box-shadow: 0 0 0 1px rgb(255 255 255 / 0.1), 0 8px 20px -16px rgb(0 0 0 / 0.5);
}

.mv .mvx__zoom:hover .mvx__shot {
  transform: scale(1.01);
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
  .mv .mvx__shot,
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
    box-shadow: 0 0 0 1px var(--mvx-edge), 0 -6px 18px -14px rgb(11 18 32 / 0.18);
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
