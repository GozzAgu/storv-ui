<template>
  <div class="s-c s-banner s-banner--neutral s-demo-banner" role="region" aria-label="Demo">
    <div class="s-banner__lead">
      <FlaskConical class="s-banner__icon" :size="15" :stroke-width="2" aria-hidden="true" />
      <p class="s-banner__text">
        <strong>{{ variantLabel }}</strong
        >{{ ' ' }}
        <span class="s-demo-banner__more">Sample data, saved only in this browser.</span>
      </p>
    </div>
    <div class="s-banner__actions">
      <!-- Everything but sign-up folds into one menu, so the strip stays one slim line -->
      <details ref="optionsEl" class="s-demo-banner__options" @toggle="onOptionsToggle">
        <summary class="s-demo-banner__toggle">
          Demo options
          <ChevronDown :size="14" :stroke-width="2" aria-hidden="true" />
        </summary>
        <div class="s-demo-banner__menu" role="menu">
          <button type="button" role="menuitem" @click="pick(() => open('demo_banner'))">
            <CalendarDays :size="15" aria-hidden="true" /> Book a walkthrough
          </button>
          <NuxtLink to="/demo" role="menuitem" @click="closeOptions">Switch demo</NuxtLink>
          <button type="button" role="menuitem" @click="pick(onReset)">Reset sample data</button>
          <button type="button" role="menuitem" @click="pick(requestExit)">Exit demo</button>
        </div>
      </details>
      <SButton size="sm" variant="primary" to="/signup" @click="trackDemoAction('signup_click')">
        <span class="s-demo-banner__long">Create free account</span>
        <span class="s-demo-banner__short">Sign up free</span>
      </SButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { CalendarDays, ChevronDown, FlaskConical } from '~/icons'
import SButton from '~/components/s/SButton.vue'
import { useDemoAppStore } from '~/stores/demoApp'
import { growIn } from '~/utils/origin-grow'

/** Which demo this is: the one-shop quick look or the full tour. */
const variantLabel = computed(() =>
  useDemoAppStore().state.variant === 'quick'
    ? "You're in the quick look."
    : "You're exploring the full demo."
)
import { useWalkthrough } from '~/composables/useWalkthrough'
import { useDemoConversionNudge } from '~/composables/useDemoConversionNudge'
import { resetDemoExtrasData, syncDemoToPinia } from '~/utils/demo-bridge'
import { trackDemoAction } from '~/utils/demo-tracker'

const { open } = useWalkthrough()
const { requestExit } = useDemoConversionNudge({ watchRoute: false })

const optionsEl = ref<HTMLDetailsElement | null>(null)

/** The options menu grows out of the spot that opened it */
function onOptionsToggle() {
  const details = optionsEl.value
  const menu = details?.querySelector('.s-demo-banner__menu')
  if (details?.open && menu) growIn(menu, details.querySelector('summary'))
}

function closeOptions() {
  if (optionsEl.value) optionsEl.value.open = false
}

function pick(action: () => unknown) {
  closeOptions()
  void action()
}

// Close the menu on an outside click or Escape
function onDocPointer(event: PointerEvent) {
  if (optionsEl.value?.open && !optionsEl.value.contains(event.target as Node)) closeOptions()
}
function onDocKey(event: KeyboardEvent) {
  if (event.key === 'Escape' && optionsEl.value?.open) {
    closeOptions()
    optionsEl.value.querySelector('summary')?.focus()
  }
}
onMounted(() => {
  document.addEventListener('pointerdown', onDocPointer)
  document.addEventListener('keydown', onDocKey)
})
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocPointer)
  document.removeEventListener('keydown', onDocKey)
})

async function onReset() {
  if (!import.meta.client) return
  if (!window.confirm('Reset all demo data to the sample store?')) return
  useDemoAppStore().reset()
  resetDemoExtrasData()
  await syncDemoToPinia()
  trackDemoAction('data_reset')
}
</script>

<style scoped>
.s-demo-banner {
  min-height: 0;
  padding-block: 4px;
}

.s-demo-banner__options {
  position: relative;
}

.s-demo-banner__toggle {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 30px;
  padding: 0 10px;
  border-radius: 999px;
  color: var(--s-text-2);
  font-weight: 500;
  list-style: none;
  cursor: pointer;
}

.s-demo-banner__toggle::-webkit-details-marker {
  display: none;
}

.s-demo-banner__toggle:hover,
.s-demo-banner__options[open] .s-demo-banner__toggle {
  background: var(--s-fill);
  color: var(--s-text);
}

.s-demo-banner__toggle:focus-visible {
  outline: 2px solid var(--s-accent);
  outline-offset: 1px;
}

.s-demo-banner__menu {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 30;
  display: grid;
  min-width: 200px;
  padding: 6px;
  border-radius: 14px;
  background: var(--s-raised);
  box-shadow: var(--s-shadow-lg, 0 12px 32px -12px rgb(11 18 32 / 0.25));
}

.s-demo-banner__menu > :is(button, a) {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border: 0;
  border-radius: 9px;
  background: none;
  color: var(--s-text);
  font: inherit;
  text-align: left;
  text-decoration: none;
  cursor: pointer;
}

.s-demo-banner__menu > :is(button, a):hover,
.s-demo-banner__menu > :is(button, a):focus-visible {
  background: var(--s-fill);
  outline: none;
}
@media (max-width: 720px) {
  .s-demo-banner__more {
    display: none;
  }
}

.s-demo-banner__short {
  display: none;
}

@media (max-width: 480px) {
  .s-demo-banner__long {
    display: none;
  }

  .s-demo-banner__short {
    display: inline;
  }
}
</style>
