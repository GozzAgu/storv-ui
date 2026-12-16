<template>
  <SDialog
    :open="open"
    size="sm"
    :title="title"
    :description="description"
    :dismissible="!saving"
    @update:open="(value: boolean) => emit('update:open', value)"
  >
    <SForm id="expense-form" @submit="submit">
      <SField label="Category" required>
        <SSelect
          :model-value="category"
          :options="categoryOptions"
          @update:model-value="setCategory"
        />
      </SField>
      <SField label="Amount" required :hint="amountHint">
        <SInput
          v-model="amount"
          type="number"
          inputmode="decimal"
          min="0"
          step="0.01"
          placeholder="0.00"
        />
      </SField>
      <SField v-if="!recurring" :label="repeat ? 'First payment' : 'Date spent'" required>
        <SInput v-model="spentOn" type="date" :max="repeat ? undefined : today" />
      </SField>
      <SCheckbox
        v-if="!expense && !recurring"
        v-model="repeat"
        label="Repeat every month"
        :description="repeatHint"
      />
      <SField label="Note" hint="Optional">
        <STextarea
          v-model="note"
          :rows="2"
          :maxlength="EXPENSE_NOTE_MAX"
          placeholder="e.g. December shop rent, paid to landlord"
        />
      </SField>
      <p v-if="changeNote" class="s-pnl-dialog__note">{{ changeNote }}</p>
      <p v-if="error" class="s-field__error" role="alert">{{ error }}</p>
    </SForm>

    <template #footer>
      <SDialogActions
        :primary-label="expense || recurring ? 'Save changes' : 'Record expense'"
        :primary-loading="saving"
        :primary-disabled="!!formError"
        :cancel-disabled="saving"
        @cancel="emit('update:open', false)"
        @primary="submit"
      />
    </template>
  </SDialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import SDialog from '~/components/s/SDialog.vue'
import SDialogActions from '~/components/s/SDialogActions.vue'
import SField from '~/components/s/SField.vue'
import SForm from '~/components/s/SForm.vue'
import SInput from '~/components/s/SInput.vue'
import SSelect from '~/components/s/SSelect.vue'
import STextarea from '~/components/s/STextarea.vue'
import SCheckbox from '~/components/s/SCheckbox.vue'
import { usePreferences } from '~/composables/usePreferences'
import {
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_LABELS,
  EXPENSE_NOTE_MAX,
  isExpenseCategory,
  toDayKey,
  toMonthKey,
  validateExpenseInput,
  type Expense,
  type ExpenseCategory,
  type ExpenseInput,
  type RecurringExpense,
} from '~/types/expenses'

const props = defineProps<{
  open: boolean
  /** The expense to edit; leave out to record a new one. */
  expense?: Expense | null
  /** A repeating expense to edit (its amount, category and note). */
  recurring?: RecurringExpense | null
  /** Saves it; `repeat` asks for a monthly one. Throw to keep the dialog open with the message. */
  save: (input: ExpenseInput, repeat: boolean) => Promise<void>
}>()

const emit = defineEmits<{ 'update:open': [boolean] }>()

const { formatCurrency } = usePreferences()

const categoryOptions = EXPENSE_CATEGORIES.map((value) => ({
  value,
  label: EXPENSE_CATEGORY_LABELS[value],
}))

function setCategory(value: string | number | null | undefined) {
  if (isExpenseCategory(value)) category.value = value
}

const today = toDayKey(new Date())
const category = ref<ExpenseCategory>('rent')
const amount = ref<string | number | null>('')
const spentOn = ref(today)
const note = ref('')
const repeat = ref(false)
const saving = ref(false)
const error = ref('')

watch(
  () => props.open,
  (open) => {
    if (!open) return
    const e = props.expense ?? props.recurring
    category.value = e?.category ?? 'rent'
    amount.value = e ? e.amount : ''
    spentOn.value = props.expense?.spentOn ?? today
    note.value = e?.note ?? ''
    repeat.value = false
    error.value = ''
  },
  { immediate: true }
)

const input = computed<ExpenseInput>(() => ({
  category: category.value,
  amount: Number(amount.value),
  spentOn: spentOn.value,
  note: note.value,
}))

const title = computed(() => {
  if (props.recurring) return 'Edit monthly expense'
  return props.expense ? 'Edit expense' : 'Record an expense'
})
const description = computed(() =>
  props.recurring
    ? 'This counts as an expense every month until you stop it.'
    : 'Money spent to run the branch, like rent, salaries or fuel. It comes off your profit.'
)

function ordinal(day: number) {
  const rem = day % 100
  if (rem >= 11 && rem <= 13) return `${day}th`
  return `${day}${['th', 'st', 'nd', 'rd'][day % 10] ?? 'th'}`
}
const repeatHint = computed(() => {
  const day = Number(spentOn.value.slice(8, 10))
  return day
    ? `Counts on the ${ordinal(day)} of each month until you stop it.${
        day > 28 ? ' Shorter months use their last day.' : ''
      }`
    : 'Counts every month until you stop it.'
})

/** An edit that changes the amount or category only applies from this month on. */
const changeNote = computed(() => {
  const r = props.recurring
  if (!r || r.startMonth >= toMonthKey(new Date())) return ''
  const changed = Number(amount.value) !== r.amount || category.value !== r.category
  return changed
    ? 'The new amount counts from this month on. Earlier months keep the old amount.'
    : ''
})

const formError = computed(() => validateExpenseInput(input.value))

const amountHint = computed(() => {
  const n = Number(amount.value)
  return Number.isFinite(n) && n > 0 ? formatCurrency(n) : undefined
})

async function submit() {
  if (saving.value) return
  if (formError.value) {
    error.value = formError.value
    return
  }
  saving.value = true
  error.value = ''
  try {
    await props.save(input.value, repeat.value)
    emit('update:open', false)
  } catch (err) {
    console.error('[expenses] save failed', err)
    error.value =
      err instanceof Error && !/permission|firestore|firebase/i.test(err.message)
        ? err.message
        : 'We couldn’t save this expense. Check your connection and try again.'
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.s-pnl-dialog__note {
  margin: 0;
  padding: var(--s-space-1-5) var(--s-space-2);
  border-radius: 10px;
  background: var(--s-accent-soft);
  color: var(--s-accent-soft-text);
  font: var(--s-text-small);
}
</style>
