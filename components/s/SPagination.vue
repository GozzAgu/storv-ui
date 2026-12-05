<template>
  <nav
    v-if="total > 0 && (totalPages > 1 || !hideWhenSinglePage || canResize)"
    class="s-c s-pagination"
    :aria-label="label"
  >
    <div class="s-pagination__info">
      <p class="s-pagination__summary">{{ rangeStart }} to {{ rangeEnd }} of {{ total }}</p>
      <label v-if="canResize" class="s-pagination__size">
        <span>Rows</span>
        <select
          class="s-pagination__select"
          :value="pageSize"
          aria-label="Rows per page"
          @change="onSizeChange(($event.target as HTMLSelectElement).value)"
        >
          <option v-for="size in pageSizeOptions" :key="size" :value="size">{{ size }}</option>
        </select>
      </label>
    </div>
    <div class="s-pagination__controls">
      <SIconButton
        label="Previous page"
        variant="secondary"
        size="sm"
        :disabled="currentPage <= 1"
        @click="go(currentPage - 1)"
      >
        <ChevronLeft :size="16" :stroke-width="2" aria-hidden="true" />
      </SIconButton>
      <span class="s-pagination__page" aria-live="polite">
        Page {{ currentPage }} of {{ totalPages }}
      </span>
      <SIconButton
        label="Next page"
        variant="secondary"
        size="sm"
        :disabled="currentPage >= totalPages"
        @click="go(currentPage + 1)"
      >
        <ChevronRight :size="16" :stroke-width="2" aria-hidden="true" />
      </SIconButton>
    </div>
  </nav>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ChevronLeft, ChevronRight } from '~/icons'
import SIconButton from '~/components/s/SIconButton.vue'

const props = withDefaults(
  defineProps<{
    currentPage: number
    total: number
    pageSize?: number
    hideWhenSinglePage?: boolean
    label?: string
    /** Sizes people can pick from (utils/table-page-size.ts); no picker when left out */
    pageSizeOptions?: readonly number[]
  }>(),
  { pageSize: 25, hideWhenSinglePage: true, label: 'Pagination', pageSizeOptions: () => [] }
)

const emit = defineEmits<{ 'page-change': [page: number]; 'update:pageSize': [size: number] }>()

/* The picker shows once there are more rows than the smallest size, and stays visible on a
   single page so a bigger size can always be switched back */
const canResize = computed(
  () => props.pageSizeOptions.length > 1 && props.total > Math.min(...props.pageSizeOptions)
)

function onSizeChange(value: string) {
  const size = Number(value)
  if (!size || size === props.pageSize) return
  emit('update:pageSize', size)
  if (props.currentPage !== 1) emit('page-change', 1)
}

const totalPages = computed(() => Math.max(1, Math.ceil(props.total / props.pageSize)))
const rangeStart = computed(() =>
  Math.min(props.total, (props.currentPage - 1) * props.pageSize + 1)
)
const rangeEnd = computed(() => Math.min(props.total, props.currentPage * props.pageSize))

function go(page: number) {
  const next = Math.min(totalPages.value, Math.max(1, page))
  if (next !== props.currentPage) emit('page-change', next)
}
</script>
