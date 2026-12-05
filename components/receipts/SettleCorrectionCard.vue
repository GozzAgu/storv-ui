<template>
  <div
    v-if="due"
    class="s-record-summary s-record-summary--warning s-settle"
    role="group"
    :aria-label="title"
  >
    <div class="s-settle__head">
      <p class="s-settle__title">{{ title }}</p>
      <p class="s-settle__amount">{{ formatCurrency(Math.abs(due)) }}</p>
    </div>
    <p class="s-field__hint s-settle__hint">
      {{
        due > 0
          ? 'Left after a price correction. Mark it once the customer pays the difference.'
          : 'Left after a correction or a withdrawal. Mark it once you give the money back.'
      }}
    </p>
    <div v-if="canSettle" class="s-settle__row">
      <SSelect
        v-model="method"
        :label="due > 0 ? 'How they paid' : 'How you gave it back'"
        :options="methodOptions"
        :disabled="busy"
      />
      <SButton variant="primary" :loading="busy" :disabled="!method" @click="settle">
        {{ due > 0 ? 'Mark collected' : 'Mark given back' }}
      </SButton>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import SButton from '~/components/s/SButton.vue'
import SSelect from '~/components/s/SSelect.vue'
import type { Receipt } from '~/stores/receipts'
import { useSalesApi, toSaleApiError } from '~/composables/useSalesApi'
import { useAppToast } from '~/composables/useAppToast'
import { usePreferences } from '~/composables/usePreferences'
import { usePaymentTenders } from '~/composables/usePaymentTenders'
import { usePermissions } from '~/composables/usePermissions'
import { isDemoModeActive } from '~/utils/demo-mode'

/**
 * The difference a price correction or a withdrawal left on a paid sale (`correctionDue`):
 * positive is still to collect, negative is to give back. Settling records it as a payment.
 */
const props = defineProps<{ receipt: Receipt }>()

const salesApi = useSalesApi()
const toast = useAppToast()
const { formatCurrency } = usePreferences()
const { paymentTenderOptions, defaultPaymentMethod } = usePaymentTenders()
const { can } = usePermissions()

const due = computed(() => props.receipt.correctionDue ?? 0)
const title = computed(() =>
  due.value > 0 ? 'To collect from the customer' : 'To give back to the customer'
)
/** Same rule as the server: the owner, or staff who can correct prices or refund. */
const canSettle = computed(
  () => !isDemoModeActive() && (can('receipts', 'correctPrice') || can('receipts', 'refund'))
)

const method = ref('')
const busy = ref(false)
const methodOptions = computed(() =>
  paymentTenderOptions.value.map((tender) => ({ value: tender, label: tender }))
)

watch(
  () => props.receipt.id,
  () => (method.value = defaultPaymentMethod.value),
  { immediate: true }
)

async function settle() {
  if (!method.value || busy.value) return
  busy.value = true
  try {
    const result = await salesApi.settleCorrection(props.receipt.id, method.value)
    toast.success(
      result.settled > 0
        ? `Recorded ${formatCurrency(result.settled)} collected.`
        : `Recorded ${formatCurrency(-result.settled)} given back.`
    )
  } catch (err) {
    toast.error(toSaleApiError(err, 'Could not record it').message)
  } finally {
    busy.value = false
  }
}
</script>

<style scoped>
.s-settle {
  display: flex;
  flex-direction: column;
  gap: var(--s-space-1);
}

.s-settle__head {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: var(--s-space-1-5);
}

.s-settle__title,
.s-settle__amount,
.s-settle__hint {
  margin: 0;
}

.s-settle__title {
  font: var(--s-text-small);
  font-weight: 500;
  color: var(--s-text);
}

.s-settle__amount {
  font-weight: 600;
  color: var(--s-text);
  font-variant-numeric: tabular-nums;
}

.s-settle__row {
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  gap: var(--s-space-1-5);
}

.s-settle__row > :first-child {
  flex: 1 1 12rem;
}
</style>
