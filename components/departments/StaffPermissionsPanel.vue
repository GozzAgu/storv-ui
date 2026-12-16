<template>
  <SFormSection title="Permissions" :show-title="true">
    <p class="s-field__hint">Choose how much of each area this person can use.</p>

    <ul class="s-perm">
      <li v-for="module in modules" :key="module.key" class="s-perm__module">
        <div class="s-perm__row">
          <div class="s-perm__text">
            <span :id="`${baseId}-${module.key}`" class="s-perm__title">
              {{ module.title }}
              <SBadge v-if="lockedModules.includes(module.key)" size="sm">{{ lockedBadge }}</SBadge>
            </span>
            <p class="s-perm__hint">{{ levelHint(module) }}</p>
          </div>

          <SBadge v-if="module.key === 'sellerLoans'" size="sm" tone="success">Always on</SBadge>
          <div
            v-else
            class="s-tabs s-perm__levels"
            role="radiogroup"
            :aria-labelledby="`${baseId}-${module.key}`"
            @keydown="onLevelKeydown(module.key, $event)"
          >
            <button
              v-for="option in levelsFor(module.key)"
              :key="option.value"
              type="button"
              role="radio"
              class="s-tabs__tab"
              :data-level="option.value"
              :aria-checked="levelOf(module.key) === option.value"
              :tabindex="levelOf(module.key) === option.value ? 0 : -1"
              :disabled="isLocked(module.key)"
              @click="setLevel(module.key, option.value)"
            >
              {{ option.label }}
            </button>
          </div>
        </div>

        <div
          v-if="showChips(module.key)"
          class="s-perm__actions"
          role="group"
          :aria-label="`${module.title} actions`"
        >
          <template v-if="module.key !== 'sellerLoans' && levelOf(module.key) === 'custom'">
            <SCheckbox
              v-for="action in crudActionsFor(module.key)"
              :key="action.key"
              :label="action.label"
              :model-value="modelValue[module.key][action.key]"
              :disabled="isLocked(module.key)"
              @update:model-value="(on) => updateModule(module.key, { [action.key]: on })"
            />
          </template>
          <SCheckbox
            v-if="module.key === 'sellerLoans'"
            label="Can delete stock loans"
            :model-value="modelValue.sellerLoans.delete"
            :disabled="isLocked('sellerLoans')"
            @update:model-value="(on) => updateModule('sellerLoans', { delete: on })"
          />
          <template v-if="module.key === 'receipts'">
            <SCheckbox
              label="Refund and cancel orders"
              :model-value="modelValue.receipts.refund"
              :disabled="isLocked('receipts')"
              @update:model-value="(on) => updateModule('receipts', { refund: on })"
            />
            <SCheckbox
              label="Correct receipt details"
              title="Correct customer details and notes on a sale. Every edit is recorded."
              :model-value="modelValue.receipts.edit"
              :disabled="isLocked('receipts')"
              @update:model-value="(on) => updateModule('receipts', { edit: on })"
            />
            <SCheckbox
              label="Correct prices on sales"
              title="Fix a price typed wrongly on a sale. They give a reason, a manager PIN is needed for cuts above 10%, and you’re told about every lowered price."
              :model-value="modelValue.receipts.correctPrice"
              :disabled="isLocked('receipts')"
              @update:model-value="(on) => updateModule('receipts', { correctPrice: on })"
            />
            <SCheckbox
              label="Withdraw sales marked sold by mistake"
              title="Take a sale back off the records and put its items back in stock, within 24 hours. Undo sold on stock loans too."
              :model-value="modelValue.receipts.withdraw"
              :disabled="isLocked('receipts')"
              @update:model-value="(on) => updateModule('receipts', { withdraw: on })"
            />
          </template>
        </div>
      </li>
    </ul>
  </SFormSection>
</template>

<script setup lang="ts">
import { reactive, useId } from 'vue'
import SBadge from '~/components/s/SBadge.vue'
import SCheckbox from '~/components/s/SCheckbox.vue'
import SFormSection from '~/components/s/SFormSection.vue'
import type {
  ModulePermission,
  PermissionModule,
  ReceiptsPermission,
  StaffPermissions,
} from '~/types/staff-permissions'

interface Props {
  modelValue: StaffPermissions
  disabled?: boolean
  /** Shown but not editable by this viewer (e.g. Financial figures for a branch admin). */
  lockedModules?: PermissionModule[]
  lockedBadge?: string
}

const props = withDefaults(defineProps<Props>(), {
  disabled: false,
  lockedModules: () => [],
  lockedBadge: 'Owner only',
})

function isLocked(key: PermissionModule): boolean {
  return props.disabled || props.lockedModules.includes(key)
}
const emit = defineEmits<{ 'update:modelValue': [StaffPermissions] }>()

type Level = 'none' | 'view' | 'manage' | 'custom'

const LEVELS: Array<{ value: Level; label: string }> = [
  { value: 'none', label: 'None' },
  { value: 'view', label: 'View' },
  { value: 'manage', label: 'Manage' },
  { value: 'custom', label: 'Custom' },
]

/** Financial figures: hidden, visible, or visible and able to record business expenses. */
const VISIBILITY_LEVELS: Array<{ value: Level; label: string }> = [
  { value: 'none', label: 'Hidden' },
  { value: 'view', label: 'Visible' },
  { value: 'manage', label: 'Manage' },
]

function levelsFor(key: PermissionModule) {
  return key === 'financials' ? VISIBILITY_LEVELS : LEVELS
}

const CRUD_ACTIONS: Array<{ key: 'create' | 'edit' | 'delete'; label: string }> = [
  { key: 'create', label: 'Create' },
  { key: 'edit', label: 'Edit' },
  { key: 'delete', label: 'Delete' },
]

/** Receipts edit has its own always-visible chip, so Custom only offers create and delete. */
function crudActionsFor(key: PermissionModule) {
  return key === 'receipts' ? CRUD_ACTIONS.filter((a) => a.key !== 'edit') : CRUD_ACTIONS
}

const baseId = useId()

const modules: Array<{
  key: PermissionModule
  title: string
  viewHint: string
  manageHint: string
}> = [
  {
    key: 'products',
    title: 'Inventory',
    viewHint: 'Categories, items, quantities, and prices.',
    manageHint: 'Add, edit, and delete inventory.',
  },
  {
    key: 'receipts',
    title: 'Receipts',
    viewHint: 'Orders and transactions.',
    manageHint: 'Create, edit, and delete receipts. Edits are recorded on the receipt.',
  },
  {
    key: 'leads',
    title: 'Sales leads',
    viewHint: 'Enquiry pipeline before a sale.',
    manageHint: 'Add, edit, and delete sales leads.',
  },
  {
    key: 'buybacks',
    title: 'Trade-ins',
    viewHint: 'Items bought from customers, and trade-in history.',
    manageHint: 'Record and update trade-ins.',
  },
  {
    key: 'sellerLoans',
    title: 'Stock loans',
    viewHint: 'Everyone can view, create and update stock loans.',
    manageHint: 'Everyone can view, create and update stock loans.',
  },
  {
    key: 'multiStoreSync',
    title: 'Transfers',
    viewHint: 'Branch transfers and consolidated reports.',
    manageHint: 'Request, approve, and complete transfers.',
  },
  {
    key: 'financials',
    title: 'Financial figures',
    viewHint: 'Revenue, sales totals, stock value, cost, profit, Reports, and Profit & loss.',
    manageHint: 'Everything in Visible, and they can record, edit, and delete business expenses.',
  },
]

/** Modules where the user picked Custom but hasn't granted a mix of actions yet. */
const customOpen = reactive<Partial<Record<PermissionModule, boolean>>>({})

function levelOf(key: PermissionModule): Level {
  const m = props.modelValue[key]
  if (!m.view) return 'none'
  if (customOpen[key]) return 'custom'
  if (!m.create && !m.edit && !m.delete) return 'view'
  if (m.create && m.edit && m.delete) return 'manage'
  return 'custom'
}

function showChips(key: PermissionModule): boolean {
  if (key === 'sellerLoans') return true
  if (key === 'receipts') return props.modelValue.receipts.view
  return levelOf(key) === 'custom'
}

function levelHint(module: (typeof modules)[number]): string {
  if (module.key === 'sellerLoans') return module.viewHint
  const level = levelOf(module.key)
  if (level === 'none') {
    return module.key === 'financials'
      ? 'Money totals, cost, and profit are hidden. Reports and Profit & loss are hidden.'
      : 'No access.'
  }
  if (level === 'view') return module.viewHint
  if (level === 'manage') return module.manageHint
  return 'Pick the actions this person can take.'
}

function updateModule(
  key: PermissionModule,
  patch: Partial<ModulePermission> | Partial<ReceiptsPermission>
) {
  emit('update:modelValue', {
    ...props.modelValue,
    [key]: { ...props.modelValue[key], ...patch },
  })
}

function setLevel(key: PermissionModule, level: Level) {
  customOpen[key] = level === 'custom'
  if (level === 'none') {
    updateModule(
      key,
      key === 'receipts'
        ? {
            view: false,
            create: false,
            edit: false,
            delete: false,
            refund: false,
            correctPrice: false,
            withdraw: false,
          }
        : { view: false, create: false, edit: false, delete: false }
    )
  } else if (level === 'view') {
    updateModule(key, { view: true, create: false, edit: false, delete: false })
  } else if (level === 'manage') {
    updateModule(key, { view: true, create: true, edit: true, delete: true })
  } else {
    updateModule(key, { view: true })
  }
}

function onLevelKeydown(key: PermissionModule, event: KeyboardEvent) {
  const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown'
  const back = event.key === 'ArrowLeft' || event.key === 'ArrowUp'
  if (!forward && !back) return
  event.preventDefault()
  if (isLocked(key)) return
  const levels = levelsFor(key)
  const index = levels.findIndex((l) => l.value === levelOf(key))
  const next = levels[(index + (forward ? 1 : -1) + levels.length) % levels.length]!.value
  setLevel(key, next)
  const group = event.currentTarget as HTMLElement
  requestAnimationFrame(() => group.querySelector<HTMLElement>(`[data-level="${next}"]`)?.focus())
}
</script>
