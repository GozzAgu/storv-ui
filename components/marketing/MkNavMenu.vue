<template>
  <div
    ref="rootEl"
    class="mkm"
    @pointerenter="onEnter"
    @pointerleave="onLeave"
    @focusout="onFocusOut"
  >
    <button
      ref="triggerEl"
      type="button"
      class="mk-nav-link mkm__trigger"
      :class="{ 'is-open': open }"
      :aria-expanded="open"
      :aria-controls="panelId"
      @click="onClick"
    >
      {{ label }}
      <ChevronDown :size="14" class="mkm__chevron" aria-hidden="true" />
    </button>

    <Transition name="mkm">
      <div v-if="open" :id="panelId" class="mkm__panel">
        <div class="mkm__main">
          <NuxtLink :to="heading.to" class="mkm__heading" @click="close()">
            {{ heading.label }}
            <span class="mkm__heading-more">
              {{ heading.more ?? 'See all' }}
              <ArrowRight :size="14" aria-hidden="true" />
            </span>
          </NuxtLink>
          <ul class="mkm__grid">
            <li v-for="item in items" :key="item.title">
              <NuxtLink
                :to="item.to"
                class="mkm__item"
                :class="item.tint ? `mk-tint--${item.tint}` : undefined"
                @click="close()"
              >
                <span class="mkm__icon" aria-hidden="true">
                  <component :is="item.icon" :size="20" :stroke-width="2" />
                </span>
                <span class="mkm__title">
                  {{ item.title }}
                  <ArrowRight class="mkm__go" :size="14" :stroke-width="2.25" aria-hidden="true" />
                </span>
                <span class="mkm__text">{{ item.text }}</span>
              </NuxtLink>
            </li>
          </ul>
        </div>

        <div class="mkm__side">
          <div v-for="group in side.groups" :key="group.heading" class="mkm__group">
            <p class="mkm__side-heading">{{ group.heading }}</p>
            <ul class="mkm__list">
              <li v-for="item in group.items" :key="item.label">
                <NuxtLink
                  v-if="item.to"
                  :to="item.to"
                  class="mkm__list-item mkm__list-link"
                  @click="close()"
                >
                  <span class="mkm__list-icon" aria-hidden="true">
                    <component :is="item.icon" :size="15" :stroke-width="2" />
                  </span>
                  <span class="mkm__list-label">{{ item.label }}</span>
                  <span v-if="item.soon" class="mkm__soon">Soon</span>
                </NuxtLink>
                <span v-else class="mkm__list-item">
                  <span class="mkm__list-icon" aria-hidden="true">
                    <component :is="item.icon" :size="15" :stroke-width="2" />
                  </span>
                  <span class="mkm__list-label">{{ item.label }}</span>
                  <span v-if="item.soon" class="mkm__soon">Soon</span>
                </span>
              </li>
            </ul>
          </div>
          <NuxtLink v-if="side.link" :to="side.link.to" class="mkm__cta" @click="close()">
            {{ side.link.label }}
            <span class="mkm__cta-arrow" aria-hidden="true">
              <ArrowRight :size="15" :stroke-width="2.25" />
            </span>
          </NuxtLink>
        </div>
      </div>
    </Transition>
  </div>
</template>

<script lang="ts">
import { ref as sharedRef } from 'vue'

/** The id of the one dropdown that is open, shared by every menu in the header */
const openMenuId = sharedRef<string | null>(null)
</script>

<script setup lang="ts">
import { onBeforeUnmount, ref, useId, watch, type Component } from 'vue'
import { ArrowRight, ChevronDown } from '~/icons'

export interface MkNavMenuItem {
  icon: Component
  title: string
  text: string
  to: string
  /** Area tint for the icon, e.g. 'sand' (see `.mk-tint--*`). */
  tint?: string
}

export interface MkNavMenuSideItem {
  icon: Component
  label: string
  to?: string
  /** Not in the app yet: shows a Soon tag */
  soon?: boolean
}

export interface MkNavMenuSideGroup {
  heading: string
  items: MkNavMenuSideItem[]
}

defineProps<{
  label: string
  /** The panel's small heading, linking to the full page */
  heading: { label: string; to: string; more?: string }
  items: MkNavMenuItem[]
  side: {
    groups: MkNavMenuSideGroup[]
    link?: { label: string; to: string }
  }
}>()

const route = useRoute()
const panelId = useId()
const open = ref(false)
const rootEl = ref<HTMLElement | null>(null)
const triggerEl = ref<HTMLButtonElement | null>(null)
let leaveTimer: ReturnType<typeof setTimeout> | undefined
let hoverOpenedAt = 0

function close(returnFocus = false) {
  if (!open.value) return
  open.value = false
  if (returnFocus) triggerEl.value?.focus()
}

/* Hover opens it with a mouse; touch and keyboard use the button */
function onEnter(event: PointerEvent) {
  if (event.pointerType !== 'mouse') return
  clearTimeout(leaveTimer)
  if (!open.value) hoverOpenedAt = Date.now()
  open.value = true
}

/* A click right after hover opened the menu means "open", not "close it again" */
function onClick() {
  if (open.value && Date.now() - hoverOpenedAt < 600) return
  open.value = !open.value
}

function onLeave(event: PointerEvent) {
  if (event.pointerType !== 'mouse') return
  clearTimeout(leaveTimer)
  leaveTimer = setTimeout(() => (open.value = false), 150)
}

function onFocusOut(event: FocusEvent) {
  const next = event.relatedTarget as Node | null
  if (next && rootEl.value?.contains(next)) return
  open.value = false
}

function onDocumentKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape') return
  const hadFocus = rootEl.value?.contains(document.activeElement)
  close(!!hadFocus)
}

function onDocumentPointerdown(event: PointerEvent) {
  if (!rootEl.value?.contains(event.target as Node)) close()
}

/* Opening this menu closes any other one straight away, so two never show at once */
watch(openMenuId, (id) => {
  if (id !== panelId && open.value) {
    clearTimeout(leaveTimer)
    open.value = false
  }
})

watch(open, (isOpen) => {
  if (isOpen) openMenuId.value = panelId
  else if (openMenuId.value === panelId) openMenuId.value = null
  if (isOpen) {
    document.addEventListener('keydown', onDocumentKeydown)
    document.addEventListener('pointerdown', onDocumentPointerdown)
  } else {
    document.removeEventListener('keydown', onDocumentKeydown)
    document.removeEventListener('pointerdown', onDocumentPointerdown)
  }
})

watch(
  () => route.fullPath,
  () => (open.value = false)
)

onBeforeUnmount(() => {
  clearTimeout(leaveTimer)
  document.removeEventListener('keydown', onDocumentKeydown)
  document.removeEventListener('pointerdown', onDocumentPointerdown)
})
</script>

<style>
/*
 * Header dropdowns (Product, Features). Wide screens only: below 1024px the burger menu takes
 * over. A two-part panel in the site's light style: the main areas as cards with two-tone
 * colour tiles, and a soft grey side column with short link lists and one blue call to action.
 */
.mk .mkm {
  position: relative;
}

.mk .mkm__panel {
  --mkm-line: #e8ebf2;
  --mkm-ink: var(--mv-ink, #0b1220);
  --mkm-ink-2: var(--mv-ink-2, #4b5468);
  --mkm-blue: var(--mv-accent, #3d63f2);

  position: absolute;
  z-index: 20;
  top: calc(100% + 12px);
  left: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 284px;
  width: 820px;
  overflow: hidden;
  border-radius: 24px;
  background: #ffffff;
  box-shadow: 0 0 0 1px rgb(11 18 32 / 0.06), 0 18px 40px -24px rgb(16 24 40 / 0.18);
  color: var(--mkm-ink);
  text-align: left;
}

/* An invisible bridge, so the pointer can travel from the button to the panel */
.mk .mkm__panel::before {
  position: absolute;
  inset: -16px 0 auto;
  height: 16px;
  content: '';
}

.mk .mkm__main {
  padding: 14px;
}

.mk .mkm__heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 0 0 6px;
  padding: 10px 14px 14px;
  color: var(--mkm-blue);
  font: 600 0.75rem / 1 var(--s-font-sans);
  letter-spacing: 0.1em;
  text-decoration: none;
  text-transform: uppercase;
}

.mk .mkm__heading-more {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 7px 12px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--mkm-blue) 8%, transparent);
  color: var(--mkm-blue);
  font-size: 0.8125rem;
  letter-spacing: 0;
  text-transform: none;
  transition: background-color 150ms ease;
}

.mk .mkm__heading:hover .mkm__heading-more {
  background: color-mix(in srgb, var(--mkm-blue) 14%, transparent);
}

.mk .mkm__heading-more svg {
  transition: transform 150ms ease;
}

.mk .mkm__heading:hover .mkm__heading-more svg {
  transform: translateX(3px);
}

.mk .mkm__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 4px;
  margin: 0;
  padding: 0;
  list-style: none;
}

/* Each area's colour: the homepage's bright set, keyed by the old tint names */
.mk .mkm__item {
  --c: var(--mkm-blue);
}

.mk .mkm__item.mk-tint--sky {
  --c: #3d63f2;
}

.mk .mkm__item.mk-tint--sand {
  --c: #ea580c;
}

.mk .mkm__item.mk-tint--peach {
  --c: #16a34a;
}

.mk .mkm__item.mk-tint--rose {
  --c: #e11d48;
}

.mk .mkm__item.mk-tint--sage {
  --c: #0d9488;
}

.mk .mkm__item.mk-tint--lilac {
  --c: #7c3aed;
}

.mk .mkm__item {
  display: grid;
  grid-template-columns: 44px minmax(0, 1fr);
  gap: 3px 14px;
  align-content: start;
  height: 100%;
  padding: 14px;
  border-radius: 16px;
  color: inherit;
  text-decoration: none;
  transition: background-color 180ms ease, box-shadow 180ms ease;
}

.mk .mkm__item:hover {
  background: color-mix(in srgb, var(--c) 6%, #ffffff);
}

/* A two-tone tile: a soft wash of the area's colour with a brighter blob in one corner */
.mk .mkm__icon {
  position: relative;
  display: grid;
  grid-row: span 2;
  place-items: center;
  width: 44px;
  height: 44px;
  overflow: hidden;
  border-radius: 13px;
  background: color-mix(in srgb, var(--c) 12%, #ffffff);
  color: var(--c);
  transition: transform 260ms cubic-bezier(0.3, 1.6, 0.5, 1);
}

.mk .mkm__icon::before {
  position: absolute;
  right: -10px;
  bottom: -12px;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--c) 22%, transparent);
  content: '';
}

.mk .mkm__icon svg {
  position: relative;
}

.mk .mkm__item:hover .mkm__icon {
  transform: rotate(-6deg) scale(1.06);
}

.mk .mkm__title {
  display: flex;
  align-items: center;
  gap: 6px;
  padding-top: 2px;
  color: var(--mkm-ink);
  font: 600 0.96875rem / 1.3 var(--s-font-sans);
  letter-spacing: -0.01em;
}

/* A small arrow slides in beside the title on hover */
.mk .mkm__go {
  flex: none;
  color: var(--c);
  opacity: 0;
  transform: translateX(-4px);
  transition: opacity 160ms ease, transform 200ms ease;
}

.mk .mkm__item:hover .mkm__go,
.mk .mkm__item:focus-visible .mkm__go {
  opacity: 1;
  transform: none;
}

.mk .mkm__text {
  color: var(--mkm-ink-2);
  font: 400 0.84375rem / 1.45 var(--s-font-sans);
}

.mk .mkm__side {
  display: flex;
  flex-direction: column;
  gap: 20px;
  margin: 8px;
  padding: 20px 14px 14px;
  border-radius: 18px;
  background: var(--mv-band-grey, #eef0f5);
}

.mk .mkm__side-heading {
  margin: 0 0 8px;
  padding-inline: 6px;
  color: var(--mv-ink-3, #6b7385);
  font: 600 0.6875rem / 1 var(--s-font-sans);
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.mk .mkm__list {
  display: grid;
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.mk .mkm__list-item {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 38px;
  padding: 4px 6px;
  border-radius: 10px;
  color: var(--mkm-ink);
  font: 500 0.84375rem / 1.3 var(--s-font-sans);
  text-decoration: none;
}

.mk .mkm__list-icon {
  display: grid;
  flex: none;
  place-items: center;
  width: 28px;
  height: 28px;
  border-radius: 8px;
  background: #ffffff;
  color: var(--mkm-ink-2);
  transition: color 150ms ease, background-color 150ms ease;
}

.mk .mkm__list-label {
  flex: 1;
  min-width: 0;
}

.mk .mkm__list-link {
  transition: background-color 150ms ease;
}

.mk .mkm__list-link:hover {
  background: #ffffff;
}

.mk .mkm__list-link:hover .mkm__list-icon {
  background: var(--mkm-blue);
  color: #ffffff;
}

/* Coming soon: the site's yellow marker */
.mk .mkm__soon {
  padding: 4px 8px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--mv-marker, #f5b941) 28%, #ffffff);
  color: #8a5a00;
  font: 600 0.6875rem / 1 var(--s-font-sans);
}

.mk .mkm__cta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: auto;
  padding: 8px 8px 8px 16px;
  border-radius: 999px;
  background: var(--mkm-blue);
  color: #ffffff;
  font: 600 0.875rem / 1.2 var(--s-font-sans);
  text-decoration: none;
  transition: transform 180ms ease, box-shadow 180ms ease;
}

.mk .mkm__cta:hover {
  background: color-mix(in srgb, var(--mkm-blue) 88%, #000000);
}

.mk .mkm__cta-arrow {
  display: grid;
  place-items: center;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: #ffffff;
  color: var(--mkm-blue);
  transition: transform 180ms ease;
}

.mk .mkm__cta:hover .mkm__cta-arrow {
  transform: translateX(2px);
}

.mk :is(.mkm__item, .mkm__heading, .mkm__list-link, .mkm__cta):focus-visible {
  outline: 2px solid var(--mkm-blue);
  outline-offset: -2px;
}

/* At the top of the page the links are stacked, so a menu opens to their right and never
   covers the other links */
.mk .mk-header__nav .mkm__panel {
  top: -14px;
  left: 140px;
}

.mk .mk-header__nav .mkm__panel::before {
  inset: 0 auto 0 -60px;
  width: 60px;
  height: auto;
}

/* In the floating pill the panel centres under the whole pill, so it never runs off screen */
.mk .mk-pillnav .mkm {
  position: static;
}

.mk .mk-pillnav .mkm__panel {
  top: calc(100% + 14px);
  left: 50%;
  translate: -50% 0;
}

.mk .mk-pillnav .mkm__panel::before {
  inset: -20px 0 auto;
  height: 20px;
}

/* Open and close: a short rise; closing is quicker, so switching never shows two at once */
.mk .mkm-enter-active {
  transition: opacity 160ms ease, transform 200ms ease;
}

.mk .mkm-leave-active {
  transition: opacity 90ms ease, transform 90ms ease;
}

.mk .mkm-enter-from,
.mk .mkm-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}

.mk .mk-header__nav .mkm-enter-from,
.mk .mk-header__nav .mkm-leave-to {
  transform: translateX(-6px);
}

@media (prefers-reduced-motion: reduce) {
  .mk .mkm-enter-active,
  .mk .mkm-leave-active,
  .mk :is(.mkm__icon, .mkm__go, .mkm__item, .mkm__cta, .mkm__cta-arrow, .mkm__heading-more svg) {
    transition: none;
  }
}
</style>
