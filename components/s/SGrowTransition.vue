<template>
  <Transition :css="false" @enter="onEnter" @leave="onLeave">
    <slot />
  </Transition>
</template>

<script setup lang="ts">
import { growIn, shrinkOut } from '~/utils/origin-grow'

/**
 * Wraps a menu or popover so it grows out of the spot that opened it and shrinks back.
 * `anchor` returns the trigger (used when opened from the keyboard, with no click point).
 */
const props = defineProps<{
  anchor?: () => Element | DOMRect | null | undefined
}>()

function onEnter(el: Element, done: () => void) {
  growIn(el, props.anchor?.(), done)
}

function onLeave(el: Element, done: () => void) {
  shrinkOut(el, done)
}
</script>
