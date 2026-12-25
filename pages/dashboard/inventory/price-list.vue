<template>
  <div ref="topEl" class="s-price-list-top">
    <SPageFlow
      open
      class="s-price-list-page s-inv-page-flow"
      title="Create price list"
      :description="
        showPreviewStep
          ? 'This is what customers will see.'
          : 'Pick what customers should see. Only products in stock are listed.'
      "
      :back="{ to: inventoryPath, label: 'Inventory' }"
    >
      <div v-if="loading" class="s-price-list" role="status" aria-label="Loading products">
        <SSkeleton v-for="i in 6" :key="i" width="100%" height="48px" />
      </div>

      <SEmptyState
        v-else-if="loadFailed"
        title="We couldn't load your products"
        description="Check your connection and try again."
      >
        <template #actions><SButton @click="load">Try again</SButton></template>
      </SEmptyState>

      <SEmptyState
        v-else-if="entries.length === 0"
        title="Nothing in stock to list"
        description="Add products to your inventory and they'll show up here."
      />

      <div v-else-if="!showPreviewStep" class="s-price-list">
        <SSearch v-model="search" placeholder="Search, e.g. iPhone" label="Search products" />
        <div class="s-price-list__filters">
          <SSelect
            v-if="categoryOptions.length > 2"
            v-model="categoryId"
            label="Category"
            :options="categoryOptions"
          />
          <SField label="Highest price">
            <SInput
              v-model="maxPrice"
              type="number"
              inputmode="numeric"
              :min="0"
              placeholder="Any price"
            >
              <template #prefix>{{ currencySymbol }}</template>
            </SInput>
          </SField>
        </div>

        <fieldset v-if="extraColumns.length > 0" class="s-price-list__columns">
          <legend class="s-field__label">Also show</legend>
          <SCheckbox
            v-for="column in extraColumns"
            :key="column.key"
            :model-value="shownColumns.has(column.key)"
            :label="column.label"
            @update:model-value="(checked) => toggleColumn(column.key, checked)"
          />
        </fieldset>

        <div v-if="visible.length > 0" class="s-price-list__all">
          <SCheckbox
            :model-value="allVisibleSelected"
            :label="hasFilter ? `Select all ${visible.length} shown` : 'Select all'"
            @update:model-value="toggleAllVisible"
          />
          <SButton v-if="hasFilter && !onlyVisibleSelected" size="sm" @click="keepOnlyVisible">
            Only these
          </SButton>
        </div>

        <div v-if="visible.length > 0" class="s-pick s-inv-pick">
          <ul class="s-pick__scroll s-price-list__scroll">
            <li v-for="entry in visible" :key="entry.key" class="s-pick__row">
              <SCheckbox
                :model-value="selected.has(entry.key)"
                :label="entry.name"
                :description="entry.details || entry.categoryName"
                @update:model-value="(checked) => toggle(entry.key, checked)"
              />
              <span
                class="s-price-list__price"
                :class="{ 's-price-list__price--ask': entry.price === null }"
                >{{ entry.price === null ? ASK_FOR_PRICE : formatPrice(entry.price) }}</span
              >
            </li>
          </ul>
        </div>
        <p v-else class="s-pick__empty">No products match. Try a different search or price.</p>

        <p v-if="untouchedCount > 0" class="s-callout">
          {{
            untouchedCount === 1
              ? "1 price hasn't changed in 14 days. Is it still correct?"
              : `${untouchedCount} prices haven't changed in 14 days. Are they still correct?`
          }}
        </p>
      </div>

      <PriceListPreview
        v-else
        v-model:shop-name="shopName"
        v-model:phone="phone"
        v-model:format="format"
        v-bind="previewProps"
      />

      <template v-if="isWide && ready" #aside>
        <PriceListPreview
          v-model:shop-name="shopName"
          v-model:phone="phone"
          v-model:format="format"
          v-bind="previewProps"
        />
      </template>

      <template v-if="ready" #footer>
        <template v-if="!isWide && !showPreviewStep">
          <SButton variant="primary" :disabled="chosen.length === 0" @click="step = 'preview'">
            {{
              chosen.length === 0
                ? 'Preview'
                : `Preview ${chosen.length} ${chosen.length === 1 ? 'product' : 'products'}`
            }}
          </SButton>
        </template>
        <template v-else>
          <div v-if="!isWide" class="s-dialog__foot-start">
            <SButton variant="ghost" @click="step = 'choose'">Back</SButton>
          </div>
          <template v-if="format === 'image'">
            <SButton
              :variant="canShareImages ? 'secondary' : 'primary'"
              :disabled="!imagesReady"
              @click="saveImages"
            >
              <template #leading
                ><Download :size="16" :stroke-width="1.75" aria-hidden="true"
              /></template>
              Save
            </SButton>
            <SButton
              v-if="canShareImages"
              variant="primary"
              :loading="sharing"
              :disabled="!imagesReady"
              @click="shareImages"
            >
              <template #leading
                ><Share2 :size="16" :stroke-width="1.75" aria-hidden="true"
              /></template>
              Share
            </SButton>
          </template>
          <template v-else>
            <SButton :disabled="chosen.length === 0" @click="copyToClipboard(text, 'Price list')">
              <template #leading
                ><Copy :size="16" :stroke-width="1.75" aria-hidden="true"
              /></template>
              Copy
            </SButton>
            <SButton variant="primary" :disabled="chosen.length === 0" @click="sendOnWhatsApp">
              <template #leading
                ><Send :size="16" :stroke-width="1.75" aria-hidden="true"
              /></template>
              WhatsApp
            </SButton>
          </template>
        </template>
      </template>
    </SPageFlow>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import PriceListPreview from '~/components/inventory/PriceListPreview.vue'
import SButton from '~/components/s/SButton.vue'
import SCheckbox from '~/components/s/SCheckbox.vue'
import SEmptyState from '~/components/s/SEmptyState.vue'
import SField from '~/components/s/SField.vue'
import SInput from '~/components/s/SInput.vue'
import SPageFlow from '~/components/s/SPageFlow.vue'
import SSearch from '~/components/s/SSearch.vue'
import SSelect from '~/components/s/SSelect.vue'
import SSkeleton from '~/components/s/SSkeleton.vue'
import { Copy, Download, Send, Share2 } from '~/icons'
import { runDashboardShellBootstrap } from '~/composables/useDashboardShellBootstrap'
import { useDashboardPageRefreshRegister } from '~/composables/useDashboardPageRefresh'
import { useDashboardPaths } from '~/composables/useDashboardPaths'
import { useMinWidthQuery } from '~/composables/useMinWidthQuery'
import { useAppToast } from '~/composables/useAppToast'
import { useCopy } from '~/composables/useCopy'
import { usePreferences } from '~/composables/usePreferences'
import { useReceiptPaperHeader } from '~/composables/useReceiptPaperHeader'
import { useInventoryStore, type InventoryItem } from '~/stores/inventory'
import { useStoresStore } from '~/stores/stores'
import { blobToFile, canShareFiles, downloadBlob, shareFilesNative } from '~/utils/file-share'
import {
  ASK_FOR_PRICE,
  buildPriceListEntries,
  buildPriceListText,
  extraDetailColumns,
  filterPriceListEntries,
  untouchedPriceCount,
  type PriceListColumn,
  type PriceListEntry,
} from '~/utils/price-list'
import { generatePriceListImages } from '~/utils/price-list-image'

definePageMeta({ layout: 'dashboard', ssr: false })
useHead({ title: 'Create price list - Storvv' })

const { dashPath } = useDashboardPaths()
const inventoryPath = dashPath('inventory')
/** Wide screens show the preview beside the products; on phones it's a second step. */
const isWide = useMinWidthQuery(1024, { readNow: true })

const inventoryStore = useInventoryStore()
const storesStore = useStoresStore()
const toast = useAppToast()
const { copyToClipboard } = useCopy()
const { preferences, formatCurrency } = usePreferences()
// Same business name and phone as the shop's receipts, so staff don't see their own name here.
const { businessName, storePhone } = useReceiptPaperHeader(ref(null))

const currencySymbol = computed(() => preferences.value?.currencySymbol ?? '')
const formatPrice = (price: number) => formatCurrency(price, { wholeNoDecimals: true })

const step = ref<'choose' | 'preview'>('choose')
const showPreviewStep = computed(() => !isWide.value && step.value === 'preview')
const format = ref('image')
const loading = ref(true)
const loadFailed = ref(false)
const entries = shallowRef<PriceListEntry[]>([])
const selected = ref(new Set<string>())
const listDate = ref(new Date())

const search = ref('')
const categoryId = ref('')
const maxPrice = ref<number | string | null>(null)
// Filled from the shop's details, which can arrive after the page opens, until someone types.
const typedShopName = ref<string | null>(null)
const typedPhone = ref<string | null>(null)
const shopName = computed({
  get: () => typedShopName.value ?? businessName.value,
  set: (value) => (typedShopName.value = value),
})
const phone = computed({
  get: () => typedPhone.value ?? (storesStore.currentStore?.phone?.trim() || storePhone.value),
  set: (value) => (typedPhone.value = value),
})

const categoryOptions = computed(() => {
  const used = new Set(entries.value.flatMap((entry) => entry.categoryIds))
  return [
    { value: '', label: 'All categories' },
    ...inventoryStore.folders
      .filter((folder) => used.has(folder.id))
      .map((folder) => ({ value: folder.id, label: folder.name })),
  ]
})

const maxPriceNumber = computed(() => Number(maxPrice.value) || null)
const hasFilter = computed(
  () => !!search.value.trim() || !!categoryId.value || !!maxPriceNumber.value
)
const visible = computed(() =>
  filterPriceListEntries(entries.value, {
    search: search.value,
    categoryId: categoryId.value,
    maxPrice: maxPriceNumber.value,
  })
)
const chosen = computed(() => entries.value.filter((entry) => selected.value.has(entry.key)))
const untouchedCount = computed(() => untouchedPriceCount(chosen.value, listDate.value))
const allVisibleSelected = computed(() =>
  visible.value.every((entry) => selected.value.has(entry.key))
)
const onlyVisibleSelected = computed(
  () => allVisibleSelected.value && chosen.value.length === visible.value.length
)

function toggle(key: string, checked: boolean) {
  if (checked) selected.value.add(key)
  else selected.value.delete(key)
}

function toggleAllVisible(checked: boolean) {
  for (const entry of visible.value) toggle(entry.key, checked)
}

function keepOnlyVisible() {
  selected.value = new Set(visible.value.map((entry) => entry.key))
}

// The shop's own columns, off until ticked. Remembered on this device for the next list.
const COLUMNS_KEY = 'price-list-columns'
const extraColumns = shallowRef<PriceListColumn[]>([])
const shownColumns = ref(new Set<string>())
let stock: Record<string, InventoryItem[]> = {}

function rebuildEntries() {
  entries.value = buildPriceListEntries(
    inventoryStore.folders,
    stock,
    listDate.value,
    shownColumns.value
  )
}

function loadShownColumns(): Set<string> {
  try {
    const saved = JSON.parse(localStorage.getItem(COLUMNS_KEY) || '[]')
    return new Set(Array.isArray(saved) ? saved.map(String) : [])
  } catch {
    return new Set()
  }
}

function toggleColumn(key: string, checked: boolean) {
  const chosenItems = new Set(chosen.value.flatMap((entry) => entry.itemIds))
  if (checked) shownColumns.value.add(key)
  else shownColumns.value.delete(key)
  try {
    localStorage.setItem(COLUMNS_KEY, JSON.stringify([...shownColumns.value]))
  } catch {
    // Storage is full or blocked: the choice still applies to this list.
  }
  rebuildEntries()
  selected.value = new Set(
    entries.value
      .filter((entry) => entry.itemIds.some((id) => chosenItems.has(id)))
      .map((entry) => entry.key)
  )
}

const ready = computed(() => !loading.value && !loadFailed.value && entries.value.length > 0)

let loadId = 0
async function load() {
  const id = ++loadId
  loading.value = true
  loadFailed.value = false
  try {
    await runDashboardShellBootstrap()
    await inventoryStore.fetchFolders()
    const items = await inventoryStore.fetchAllItemsByFolderForExport()
    if (id !== loadId) return
    listDate.value = new Date()
    stock = items
    extraColumns.value = extraDetailColumns(inventoryStore.folders, items, listDate.value)
    shownColumns.value = loadShownColumns()
    rebuildEntries()
    // Products without a price start unticked: often a swap-in nobody has priced yet.
    selected.value = new Set(
      entries.value.filter((entry) => entry.price !== null).map((entry) => entry.key)
    )
  } catch (error) {
    if (id !== loadId) return
    console.error('[price list] Could not load products:', error)
    loadFailed.value = true
    entries.value = []
  } finally {
    if (id === loadId) loading.value = false
  }
}

onMounted(load)

// Each step starts at the top, not wherever the last one was scrolled to.
const topEl = ref<HTMLElement | null>(null)
watch(step, () => nextTick(() => topEl.value?.scrollIntoView({ block: 'start' })))

useDashboardPageRefreshRegister(load)

// Another branch has its own stock, name and phone.
watch(
  () => storesStore.currentStoreId,
  (next, previous) => {
    if (!previous || next === previous) return
    step.value = 'choose'
    search.value = ''
    categoryId.value = ''
    maxPrice.value = null
    typedPhone.value = null
    void load()
  }
)

const listInput = computed(() => ({
  shopName: shopName.value.trim() || businessName.value,
  phone: phone.value,
  date: listDate.value,
  entries: chosen.value,
  formatPrice,
}))
const text = computed(() => buildPriceListText(listInput.value))

const images = shallowRef<{ url: string; file: File }[]>([])
const imageError = ref('')
const drawing = ref(false)
const sharing = ref(false)
const imagesReady = computed(() => images.value.length > 0 && !drawing.value)
const previewProps = computed(() => ({
  images: images.value,
  text: text.value,
  empty: chosen.value.length === 0,
  drawing: drawing.value,
  error: imageError.value,
}))
const canShareImages = computed(
  () => images.value.length > 0 && canShareFiles(images.value.map((image) => image.file))
)

let imageRun = 0
let imageTimer: ReturnType<typeof setTimeout> | undefined

function clearImages() {
  imageRun++
  clearTimeout(imageTimer)
  for (const image of images.value) URL.revokeObjectURL(image.url)
  images.value = []
  imageError.value = ''
}

async function makeImages() {
  const run = ++imageRun
  try {
    const blobs = await generatePriceListImages(listInput.value, () => run !== imageRun)
    if (run !== imageRun) return
    clearImages()
    const day = listDate.value.toLocaleDateString('en-CA')
    images.value = blobs.map((blob, index) => ({
      url: URL.createObjectURL(blob),
      file: blobToFile(blob, `price-list-${day}${blobs.length > 1 ? `-${index + 1}` : ''}.png`),
    }))
  } catch (error) {
    if (run !== imageRun) return
    clearImages()
    imageError.value =
      error instanceof Error ? error.message : 'The image could not be made. Try the Text tab.'
  }
  drawing.value = false
}

// Redraw shortly after the last tick or keystroke, keeping the last image up meanwhile. Sharing
// waits for the new one, so an out-of-date list never goes out.
watch(
  [listInput, () => ready.value && (isWide.value || showPreviewStep.value)],
  ([input, showing]) => {
    imageRun++
    clearTimeout(imageTimer)
    if (!showing || input.entries.length === 0) {
      clearImages()
      drawing.value = false
      return
    }
    drawing.value = true
    imageTimer = setTimeout(() => void makeImages(), images.value.length > 0 ? 350 : 0)
  },
  { immediate: true }
)

onBeforeUnmount(clearImages)

async function shareImages() {
  sharing.value = true
  try {
    await shareFilesNative({ files: images.value.map((image) => image.file), title: 'Price list' })
  } catch (error) {
    // Closing the share sheet isn't a failure.
    if ((error as { name?: string })?.name !== 'AbortError') {
      toast.error("Sharing didn't work here. Save the image and post it instead.")
    }
  } finally {
    sharing.value = false
  }
}

async function saveImages() {
  for (const [index, image] of images.value.entries()) {
    // Browsers drop downloads that start at the same moment.
    if (index > 0) await new Promise((resolve) => setTimeout(resolve, 400))
    downloadBlob(image.file, image.file.name)
  }
  toast.success(images.value.length === 1 ? 'Image saved' : `${images.value.length} images saved`)
}

function sendOnWhatsApp() {
  // No number: WhatsApp asks which chat or group to send it to.
  window.open(
    `https://wa.me/?text=${encodeURIComponent(text.value)}`,
    '_blank',
    'noopener,noreferrer'
  )
}
</script>
