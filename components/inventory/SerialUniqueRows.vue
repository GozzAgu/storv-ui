<template>
  <!-- Serials only: a compact two-column grid, so a long batch stays short -->
  <ol v-if="uniqueFields.length === 0" class="s-serial-grid">
    <li v-for="(serial, index) in serials" :key="index" class="s-serial-grid__cell">
      <span class="s-serial-grid__no" aria-hidden="true">{{ index + 1 }}</span>
      <input
        class="s-serial-grid__input"
        :value="serial"
        :placeholder="`Serial ${index + 1}`"
        :aria-label="`Serial number ${index + 1}`"
        autocomplete="off"
        spellcheck="false"
        @input="setSerial(index, ($event.target as HTMLInputElement).value)"
        @paste="onPaste(index, $event)"
      />
      <button
        type="button"
        class="s-serial-grid__remove"
        :aria-label="`Remove serial number ${index + 1}`"
        @click="emit('remove', index)"
      >
        <X :size="14" :stroke-width="2" aria-hidden="true" />
      </button>
    </li>
  </ol>

  <!-- With unique columns, each serial keeps a full row for its own values -->
  <div v-else class="s-inv-stack">
    <div v-for="(serial, index) in serials" :key="index" class="s-inv-serial-row">
      <div class="s-inv-serial-row__fields">
        <SInput
          :model-value="serial"
          :placeholder="`Serial ${index + 1}`"
          :aria-label="`Serial number ${index + 1}`"
          @update:model-value="(v?: string | number | null) => setSerial(index, String(v ?? ''))"
          @paste="onPaste(index, $event)"
        />
        <SInput
          v-for="field in uniqueFields"
          :key="field.name"
          :model-value="values[index]?.[field.name] ?? ''"
          :type="field.type === 'number' ? 'number' : 'text'"
          :placeholder="field.label || field.name"
          :aria-label="`${field.label || field.name} for serial ${index + 1}`"
          :required="field.required"
          @update:model-value="(v?: string | number | null) => setValue(index, field.name, String(v ?? ''))"
        />
      </div>
      <SIconButton :label="`Remove serial number ${index + 1}`" @click="emit('remove', index)">
        <Trash2 :size="16" :stroke-width="1.75" aria-hidden="true" />
      </SIconButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Trash2, X } from '~/icons'
import { splitPastedSerials } from '~/utils/serial-paste'
import SInput from '~/components/s/SInput.vue'
import SIconButton from '~/components/s/SIconButton.vue'
import type { TemplateField } from '~/stores/inventory'

/** One row per serial; columns marked unique get their own input on every row. */
const props = defineProps<{
  serials: string[]
  values: Record<string, string>[]
  uniqueFields: TemplateField[]
}>()

const emit = defineEmits<{
  'update:serials': [serials: string[]]
  'update:values': [values: Record<string, string>[]]
  remove: [index: number]
}>()

function setSerial(index: number, value: string) {
  const next = [...props.serials]
  next[index] = value
  emit('update:serials', next)
}

/**
 * Pasting a list (one per line, or split by commas or tabs) fills this row and the ones after
 * it, adding rows as needed. A single value pastes as normal.
 */
function onPaste(index: number, event: ClipboardEvent) {
  const pasted = splitPastedSerials(event.clipboardData?.getData('text') ?? '')
  if (pasted.length < 2) return
  event.preventDefault()
  const next = [...props.serials]
  pasted.forEach((serial, i) => (next[index + i] = serial))
  emit('update:serials', next)
  if (next.length > props.serials.length && props.uniqueFields.length > 0) {
    emit(
      'update:values',
      next.map((_, i) => ({ ...(props.values[i] ?? {}) }))
    )
  }
}

function setValue(index: number, fieldName: string, value: string) {
  const next = props.serials.map((_, i) => ({ ...(props.values[i] ?? {}) }))
  next[index] = { ...next[index], [fieldName]: value }
  emit('update:values', next)
}
</script>

<style>
.s-serial-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.s-serial-grid__cell {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  height: 36px;
  padding: 0 4px 0 10px;
  border: 1px solid var(--s-line);
  border-radius: var(--s-radius);
  background: var(--s-surface);
  transition: border-color var(--s-duration-fast) var(--s-ease),
    box-shadow var(--s-duration-fast) var(--s-ease);
}

.s-serial-grid__cell:focus-within {
  border-color: var(--s-accent);
  box-shadow: var(--s-focus-ring);
}

.s-serial-grid__no {
  flex: none;
  min-width: 1.25rem;
  color: var(--s-text-muted);
  font: 500 0.75rem / 1 var(--s-font-sans);
  font-variant-numeric: tabular-nums;
}

.s-serial-grid__input {
  flex: 1;
  min-width: 0;
  height: 100%;
  padding: 0;
  border: 0;
  outline: none;
  background: none;
  color: var(--s-text);
  font: 400 0.875rem / 1 var(--s-font-sans);
}

.s-serial-grid__input::placeholder {
  color: var(--s-text-muted);
  opacity: 0.7;
}

.s-serial-grid__remove {
  display: grid;
  flex: none;
  place-items: center;
  width: 26px;
  height: 26px;
  border: 0;
  border-radius: calc(var(--s-radius) - 2px);
  background: none;
  color: var(--s-text-muted);
  cursor: pointer;
}

.s-serial-grid__remove:hover {
  background: var(--s-error-soft);
  color: var(--s-error);
}

.s-serial-grid__remove:focus-visible {
  outline: 2px solid var(--s-accent);
  outline-offset: 1px;
}

/* Very narrow drawers: one column */
@media (max-width: 380px) {
  .s-serial-grid {
    grid-template-columns: 1fr;
  }
}
</style>
