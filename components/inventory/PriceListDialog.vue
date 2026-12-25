<template>
  <SDialog
    v-model:open="open"
    placement="right"
    title="Create price list"
    :description="
      step === 'choose'
        ? 'Pick what customers should see. Only products in stock are listed.'
        : 'This is what customers will see.'
    "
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

    <div v-else-if="step === 'choose'" class="s-price-list">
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

    <div v-else class="s-price-list">
      <div class="s-price-list__filters">
        <SField label="Shop name"><SInput v-model="shopName" :maxlength="60" /></SField>
        <SField label="Phone number" hint="Optional">
          <SInput v-model="phone" type="tel" :maxlength="24" placeholder="0800 000 0000" />
        </SField>
      </div>

      <STabs v-model="format" :tabs="FORMAT_TABS" label="Price list format" block />

      <template v-if="format === 'image'">
        <p v-if="imageError" class="s-field__error" role="alert">{{ imageError }}</p>
        <SSkeleton
          v-else-if="images.length === 0"
          width="100%"
          height="420px"
          role="status"
          aria-label="Making your image"
        />
        <div
          v-else
          class="s-price-list__images"
          :class="{ 's-price-list__images--many': images.length > 1 }"
        >
          <img
            v-for="(image, index) in images"
            :key="image.url"
            :src="image.url"
            :alt="`Price list image ${index + 1} of ${images.length}`"
            width="1080"
            height="1920"
          />
        </div>
        <p v-if="images.length > 1" class="s-form-meta">
          Your list needs {{ images.length }} images. They're shared together.
        </p>
      </template>
      <pre v-else class="s-price-list__text">{{ text }}</pre>
    </div>

    <template v-if="!loading && entries.length > 0" #footer>
      <template v-if="step === 'choose'">
        <SButton @click="open = false">Cancel</SButton>
        <SButton variant="primary" :disabled="chosen.length === 0" @click="step = 'preview'">
          {{
            chosen.length === 0
              ? 'Preview'
              : `Preview ${chosen.length} ${chosen.length === 1 ? 'product' : 'products'}`
          }}
        </SButton>
      </template>
      <template v-else>
        <div class="s-dialog__foot-start">
          <SButton variant="ghost" @click="step = 'choose'">Back</SButton>
        </div>
        <template v-if="format === 'image'">
          <SButton
            :variant="canShareImages ? 'secondary' : 'primary'"
            :disabled="images.length === 0"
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
            :disabled="images.length === 0"
            @click="shareImages"
          >
            <template #leading
              ><Share2 :size="16" :stroke-width="1.75" aria-hidden="true"
            /></template>
            Share
          </SButton>
        </template>
        <template v-else>
          <SButton @click="copyToClipboard(text, 'Price list')">
            <template #leading
              ><Copy :size="16" :stroke-width="1.75" aria-hidden="true"
            /></template>
            Copy
          </SButton>
          <SButton variant="primary" @click="sendOnWhatsApp">
            <template #leading
              ><Send :size="16" :stroke-width="1.75" aria-hidden="true"
            /></template>
            WhatsApp
          </SButton>
        </template>
      </template>
    </template>
  </SDialog>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import SButton from '~/components/s/SButton.vue'
import SCheckbox from '~/components/s/SCheckbox.vue'
import SDialog from '~/components/s/SDialog.vue'
import SEmptyState from '~/components/s/SEmptyState.vue'
import SField from '~/components/s/SField.vue'
import SInput from '~/components/s/SInput.vue'
import SSearch from '~/components/s/SSearch.vue'
import SSelect from '~/components/s/SSelect.vue'
import SSkeleton from '~/components/s/SSkeleton.vue'
import STabs from '~/components/s/STabs.vue'
import { Copy, Download, Send, Share2 } from '~/icons'
import { useAppToast } from '~/composables/useAppToast'
import { useCopy } from '~/composables/useCopy'
import { usePreferences } from '~/composables/usePreferences'
import { useReceiptPaperHeader } from '~/composables/useReceiptPaperHeader'
import { useInventoryStore } from '~/stores/inventory'
import { useStoresStore } from '~/stores/stores'
import { blobToFile, canShareFiles, downloadBlob, shareFilesNative } from '~/utils/file-share'
import {
  ASK_FOR_PRICE,
  buildPriceListEntries,
  buildPriceListText,
  filterPriceListEntries,
  untouchedPriceCount,
  type PriceListEntry,
} from '~/utils/price-list'
import { generatePriceListImages } from '~/utils/price-list-image'

const FORMAT_TABS = [
  { value: 'image', label: 'Image' },
  { value: 'text', label: 'Text' },
]

const open = defineModel<boolean>('open', { default: false })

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
const format = ref('image')
const loading = ref(false)
const loadFailed = ref(false)
const entries = shallowRef<PriceListEntry[]>([])
const selected = ref(new Set<string>())
const listDate = ref(new Date())

const search = ref('')
const categoryId = ref('')
const maxPrice = ref<number | string | null>(null)
const shopName = ref('')
const phone = ref('')

const categoryOptions = computed(() => {
  const names = new Map(entries.value.map((entry) => [entry.categoryId, entry.categoryName]))
  return [
    { value: '', label: 'All categories' },
    ...[...names].map(([value, label]) => ({ value, label })),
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

let loadId = 0
async function load() {
  const id = ++loadId
  loading.value = true
  loadFailed.value = false
  try {
    const items = await inventoryStore.fetchAllItemsByFolderForExport()
    if (id !== loadId) return
    listDate.value = new Date()
    entries.value = buildPriceListEntries(inventoryStore.folders, items, listDate.value)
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

watch(open, (isOpen) => {
  if (!isOpen) {
    clearImages()
    return
  }
  step.value = 'choose'
  format.value = 'image'
  search.value = ''
  categoryId.value = ''
  maxPrice.value = null
  shopName.value = businessName.value
  phone.value = storesStore.currentStore?.phone?.trim() || storePhone.value
  void load()
})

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
const sharing = ref(false)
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
    const blobs = await generatePriceListImages(listInput.value)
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
}

watch(step, (next) => {
  clearImages()
  if (next === 'preview') void makeImages()
})

// Redraw shortly after typing stops, keeping the last image on screen meanwhile.
watch([shopName, phone], () => {
  if (!open.value || step.value !== 'preview') return
  clearTimeout(imageTimer)
  imageTimer = setTimeout(() => void makeImages(), 350)
})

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
