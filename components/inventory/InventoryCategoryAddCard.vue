<template>
  <button type="button" class="s-c s-category-add" @click="$emit('click')">
    <span class="s-category-add__icon" aria-hidden="true">
      <Plus :size="18" :stroke-width="2" />
    </span>
    <span class="s-category-add__label">{{ label }}</span>
  </button>
</template>

<script setup lang="ts">
import { Plus } from '~/icons'

defineProps<{ label: string }>()

defineEmits<{
  click: []
}>()
</script>
