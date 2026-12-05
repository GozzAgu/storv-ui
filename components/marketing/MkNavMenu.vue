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
                  <component :is="item.icon" :size="18" :stroke-width="1.85" />
                </span>
                <span class="mkm__title">{{ item.title }}</span>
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
                  <component :is="item.icon" :size="16" :stroke-width="1.85" aria-hidden="true" />
                  <span class="mkm__list-label">{{ item.label }}</span>
                  <span v-if="item.soon" class="mkm__soon">Soon</span>
                </NuxtLink>
                <span v-else class="mkm__list-item">
                  <component :is="item.icon" :size="16" :stroke-width="1.85" aria-hidden="true" />
                  <span class="mkm__list-label">{{ item.label }}</span>
                  <span v-if="item.soon" class="mkm__soon">Soon</span>
                </span>
              </li>
            </ul>
          </div>
          <NuxtLink v-if="side.link" :to="side.link.to" class="mkm__cta" @click="close()">
            {{ side.link.label }}
            <ArrowRight :size="15" aria-hidden="true" />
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
 * over. A two-part panel: the main areas as a grid of icon tiles, and a tinted side column
 * with short link lists and the menu's one call to action.
 */
.mk .mkm {
  position: relative;
}

.mk .mkm__panel {
  --mkm-line: color-mix(in srgb, var(--s-text) 9%, transparent);
  --mkm-side: color-mix(in srgb, var(--s-accent) 4%, var(--s-surface));

  position: absolute;
  z-index: 20;
  top: calc(100% + 12px);
  left: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 248px;
  width: 760px;
  overflow: hidden;
  border-radius: 18px;
  background: var(--s-surface);
  box-shadow: 0 0 0 1px var(--mkm-line), 0 2px 6px -2px rgb(16 24 40 / 0.06),
    0 32px 64px -28px rgb(16 24 40 / 0.32);
  color: var(--s-text);
  text-align: left;
}

html.dark .mk .mkm__panel {
  --mkm-line: rgb(255 255 255 / 0.09);
  --mkm-side: rgb(255 255 255 / 0.025);

  background: #12151f;
  box-shadow: 0 0 0 1px var(--mkm-line), 0 32px 64px -24px rgb(0 0 0 / 0.75);
}

/* An invisible bridge, so the pointer can travel from the button to the panel */
.mk .mkm__panel::before {
  position: absolute;
  inset: -16px 0 auto;
  height: 16px;
  content: '';
}

.mk .mkm__main {
  padding: 10px;
}

.mk .mkm__heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 0 0 6px;
  padding: 12px 12px 14px;
  border-bottom: 1px solid var(--mkm-line);
  color: var(--s-text-muted);
  font: 600 0.6875rem / 1 var(--s-font-sans);
  letter-spacing: 0.12em;
  text-decoration: none;
  text-transform: uppercase;
}

.mk .mkm__heading-more {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--s-accent);
  letter-spacing: 0.04em;
  text-transform: none;
  font-size: 0.8125rem;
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
  gap: 2px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.mk .mkm__item {
  display: grid;
  grid-template-columns: 24px minmax(0, 1fr);
  gap: 2px 12px;
  align-content: start;
  height: 100%;
  padding: 12px;
  border-radius: 12px;
  color: inherit;
  text-decoration: none;
  transition: background-color 150ms ease;
}

.mk .mkm__item:hover {
  background: color-mix(in srgb, var(--s-text) 4.5%, transparent);
}

/* Just the icon, in its area's colour: no tile behind it */
.mk .mkm__icon {
  display: grid;
  grid-row: span 2;
  place-items: start center;
  width: 24px;
  padding-top: 2px;
  color: var(--tint-ink, var(--s-accent));
  transition: transform 150ms ease;
}

.mk .mkm__item:hover .mkm__icon {
  transform: scale(1.08);
}

.mk .mkm__title {
  color: var(--s-text);
  font: 600 0.9375rem / 1.3 var(--s-font-sans);
  letter-spacing: -0.01em;
}

.mk .mkm__text {
  color: var(--s-text-muted);
  font: 400 0.8125rem / 1.4 var(--s-font-sans);
}

.mk .mkm__side {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 22px 18px 16px;
  border-left: 1px solid var(--mkm-line);
  background: var(--mkm-side);
}

.mk .mkm__side-heading {
  margin: 0 0 8px;
  color: var(--s-text-muted);
  font: 600 0.6875rem / 1 var(--s-font-sans);
  letter-spacing: 0.12em;
  text-transform: uppercase;
}

.mk .mkm__list {
  display: grid;
  gap: 1px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.mk .mkm__list-item {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 32px;
  margin-inline: -8px;
  padding-inline: 8px;
  border-radius: 8px;
  color: var(--s-text);
  font: 500 0.8125rem / 1.3 var(--s-font-sans);
  text-decoration: none;
}

.mk .mkm__list-item svg {
  flex: none;
  color: var(--s-text-muted);
}

.mk .mkm__list-label {
  flex: 1;
  min-width: 0;
}

.mk .mkm__list-link {
  transition: background-color 150ms ease;
}

.mk .mkm__list-link:hover {
  background: color-mix(in srgb, var(--s-text) 5%, transparent);
}

.mk .mkm__list-link:hover svg {
  color: var(--s-accent);
}

.mk .mkm__soon {
  padding: 3px 7px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--s-accent) 10%, transparent);
  color: var(--s-accent);
  font: 600 0.6875rem / 1 var(--s-font-sans);
}

.mk .mkm__cta {
  display: inline-flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-top: auto;
  padding: 10px 12px;
  border-radius: 10px;
  background: var(--s-text);
  color: var(--s-surface);
  font: 600 0.8125rem / 1.2 var(--s-font-sans);
  text-decoration: none;
  transition: opacity 150ms ease;
}

html.dark .mk .mkm__cta {
  background: #fff;
  color: #12151f;
}

.mk .mkm__cta svg {
  transition: transform 150ms ease;
}

.mk .mkm__cta:hover svg {
  transform: translateX(3px);
}

.mk :is(.mkm__item, .mkm__heading, .mkm__list-link, .mkm__cta):focus-visible {
  outline: 2px solid var(--s-accent);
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
  .mk :is(.mkm__icon, .mkm__cta svg, .mkm__heading-more svg) {
    transition: none;
  }
}
</style>
