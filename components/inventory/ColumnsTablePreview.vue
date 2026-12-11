<template>
  <figure class="s-c s-cols-preview">
    <figcaption class="s-cols-preview__caption">
      <Eye :size="15" :stroke-width="2" aria-hidden="true" />
      Preview: how products will look in {{ categoryName.trim() || 'this category' }}
    </figcaption>
    <div class="s-cols-preview__scroll">
      <table class="s-cols-preview__table">
        <thead>
          <tr>
            <th
              v-for="(field, index) in fields"
              :key="field.id"
              scope="col"
              :class="{
                's-cols-preview__num': isNumeric(field),
                's-cols-preview__th--movable': !isPinned?.(field),
                's-cols-preview__th--drop': dropIndex === index && dragIndex !== index,
              }"
              :draggable="!isPinned?.(field)"
              :title="isPinned?.(field) ? undefined : 'Drag to move this column'"
              @dragstart="onDragStart(index, $event)"
              @dragover="onDragOver(index, $event)"
              @drop.prevent="onDrop(index)"
              @dragend="onDragEnd"
            >
              <span class="s-cols-preview__head">
                {{ field.label.trim() || `Column ${index + 1}` }}
                <span v-if="field.required" class="s-cols-preview__req" title="Required">*</span>
              </span>
              <span v-if="field.unique" class="s-cols-preview__tag">Unique</span>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in 2" :key="row">
            <td
              v-for="field in fields"
              :key="field.id"
              :class="{ 's-cols-preview__num': isNumeric(field) }"
            >
              {{ sampleValue(field, row) }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <p class="s-cols-preview__note">
      Sample values. Drag a column heading here, or a row's handle below, to change the order.
    </p>
  </figure>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { Eye } from '~/icons'
import type { TemplateField } from '~/stores/inventory'
import { usePreferences } from '~/composables/usePreferences'

/**
 * A live sample of the category's product table while its columns are being set up, so
 * people see what each column becomes instead of reading a list of settings.
 */
const props = defineProps<{
  fields: TemplateField[]
  categoryName: string
  /** Columns that can't move (Product and Unit price stay first). */
  isPinned?: (field: TemplateField) => boolean
}>()

const emit = defineEmits<{ move: [from: number, to: number] }>()

const dragIndex = ref<number | null>(null)
const dropIndex = ref<number | null>(null)

function onDragStart(index: number, event: DragEvent) {
  if (props.isPinned?.(props.fields[index]!)) return
  dragIndex.value = index
  event.dataTransfer?.setData('text/plain', String(index))
  if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move'
}

function onDragOver(index: number, event: DragEvent) {
  if (dragIndex.value === null || props.isPinned?.(props.fields[index]!)) return
  event.preventDefault()
  dropIndex.value = index
}

function onDrop(index: number) {
  if (dragIndex.value !== null && dragIndex.value !== index) emit('move', dragIndex.value, index)
  onDragEnd()
}

function onDragEnd() {
  dragIndex.value = null
  dropIndex.value = null
}

const { formatCurrency } = usePreferences()

const isNumeric = (field: TemplateField) => field.type === 'number' || field.type === 'currency'

const SAMPLE_TEXT: Array<[RegExp, [string, string]]> = [
  [/imei|serial/i, ['356789104512238', '356789104598871']],
  [/chassis|vin/i, ['JTDBR32E720045671', 'JTDBR32E720049902']],
  [/engine/i, ['2ZR-4471023', '2ZR-4479861']],
  [/colou?r/i, ['Black', 'Blue']],
  [/size/i, ['42', 'XL']],
  [/storage|capacity|memory/i, ['128GB', '256GB']],
  [/brand|make/i, ['Samsung', 'Apple']],
  [/model/i, ['Galaxy A15', 'iPhone 13']],
  [/sku|code|barcode/i, ['SKU-1001', 'SKU-1002']],
  [/condition|grade/i, ['New', 'UK used']],
  [/supplier|vendor/i, ['Ade Ventures', 'Kemi Stores']],
  [/note|description|remark/i, ['Boxed', 'Small scratch']],
]

function sampleText(field: TemplateField, row: number): string {
  if (field.name === 'name') {
    const base = props.categoryName.trim() || 'Product'
    return `${base} item ${row === 1 ? 'A' : 'B'}`
  }
  const hint = `${field.name} ${field.label}`
  const match = SAMPLE_TEXT.find(([re]) => re.test(hint))
  if (match) return match[1][row - 1]!
  if (field.placeholder?.trim()) return field.placeholder.trim()
  return row === 1 ? 'Sample text' : 'Another value'
}

function sampleValue(field: TemplateField, row: number): string {
  switch (field.type) {
    case 'currency':
      return formatCurrency(row === 1 ? 25000 : 18500)
    case 'number':
      return /qty|quantity|stock/i.test(`${field.name} ${field.label}`)
        ? String(row === 1 ? 12 : 5)
        : String(row === 1 ? 1 : 2)
    case 'date': {
      const date = new Date()
      date.setDate(date.getDate() - (row === 1 ? 0 : 6))
      return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
    }
    case 'boolean':
      return row === 1 ? 'Yes' : 'No'
    case 'select': {
      const options = (field.options ?? []).filter((o) => o.trim())
      return options[(row - 1) % Math.max(options.length, 1)] ?? 'Option'
    }
    default:
      return sampleText(field, row)
  }
}
</script>
