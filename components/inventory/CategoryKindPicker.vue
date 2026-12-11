<template>
  <div ref="rootEl" class="s-c s-kind-picker">
    <div class="s-kind-picker__current" aria-live="polite">
      <span class="s-kind-picker__current-icon" aria-hidden="true">
        <component :is="categoryKindIcon(selected?.id)" :size="20" :stroke-width="1.75" />
      </span>
      <span class="s-kind-picker__current-text">
        <span class="s-kind-picker__current-label">{{ selected?.label || 'Choose a type' }}</span>
        <span class="s-kind-picker__current-meta">
          {{
            selected
              ? suggested
                ? 'Suggested from the name. Change it if it is wrong.'
                : selected.group
              : 'The icon shows on this category and on your storefront.'
          }}
        </span>
      </span>
      <SButton
        v-if="selected && !choosing"
        ref="changeBtn"
        size="sm"
        class="s-kind-picker__change"
        @click="openChooser"
      >
        Change
      </SButton>
      <SButton
        v-else-if="selected && choosing"
        size="sm"
        variant="ghost"
        class="s-kind-picker__change"
        @click="closeChooser"
      >
        Done
      </SButton>
    </div>

    <SSearch
      v-if="choosing"
      v-model="query"
      placeholder="Search, e.g. perfumes, cement, phones"
      label="Search category types"
    />

    <!-- The usual picks first; the full grid is one tap away -->
    <div
      v-if="quickMode"
      class="s-kind-picker__quick"
      role="radiogroup"
      :aria-label="`${ariaLabel}: common types`"
    >
      <button
        v-for="kind in quickKinds"
        :key="kind.id"
        type="button"
        role="radio"
        class="s-kind s-kind--chip"
        :data-kind="kind.id"
        :aria-checked="kind.id === modelValue"
        @click="choose(kind.id)"
      >
        <span class="s-kind__icon" aria-hidden="true">
          <component :is="categoryKindIcon(kind.id)" :size="18" :stroke-width="1.75" />
        </span>
        <span class="s-kind__label">{{ kind.short }}</span>
      </button>
      <button type="button" class="s-kind s-kind--chip s-kind--more" @click="showAllTypes">
        <span class="s-kind__label">More types</span>
        <ChevronDown :size="16" :stroke-width="2" aria-hidden="true" />
      </button>
    </div>

    <button
      v-if="choosing && showAll && !query.trim()"
      type="button"
      class="s-kind-picker__less"
      @click="showFewerTypes"
    >
      Fewer types
      <ChevronUp :size="16" :stroke-width="2" aria-hidden="true" />
    </button>

    <div
      v-if="choosing && !quickMode"
      ref="listEl"
      class="s-kind-picker__list"
      role="radiogroup"
      :aria-label="ariaLabel"
      @keydown="onKeydown"
    >
      <section v-for="group in groups" :key="group.name" class="s-kind-picker__group">
        <h4 class="s-kind-picker__group-title">{{ group.name }}</h4>
        <div class="s-kind-picker__grid">
          <button
            v-for="kind in group.kinds"
            :key="kind.id"
            type="button"
            role="radio"
            class="s-kind"
            :data-kind="kind.id"
            :aria-checked="kind.id === modelValue"
            :tabindex="kind.id === focusId ? 0 : -1"
            @click="choose(kind.id)"
          >
            <span class="s-kind__icon" aria-hidden="true">
              <component :is="categoryKindIcon(kind.id)" :size="18" :stroke-width="1.75" />
            </span>
            <span class="s-kind__label">{{ kind.label }}</span>
            <Check
              v-if="kind.id === modelValue"
              class="s-kind__check"
              :size="14"
              :stroke-width="2.5"
              aria-hidden="true"
            />
          </button>
        </div>
      </section>
      <p v-if="groups.length === 0" class="s-kind-picker__empty">
        No type matches “{{ query.trim() }}”. Try another word, or choose
        <button type="button" class="s-link" @click="clearAndChoose('other')">Other</button>.
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import { Check, ChevronDown, ChevronUp } from '~/icons'
import SSearch from '~/components/s/SSearch.vue'
import SButton from '~/components/s/SButton.vue'
import {
  CATEGORY_KIND_GROUPS,
  getCategoryKind,
  searchCategoryKinds,
  type CategoryKind,
} from '~/utils/category-kinds'
import { categoryKindIcon } from '~/utils/category-kind-icons'

const props = withDefaults(
  defineProps<{
    modelValue: string
    /** The current value was picked automatically from the category name. */
    suggested?: boolean
    ariaLabel?: string
  }>(),
  { suggested: false, ariaLabel: 'Category type' }
)

const emit = defineEmits<{ 'update:modelValue': [string] }>()

const query = ref('')
const listEl = ref<HTMLElement | null>(null)
const changeBtn = ref<{ $el?: HTMLElement } | null>(null)

/**
 * The full grid shows only while choosing. Once a type is set (picked, or suggested from the
 * name) it folds to the chosen type with a Change button, so the long list never needs its
 * own scroll area inside the drawer or page.
 */
const choosing = ref(!props.modelValue)
const rootEl = ref<HTMLElement | null>(null)

/** Common shop types shown as quick picks before the full list. Short labels fit one line. */
const QUICK_KINDS: Array<{ id: string; short: string }> = [
  { id: 'phones', short: 'Phones' },
  { id: 'clothing', short: 'Clothing' },
  { id: 'food', short: 'Groceries' },
  { id: 'beauty', short: 'Beauty' },
  { id: 'electronics', short: 'Electronics' },
  { id: 'building', short: 'Building materials' },
]
const quickKinds = QUICK_KINDS.filter((k) => getCategoryKind(k.id))
const showAll = ref(false)
/** Quick picks while choosing with an empty search; typing searches the full list. */
const quickMode = computed(() => choosing.value && !showAll.value && !query.value.trim())

/** Back to the quick picks from the full list, keeping focus on the More types chip. */
async function showFewerTypes() {
  showAll.value = false
  await nextTick()
  rootEl.value?.querySelector<HTMLElement>('.s-kind--more')?.focus()
}

async function showAllTypes() {
  showAll.value = true
  await nextTick()
  focusKind(focusId.value)
}

async function openChooser() {
  // Changing away from a less common type starts on the full list, where it is
  showAll.value = !!props.modelValue && !QUICK_KINDS.some((k) => k.id === props.modelValue)
  choosing.value = true
  await nextTick()
  focusKind(focusId.value)
}

async function closeChooser() {
  query.value = ''
  showAll.value = false
  choosing.value = false
  await nextTick()
  changeBtn.value?.$el?.focus()
}

const selected = computed(() => getCategoryKind(props.modelValue))

const groups = computed(() => {
  const matches = searchCategoryKinds(query.value)
  return CATEGORY_KIND_GROUPS.map((name) => ({
    name,
    kinds: matches.filter((k) => k.group === name),
  })).filter((g) => g.kinds.length > 0)
})

const visibleKinds = computed<CategoryKind[]>(() => groups.value.flatMap((g) => g.kinds))

/** One tab stop for the whole grid: the selected type when visible, otherwise the first. */
const focusId = computed(() => {
  const visible = visibleKinds.value
  return visible.some((k) => k.id === props.modelValue) ? props.modelValue : visible[0]?.id
})

function choose(id: string) {
  emit('update:modelValue', id)
  void closeChooser()
}

function clearAndChoose(id: string) {
  query.value = ''
  choose(id)
}

function focusKind(id: string | undefined) {
  if (!id) return
  rootEl.value?.querySelector<HTMLElement>(`[data-kind="${id}"]`)?.focus()
}

function onKeydown(event: KeyboardEvent) {
  const target = event.target as HTMLElement
  const current = target.dataset.kind
  if (!current) return
  const ids = visibleKinds.value.map((k) => k.id)
  const index = ids.indexOf(current)
  const step: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }
  let next: string | undefined
  if (event.key in step) next = ids[(index + step[event.key]! + ids.length) % ids.length]
  else if (event.key === 'Home') next = ids[0]
  else if (event.key === 'End') next = ids[ids.length - 1]
  if (!next) return
  event.preventDefault()
  focusKind(next)
}

// A type suggested from the name folds the list too; clearing the type opens it again
watch(
  () => props.modelValue,
  (value) => {
    if (!value) choosing.value = true
    else if (!query.value && !listEl.value?.contains(document.activeElement)) {
      choosing.value = false
    }
  }
)
</script>
