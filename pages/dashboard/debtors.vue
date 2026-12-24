<template>
  <div class="ds-root s-c s-page s-debtors-page">
    <SPageHeader title="Debtors">
      <template #eyebrow>
        <p class="s-page-header__eyebrow">Credit book</p>
      </template>
      <template #description>
        Everyone who still owes you, biggest balance first. Send a friendly WhatsApp nudge in one
        tap — no more scrolling the sales list hunting for part-paid receipts.
      </template>
    </SPageHeader>

    <div v-if="loading" class="s-debtors__list" aria-hidden="true">
      <SCard><SSkeleton width="50%" height="18px" /></SCard>
      <SCard><SSkeleton width="40%" height="18px" /></SCard>
    </div>

    <SEmptyState
      v-else-if="debtors.length === 0"
      title="Nobody owes you — nice"
      description="Part-paid and unpaid sales show up here, grouped by customer, so you can chase what's outstanding."
    />

    <div v-else class="s-debtors">
      <!-- Total owed -->
      <SCard class="s-debtors__summary">
        <div>
          <p class="s-debtors__summary-label">Total outstanding</p>
          <p class="s-debtors__summary-value">{{ formatCurrency(totalOwed) }}</p>
        </div>
        <p class="s-debtors__summary-hint">
          {{ debtors.length }} {{ debtors.length === 1 ? 'customer owes' : 'customers owe' }} you
        </p>
      </SCard>

      <!-- One card per debtor -->
      <div class="s-debtors__list">
        <SCard v-for="debtor in debtors" :key="debtor.key" class="s-debtors__card">
          <div class="s-debtors__head">
            <div class="s-debtors__who">
              <span class="s-debtors__avatar" aria-hidden="true">{{ initials(debtor.customerName) }}</span>
              <div class="s-debtors__who-text">
                <span class="s-debtors__name">{{ debtor.customerName }}</span>
                <span class="s-debtors__meta">
                  <template v-if="debtor.hasPhone">{{ debtor.phone }}</template>
                  <template v-else>No phone on file</template>
                  · {{ debtor.receipts.length }}
                  {{ debtor.receipts.length === 1 ? 'receipt' : 'receipts' }}
                  <template v-if="debtor.oldestDate"> · since {{ shortDate(debtor.oldestDate) }}</template>
                </span>
              </div>
            </div>
            <div class="s-debtors__owed">
              <span class="s-debtors__owed-value">{{ formatCurrency(debtor.totalOwed) }}</span>
              <span class="s-debtors__owed-label">owing</span>
            </div>
          </div>

          <ul class="s-debtors__receipts">
            <li v-for="r in debtor.receipts" :key="r.id" class="s-debtors__receipt">
              <span class="s-debtors__receipt-id">{{ r.receiptNumber || 'Receipt' }}</span>
              <span class="s-debtors__receipt-date">{{ r.date ? shortDate(r.date) : '' }}</span>
              <span class="s-debtors__receipt-amt">
                {{ formatCurrency(r.outstanding) }}
                <span class="s-debtors__receipt-of">of {{ formatCurrency(r.total) }}</span>
              </span>
            </li>
          </ul>

          <div class="s-debtors__actions">
            <a
              v-if="debtor.hasPhone"
              class="s-c s-btn s-btn--primary s-btn--sm"
              :href="waUrl(debtor)"
              target="_blank"
              rel="noopener noreferrer"
            >
              <MessageCircle :size="16" :stroke-width="2" aria-hidden="true" />
              WhatsApp reminder
            </a>
            <SButton
              size="sm"
              :variant="debtor.hasPhone ? 'ghost' : 'secondary'"
              @click="copyReminder(debtor)"
            >
              <template #leading>
                <component
                  :is="copiedKey === debtor.key ? Check : Copy"
                  :size="16"
                  :stroke-width="2"
                  aria-hidden="true"
                />
              </template>
              {{ copiedKey === debtor.key ? 'Copied' : 'Copy reminder' }}
            </SButton>
          </div>
        </SCard>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { Check, Copy, MessageCircle } from '~/icons'
import { useReceiptsStore } from '~/stores/receipts'
import { useStoresStore } from '~/stores/stores'
import { usePreferences } from '~/composables/usePreferences'
import { buildDebtorLedger, debtorReminderText, totalOutstanding, type DebtorRow } from '~/utils/debtors'
import { buildWhatsAppUrl } from '~/utils/whatsapp'

definePageMeta({ layout: 'dashboard' })

const receiptsStore = useReceiptsStore()
const storesStore = useStoresStore()
const { formatCurrency } = usePreferences()

const loading = ref(true)
const copiedKey = ref<string | null>(null)

onMounted(async () => {
  try {
    if (receiptsStore.receipts.length === 0) await receiptsStore.fetchReceipts()
  } finally {
    loading.value = false
  }
})

const debtors = computed(() => buildDebtorLedger(receiptsStore.receipts))
const totalOwed = computed(() => totalOutstanding(debtors.value))

const storeName = computed(
  () => storesStore.currentStore?.name || storesStore.currentStore?.storeName || ''
)

function reminderText(debtor: DebtorRow): string {
  return debtorReminderText(debtor, { storeName: storeName.value, fmt: formatCurrency })
}

function waUrl(debtor: DebtorRow): string {
  return buildWhatsAppUrl(debtor.phone, reminderText(debtor))
}

async function copyReminder(debtor: DebtorRow) {
  try {
    await navigator.clipboard.writeText(reminderText(debtor))
    copiedKey.value = debtor.key
    setTimeout(() => (copiedKey.value = null), 1800)
  } catch {
    /* clipboard unavailable — no-op */
  }
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase()
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase()
}

function shortDate(date: Date): string {
  return date.toLocaleDateString(undefined, { day: 'numeric', month: 'short' })
}
</script>
