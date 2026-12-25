<template>
  <div class="s-price-list s-price-list-preview">
    <div class="s-price-list__filters">
      <SField label="Shop name"><SInput v-model="shopName" :maxlength="60" /></SField>
      <SField label="Phone number" hint="Optional">
        <SInput v-model="phone" type="tel" :maxlength="24" placeholder="0800 000 0000" />
      </SField>
    </div>

    <STabs v-model="format" :tabs="FORMAT_TABS" label="Price list format" block />

    <p v-if="empty" class="s-pick__empty">Tick a product to see your price list.</p>
    <template v-else-if="format === 'image'">
      <p v-if="error" class="s-field__error" role="alert">{{ error }}</p>
      <SSkeleton
        v-else-if="images.length === 0"
        width="100%"
        height="420px"
        role="status"
        aria-label="Making your image"
      />
      <a
        v-else
        class="s-price-list__image"
        :href="current!.url"
        target="_blank"
        :aria-busy="drawing"
        title="Open full size"
      >
        <img
          :src="current!.url"
          :alt="`Price list image ${page + 1} of ${images.length}. Open full size.`"
          width="1080"
          height="1920"
        />
      </a>
      <div v-if="images.length > 1" class="s-price-list__pager">
        <SIconButton label="Previous image" size="sm" :disabled="page === 0" @click="page--">
          <ChevronLeft :size="16" :stroke-width="2" aria-hidden="true" />
        </SIconButton>
        <span class="s-form-meta" aria-live="polite"
          >Image {{ page + 1 }} of {{ images.length }}</span
        >
        <SIconButton
          label="Next image"
          size="sm"
          :disabled="page === images.length - 1"
          @click="page++"
        >
          <ChevronRight :size="16" :stroke-width="2" aria-hidden="true" />
        </SIconButton>
      </div>
    </template>
    <pre v-else class="s-price-list__text">{{ text }}</pre>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ChevronLeft, ChevronRight } from '~/icons'
import SIconButton from '~/components/s/SIconButton.vue'
import SField from '~/components/s/SField.vue'
import SInput from '~/components/s/SInput.vue'
import SSkeleton from '~/components/s/SSkeleton.vue'
import STabs from '~/components/s/STabs.vue'

const FORMAT_TABS = [
  { value: 'image', label: 'Image' },
  { value: 'text', label: 'Text' },
]

/** What customers will get: beside the products on a computer, a second step on a phone. */
const props = defineProps<{
  images: { url: string }[]
  text: string
  /** No products ticked. */
  empty: boolean
  /** A newer image is on its way; the last one stays up meanwhile. */
  drawing: boolean
  error: string
}>()

const shopName = defineModel<string>('shopName', { required: true })
const phone = defineModel<string>('phone', { required: true })
const format = defineModel<string>('format', { required: true })

/** One image at a time; the list can shrink to fewer images while a later one is showing. */
const page = ref(0)
const current = computed(() => props.images[page.value] ?? props.images[0])
watch(
  () => props.images.length,
  (count) => {
    if (count > 0) page.value = Math.min(page.value, count - 1)
  },
  { flush: 'sync' }
)
</script>
