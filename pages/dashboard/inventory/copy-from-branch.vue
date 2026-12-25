<template>
  <SPageFlow
    open
    class="s-inv-page-flow"
    title="Copy categories from another branch"
    :description="`Bring another branch's category setup into ${
      currentName || 'this branch'
    }. Only the categories are copied, not the products in them.`"
    :back="{ to: inventoryPath, label: 'Inventory' }"
  >
    <div v-if="!ready" class="s-form" role="status" aria-label="Loading branches">
      <SSkeleton v-for="i in 4" :key="i" width="100%" height="48px" />
    </div>
    <div v-else class="s-form s-copy-guide">
      <!-- Step 1: where from -->
      <SStep
        :number="1"
        title="Choose the branch to copy from"
        hint="Its categories will be listed in the next step."
        :done="!!sourceId"
      >
        <SSelect
          v-model="sourceId"
          label="Copy from"
          placeholder="Select a branch…"
          :options="
            otherBranches.map((s) => ({
              value: s.id,
              label: branchDisplayLabel(s),
            }))
          "
        />
      </SStep>

      <!-- Step 2: which categories -->
      <SStep
        v-if="sourceId"
        :number="2"
        title="Tick the categories you want"
        :hint="`Top-level categories from ${sourceName}.`"
        :done="selectedIds.length > 0"
      >
        <template v-if="selectedIds.length > 0" #aside>
          <span class="s-step__count">{{ selectedIds.length }} selected</span>
        </template>
        <div v-if="!loadingCategories && rootCategories.length > 0" class="s-copy-guide__tools">
          <SButton size="sm" variant="ghost" @click="selectAll"> Select all </SButton>
          <SButton
            size="sm"
            variant="ghost"
            :disabled="selectedIds.length === 0"
            @click="clearSelection"
          >
            Clear
          </SButton>
        </div>
        <p v-if="loadingCategories" class="s-pick__empty" role="status">Loading categories…</p>
        <SEmptyState
          v-else-if="loadFailed"
          title="We couldn't load these categories"
          description="Check your connection and try again."
        >
          <template #actions><SButton @click="loadCategories">Try again</SButton></template>
        </SEmptyState>
        <div v-else-if="rootCategories.length === 0" class="s-callout">
          <p>
            <strong>{{ sourceName }}</strong> has no categories yet. Pick another branch in step 1,
            or create categories there first.
          </p>
        </div>
        <div v-else class="s-pick s-inv-pick">
          <ul class="s-pick__scroll">
            <li
              v-for="f in rootCategories"
              :key="f.id"
              class="s-pick__row"
              :class="{ 's-pick__row--selected': selectedIds.includes(f.id) }"
            >
              <SCheckbox
                :model-value="selectedIds.includes(f.id)"
                :label="f.name || 'Untitled'"
                :description="
                  subcategoryCount(f.id) > 0
                    ? `${subcategoryCount(f.id)} subcategor${
                        subcategoryCount(f.id) === 1 ? 'y' : 'ies'
                      }`
                    : undefined
                "
                @update:model-value="(checked) => setSelected(f.id, !!checked)"
              />
            </li>
          </ul>
        </div>
      </SStep>

      <!-- Step 3 (only when it applies): subcategories -->
      <SStep
        v-if="selectedIds.length > 0 && hasSubcategories"
        :number="3"
        title="Bring their subcategories too?"
        hint="Leave it off to copy only the top level."
        optional
      >
        <SCheckbox
          v-model="includeSubcategories"
          label="Also copy subcategories"
          :description="
            includeSubcategories && subcategoryPreview
              ? `Includes: ${subcategoryPreview}`
              : undefined
          "
        />
      </SStep>

      <!-- Last step: name clashes -->
      <SStep
        v-if="selectedIds.length > 0"
        as="fieldset"
        :number="hasSubcategories ? 4 : 3"
        title="If a name already exists here"
        hint="Skipping is the safe choice; nothing is overwritten."
      >
        <div
          class="s-c s-choice-grid"
          role="radiogroup"
          aria-label="When a category name already exists here"
        >
          <button
            type="button"
            role="radio"
            class="s-choice"
            :aria-checked="onExistingName === 'skip'"
            @click="onExistingName = 'skip'"
          >
            <span class="s-choice__head">
              <span class="s-choice__title">Skip it</span>
              <span class="s-choice__radio" aria-hidden="true" />
            </span>
            <span class="s-choice__description">Leave that category out of the copy.</span>
          </button>
          <button
            type="button"
            role="radio"
            class="s-choice"
            :aria-checked="onExistingName === 'suffix'"
            @click="onExistingName = 'suffix'"
          >
            <span class="s-choice__head">
              <span class="s-choice__title">Add a suffix</span>
              <span class="s-choice__radio" aria-hidden="true" />
            </span>
            <span class="s-choice__description">
              Create it as &ldquo;(copy)&rdquo;, then &ldquo;(copy 2)&rdquo; if needed.
            </span>
          </button>
        </div>
        <p class="s-form-meta">
          Department restrictions aren't copied. Set them again on this branch if you use them.
        </p>
      </SStep>
    </div>

    <template v-if="ready" #aside>
      <div class="s-copy-summary">
        <h2 class="s-flow-cart__title">Copying into {{ currentName || 'this branch' }}</h2>
        <ul v-if="selectedCategories.length > 0" class="s-copy-summary__list">
          <li v-for="f in selectedCategories" :key="f.id">
            <span>{{ f.name || 'Untitled' }}</span>
            <span v-if="includeSubcategories && subcategoryCount(f.id) > 0" class="s-form-meta">
              + {{ subcategoryCount(f.id) }}
              {{ subcategoryCount(f.id) === 1 ? 'subcategory' : 'subcategories' }}
            </span>
          </li>
        </ul>
        <p v-else class="s-form-meta">The categories you tick will show here.</p>
      </div>
    </template>

    <template v-if="ready" #footer>
      <SStepSummary>
        <template v-if="!sourceId">Start by choosing a branch.</template>
        <template v-else-if="selectedIds.length === 0"> Now tick the categories to copy. </template>
        <template v-else>
          <strong>{{ copyCount }}</strong>
          {{ copyCount === 1 ? 'category' : 'categories' }}
          from {{ sourceName }}
          <ArrowRight :size="12" :stroke-width="2" aria-hidden="true" />
          {{ currentName || 'this branch' }}
        </template>
      </SStepSummary>
      <SDialogActions
        :primary-label="
          copying
            ? 'Copying…'
            : selectedIds.length === 0
            ? 'Copy categories'
            : `Copy ${copyCount || 0} ${copyCount === 1 ? 'category' : 'categories'}`
        "
        :primary-loading="copying"
        :primary-disabled="
          copying ||
          !sourceId ||
          !storesStore.currentStoreId ||
          selectedIds.length === 0 ||
          loadingCategories
        "
        @cancel="navigateTo(inventoryPath)"
        @primary="copyCategories"
      />
    </template>
  </SPageFlow>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import SButton from '~/components/s/SButton.vue'
import SCheckbox from '~/components/s/SCheckbox.vue'
import SDialogActions from '~/components/s/SDialogActions.vue'
import SEmptyState from '~/components/s/SEmptyState.vue'
import SPageFlow from '~/components/s/SPageFlow.vue'
import SSelect from '~/components/s/SSelect.vue'
import SSkeleton from '~/components/s/SSkeleton.vue'
import SStep from '~/components/s/SStep.vue'
import SStepSummary from '~/components/s/SStepSummary.vue'
import { ArrowRight } from '~/icons'
import { useAppToast } from '~/composables/useAppToast'
import {
  branchDisplayLabel,
  useCopyCategoriesFromBranch,
} from '~/composables/useCopyCategoriesFromBranch'
import { useDashboardPageRefreshRegister } from '~/composables/useDashboardPageRefresh'
import { useDashboardPaths } from '~/composables/useDashboardPaths'
import { runDashboardShellBootstrap } from '~/composables/useDashboardShellBootstrap'
import { useInventoryStore, type InventoryFolder } from '~/stores/inventory'
import { useStoresStore } from '~/stores/stores'
import {
  expandFolderTemplatesToCopy,
  folderHasChildren,
  getChildFolders,
  getRootFolders,
} from '~/utils/inventory-folder-tree'

definePageMeta({ layout: 'dashboard', ssr: false })
useHead({ title: 'Copy categories from another branch - Storvv' })

const { dashPath } = useDashboardPaths()
const inventoryPath = dashPath('inventory')
const inventoryStore = useInventoryStore()
const storesStore = useStoresStore()
const toast = useAppToast()
const { canCopyFromBranch, otherBranches } = useCopyCategoriesFromBranch()

const ready = ref(false)
const sourceId = ref('')
const onExistingName = ref<'skip' | 'suffix'>('skip')
const includeSubcategories = ref(false)
const copying = ref(false)

const sourceCategories = ref<InventoryFolder[]>([])
const selectedIds = ref<string[]>([])
const loadingCategories = ref(false)
const loadFailed = ref(false)

function branchName(id: string | null | undefined): string {
  const store = id ? storesStore.getStoreById(id) : null
  return store ? branchDisplayLabel(store) : ''
}
const sourceName = computed(() => branchName(sourceId.value) || 'that branch')
const currentName = computed(() => branchName(storesStore.currentStoreId))

const rootCategories = computed(() => getRootFolders(sourceCategories.value))
const selectedCategories = computed(() =>
  rootCategories.value.filter((f) => selectedIds.value.includes(f.id))
)
const hasSubcategories = computed(() =>
  selectedIds.value.some((id) => folderHasChildren(sourceCategories.value, id))
)
const copyCount = computed(
  () =>
    expandFolderTemplatesToCopy(
      sourceCategories.value,
      selectedIds.value,
      includeSubcategories.value
    ).length
)

function subcategoryCount(id: string): number {
  return getChildFolders(sourceCategories.value, id).length
}

const subcategoryPreview = computed(() => {
  const names = selectedIds.value.flatMap((id) =>
    getChildFolders(sourceCategories.value, id).map((child) => child.name || 'Untitled')
  )
  if (names.length <= 6) return names.join(', ')
  return `${names.slice(0, 6).join(', ')} +${names.length - 6} more`
})

function setSelected(id: string, checked: boolean) {
  const others = selectedIds.value.filter((selectedId) => selectedId !== id)
  selectedIds.value = checked ? [...others, id] : others
}

function selectAll() {
  selectedIds.value = rootCategories.value.map((f) => f.id)
}

function clearSelection() {
  selectedIds.value = []
}

let loadId = 0
async function loadCategories() {
  const id = ++loadId
  sourceCategories.value = []
  selectedIds.value = []
  loadFailed.value = false
  loadingCategories.value = !!sourceId.value
  if (!sourceId.value) return
  try {
    const list = await inventoryStore.fetchFolderTemplatesForStore(sourceId.value)
    if (id !== loadId) return
    sourceCategories.value = list
    selectAll()
  } catch (error) {
    if (id !== loadId) return
    console.error('[copy from branch] Could not load categories:', error)
    loadFailed.value = true
  } finally {
    if (id === loadId) loadingCategories.value = false
  }
}
watch(sourceId, loadCategories)

// Switching branch can make the one being copied from the current one, which can't be its own source.
watch(
  () => [ready.value, otherBranches.value.map((store) => store.id).join()] as const,
  ([isReady]) => {
    if (!isReady || otherBranches.value.some((store) => store.id === sourceId.value)) return
    sourceId.value = otherBranches.value[0]?.id ?? ''
  }
)

onMounted(async () => {
  try {
    await runDashboardShellBootstrap()
    await storesStore.fetchStores()
  } catch (error) {
    // The branches already loaded are still usable.
    console.warn('[copy from branch] Could not refresh branches:', error)
  }
  if (!canCopyFromBranch.value) {
    void navigateTo(inventoryPath, { replace: true })
    return
  }
  ready.value = true
})
useDashboardPageRefreshRegister(loadCategories)

async function copyCategories() {
  const targetId = storesStore.currentStoreId
  if (copying.value || !targetId || !sourceId.value || selectedIds.value.length === 0) return
  copying.value = true
  try {
    const { createdCount, skippedCount } =
      await inventoryStore.duplicateFolderTemplatesBetweenStores(sourceId.value, targetId, {
        onExistingName: onExistingName.value,
        folderIds: [...selectedIds.value],
        includeSubfolders: includeSubcategories.value,
      })
    const skipped = `${skippedCount} already ${skippedCount === 1 ? 'exists' : 'exist'} here`
    if (createdCount === 0) {
      toast.warning(skippedCount > 0 ? `Nothing copied: ${skipped}.` : 'There was nothing to copy.')
      return
    }
    toast.success(
      `${createdCount} ${createdCount === 1 ? 'category' : 'categories'} copied${
        skippedCount > 0 ? `. ${skipped}, so skipped.` : ''
      }`
    )
  } catch (error) {
    toast.error(
      error instanceof Error && error.message ? error.message : 'The categories could not be copied'
    )
    return
  } finally {
    copying.value = false
  }
  // Already copied, so a failed refresh isn't a failed copy.
  await Promise.allSettled([
    inventoryStore.fetchFolders({ force: true }),
    inventoryStore.fetchFolderAvailabilityStats({ force: true }),
  ])
  await navigateTo(inventoryPath)
}
</script>
