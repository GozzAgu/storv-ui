<template>
  <aside
    id="shell-sidebar"
    ref="rootEl"
    class="s-sidebar"
    :class="{
      's-sidebar--collapsed': collapsed,
      's-sidebar--lens': lensReady,
      's-sidebar--open': mobileOpen,
    }"
    aria-label="Main navigation"
    @pointerdown="onNavPress"
    @click="onNavPress"
    @transitionend.self="updateLens"
  >
    <div class="s-sidebar__head">
      <NuxtLink :to="homeTo" class="s-sidebar__brand" aria-label="Storvv home">
        <img v-if="collapsed" src="/brand/storvv-symbol-small.svg" alt="" class="s-sidebar__mark" />
        <img v-else :src="logoSrc" alt="" class="s-sidebar__logo" />
      </NuxtLink>
    </div>

    <div v-if="$slots.branch" class="s-sidebar__branch">
      <slot name="branch" />
    </div>

    <nav
      ref="navEl"
      class="s-sidebar__nav"
      :class="{ 's-sidebar__nav--busy': busy }"
      :style="navFit"
      aria-label="Sections"
    >
      <span
        class="s-sidebar__lens"
        :class="lensClass"
        :style="lensStyle(navLens)"
        aria-hidden="true"
      />
      <div v-for="section in sections" :key="section.id" class="s-sidebar__section">
        <p v-if="section.label && !collapsed" class="s-sidebar__section-label">
          {{ section.label }}
        </p>
        <div v-else-if="section.label" class="s-sidebar__divider" role="separator" />
        <ul class="s-sidebar__list" role="list">
          <li v-for="item in section.items" :key="item.name">
            <ShellSidebarItem
              :class="{ 's-nav-item--lensed': lensReady && item.name === targetName }"
              :item="item"
              :active="isActive(item)"
              :collapsed="collapsed"
              @tip="showTip"
              @untip="hideTip"
            />
          </li>
        </ul>
      </div>
    </nav>

    <div class="s-sidebar__foot">
      <div ref="footEl" class="s-sidebar__foot-nav">
        <span
          class="s-sidebar__lens"
          :class="lensClass"
          :style="lensStyle(footLens)"
          aria-hidden="true"
        />
        <ul class="s-sidebar__list" role="list">
          <li v-for="item in footerItems" :key="item.name">
            <ShellSidebarItem
              :class="{ 's-nav-item--lensed': lensReady && item.name === targetName }"
              :item="item"
              :active="isActive(item)"
              :collapsed="collapsed"
              @tip="showTip"
              @untip="hideTip"
            />
          </li>
        </ul>
      </div>
      <div class="s-sidebar__meta">
        <SIconButton
          class="s-sidebar__collapse"
          :label="collapsed ? 'Expand sidebar' : 'Collapse sidebar'"
          :aria-expanded="!collapsed"
          aria-controls="shell-sidebar"
          @click="emit('toggle-collapse')"
          @mouseenter="collapsed && showTip($event, 'Expand sidebar')"
          @mouseleave="hideTip"
        >
          <PanelLeftOpen v-if="collapsed" :size="20" :stroke-width="1.75" aria-hidden="true" />
          <PanelLeftClose v-else :size="20" :stroke-width="1.75" aria-hidden="true" />
        </SIconButton>
        <span v-if="!collapsed" class="s-sidebar__version">v{{ version }}</span>
      </div>
    </div>

    <div v-if="tip" class="s-tooltip" role="tooltip" :style="{ top: `${tip.top}px` }">
      {{ tip.text }}
    </div>
  </aside>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { PanelLeftClose, PanelLeftOpen } from '~/icons'
import ShellSidebarItem from '~/components/shell/ShellSidebarItem.vue'
import SIconButton from '~/components/s/SIconButton.vue'
import type { ShellNavItem, ShellNavSection } from '~/utils/shell-nav'

const props = defineProps<{
  sections: ShellNavSection[]
  footerItems: ShellNavItem[]
  isActive: (item: ShellNavItem) => boolean
  collapsed: boolean
  busy?: boolean
  homeTo: string
  logoSrc: string
  version: string
  /** Phones and tablets: the sidebar is shown as a slide-in menu. */
  mobileOpen?: boolean
}>()

const emit = defineEmits<{
  'toggle-collapse': []
  /** A link in the sidebar was followed (closes the slide-in menu, even on the current page). */
  navigate: []
}>()

const tip = ref<{ text: string; top: number } | null>(null)

function showTip(event: Event, text: string) {
  if (!props.collapsed) return
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
  tip.value = { text, top: Math.round(rect.top + rect.height / 2) }
}

function hideTip() {
  tip.value = null
}

watch(() => props.collapsed, hideTip)

/*
 * Selection lens: one highlight per list that glides to the selected item. It moves on click rather
 * than once the next page has loaded, and items keep their own highlight until it has measured.
 * Only the vertical position is measured: width follows the list in CSS, so collapsing the sidebar
 * (an animated width) never leaves the lens measured mid-animation.
 */
type Lens = { y: number; height: number; visible: boolean; ms: number }

const router = useRouter()
const rootEl = ref<HTMLElement | null>(null)
const navEl = ref<HTMLElement | null>(null)
const footEl = ref<HTMLElement | null>(null)
const navLens = ref<Lens | null>(null)
const footLens = ref<Lens | null>(null)
const lensReady = ref(false)
const lensAnimated = ref(false)
const pendingName = ref<string | null>(null)

/** What the CSS needs to size rows so every link fits the menu's height without scrolling. */
const navFit = computed(() => ({
  '--s-nav-items': String(props.sections.reduce((sum, section) => sum + section.items.length, 0)),
  '--s-nav-sections': String(props.sections.length),
  '--s-nav-labels': String(props.sections.filter((section) => section.label).length),
}))

const activeName = computed(() => {
  const items = [...props.sections.flatMap((section) => section.items), ...props.footerItems]
  return items.find((item) => props.isActive(item))?.name ?? null
})
const targetName = computed(() => pendingName.value ?? activeName.value)
const lensClass = computed(() => ({ 's-sidebar__lens--animated': lensAnimated.value }))

function lensStyle(lens: Lens | null) {
  if (!lens) return { opacity: '0' }
  return {
    height: `${lens.height}px`,
    transform: `translate3d(0, ${lens.y}px, 0)`,
    opacity: lens.visible ? '1' : '0',
    '--s-lens-ms': `${lens.ms}ms`,
  }
}

function measure(container: HTMLElement | null, current: Lens | null): Lens | null {
  if (!container) return current
  const name = targetName.value
  const link = name
    ? Array.from(container.querySelectorAll<HTMLElement>('.s-nav-item')).find(
        (el) => el.dataset.navName === name
      )
    : undefined
  if (!link) return current ? { ...current, visible: false } : null
  const box = container.getBoundingClientRect()
  const rect = link.getBoundingClientRect()
  const y = rect.top - box.top + container.scrollTop
  return { y, height: rect.height, visible: true, ms: glideMs(current, y) }
}

/**
 * Time to glide grows with the distance, so a step to the next item is brisk and a jump across the
 * menu has room to accelerate and settle instead of lurching (one fixed time made long jumps rush).
 */
function glideMs(current: Lens | null, y: number) {
  if (!current?.visible) return 0
  // Re-measured without moving (the page finished loading mid-glide): keep the glide's own time
  if (Math.abs(y - current.y) < 1) return current.ms
  const distance = Math.abs(y - current.y)
  return Math.round(Math.min(520, Math.max(280, 240 + distance * 0.6)))
}

function updateLens() {
  navLens.value = measure(navEl.value, navLens.value)
  footLens.value = measure(footEl.value, footLens.value)
}

/** Moves on press (pointer down), not on release, so the highlight answers the finger at once. */
function onNavPress(event: MouseEvent | PointerEvent) {
  if (event.type === 'click' && (event.target as HTMLElement | null)?.closest('a')) {
    emit('navigate')
  }
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  const link = (event.target as HTMLElement | null)?.closest<HTMLElement>('.s-nav-item')
  if (!link?.dataset.navName) return
  pendingName.value = link.dataset.navName
  if (event.type !== 'pointerdown') return
  // Pressed, then dragged off before letting go: no click, so put the highlight back
  const cancel = () => {
    window.removeEventListener('pointerup', release)
    if (pendingName.value === link.dataset.navName) pendingName.value = null
  }
  const release = (up: PointerEvent) => {
    window.removeEventListener('pointercancel', cancel)
    const target = up.target instanceof Element ? up.target.closest('.s-nav-item') : null
    if (target !== link && pendingName.value === link.dataset.navName) pendingName.value = null
  }
  window.addEventListener('pointerup', release, { once: true })
  window.addEventListener('pointercancel', cancel, { once: true })
}

watch([targetName, () => props.collapsed, () => props.sections, () => props.footerItems], () => {
  void nextTick(updateLens)
})

let resizeObserver: ResizeObserver | null = null
const removeAfterEach = router.afterEach(() => {
  pendingName.value = null
})

/*
 * Building the next page can hold the main thread for a few hundred ms. Two frames' wait lets the
 * highlight's glide start first; once started, the browser runs it off the main thread, so the
 * freeze no longer makes it stall and then rush.
 */
const removeBeforeEach = router.beforeEach(async () => {
  if (!pendingName.value || !lensAnimated.value) return
  await new Promise<void>((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
  )
})

onMounted(async () => {
  await nextTick()
  updateLens()
  lensReady.value = true
  /* First placement is instant; only later moves glide */
  window.setTimeout(() => {
    lensAnimated.value = true
  }, 50)
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(updateLens)
    if (rootEl.value) resizeObserver.observe(rootEl.value)
    if (navEl.value) resizeObserver.observe(navEl.value)
    if (footEl.value) resizeObserver.observe(footEl.value)
  }
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  removeAfterEach()
  removeBeforeEach()
})
</script>
