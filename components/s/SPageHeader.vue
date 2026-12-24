<template>
  <div
    class="s-c s-page-header"
    :class="{
      's-page-header--title-in-shell': titleInShell,
      's-page-header--eyebrow-in-shell': eyebrowInShell,
      's-page-header--bare': bare,
    }"
  >
    <div class="s-page-header__text">
      <div v-if="$slots.eyebrow" ref="eyebrowEl" class="s-page-header__eyebrow-slot">
        <slot name="eyebrow" />
      </div>
      <div class="s-page-header__title-row" :class="{ 's-page-header__title-row--solo': !back }">
        <NuxtLink
          v-if="back"
          :to="back.to"
          class="s-page-header__back"
          :aria-label="`Back to ${back.label}`"
          :title="`Back to ${back.label}`"
        >
          <ChevronLeft :size="20" :stroke-width="2" aria-hidden="true" />
        </NuxtLink>
        <h2 class="s-page-header__title">
          <slot name="title">{{ title }}</slot>
        </h2>
      </div>
      <p v-if="description || $slots.description" class="s-page-header__description">
        <slot name="description">{{ description }}</slot>
      </p>
    </div>
    <div v-if="$slots.middle" class="s-page-header__middle"><slot name="middle" /></div>
    <div v-if="$slots.actions" class="s-page-header__actions"><slot name="actions" /></div>
  </div>
</template>

<script setup lang="ts">
import { computed, inject, onMounted, onUpdated, ref, useSlots, watch } from 'vue'
import { ChevronLeft } from '~/icons'
import { SHELL_PAGE_TITLE_KEY, sameShellLabel } from '~/utils/shell-nav'

const props = defineProps<{
  title: string
  description?: string
  /** Parent page for nested routes; renders a back link beside the title. */
  back?: { to: string; label: string }
}>()

const slots = useSlots()
const shellTitle = inject(SHELL_PAGE_TITLE_KEY, null)

const eyebrowEl = ref<HTMLElement | null>(null)
const eyebrowText = ref('')

function readEyebrow() {
  eyebrowText.value = eyebrowEl.value?.textContent ?? ''
}

onMounted(readEyebrow)
onUpdated(readEyebrow)

const titleInShell = computed(() => sameShellLabel(props.title, shellTitle?.value))
const eyebrowInShell = computed(() => sameShellLabel(eyebrowText.value, shellTitle?.value))

/** Nothing left to show once the repeated name is gone: drop the header and its spacing. */
const bare = computed(
  () =>
    titleInShell.value &&
    !props.back &&
    (!slots.eyebrow || eyebrowInShell.value) &&
    !props.description &&
    !slots.description &&
    !slots.actions
)

watch(() => shellTitle?.value, readEyebrow)
</script>
