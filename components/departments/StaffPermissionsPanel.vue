<template>
  <SFormSection title="What they can do" :show-title="showTitle">
    <p class="s-field__hint">
      Pick a level for each area of Storvv. Under each one you'll see exactly what this person can
      <strong>(✓)</strong> and can't <strong>(✗)</strong> do, so nothing is a guess.
    </p>

    <dl class="s-perm-legend">
      <div v-for="item in LEGEND" :key="item.term" class="s-perm-legend__item">
        <dt>{{ item.term }}</dt>
        <dd>{{ item.meaning }}</dd>
      </div>
    </dl>

    <ul class="s-perm">
      <li v-for="module in modules" :key="module.key" class="s-perm__module">
        <div class="s-perm__row">
          <div class="s-perm__head">
            <span class="s-perm__icon" aria-hidden="true">
              <component :is="module.icon" :size="18" :stroke-width="1.75" />
            </span>
            <div class="s-perm__text">
              <span :id="`${baseId}-${module.key}`" class="s-perm__title">
                {{ module.title }}
                <SBadge v-if="lockedModules.includes(module.key)" size="sm">{{
                  lockedBadge
                }}</SBadge>
              </span>
              <p class="s-perm__hint">{{ module.about }}</p>
            </div>
          </div>

          <SBadge v-if="module.key === 'sellerLoans'" size="sm" tone="success">
            Always on for everyone
          </SBadge>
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

        <div class="s-perm__actions" role="group" :aria-label="`${module.title}: what they can do`">
          <p class="s-perm__level-note">{{ levelNote(module.key) }}</p>
          <ul class="s-perm__list">
            <li v-for="action in module.actions" :key="action.key" class="s-perm__list-item">
              <SCheckbox
                v-if="isActionEditable(module.key, action.key)"
                :label="action.label"
                :description="action.detail"
                :model-value="isAllowed(module.key, action.key)"
                :disabled="isLocked(module.key)"
                @update:model-value="(on) => updateModule(module.key, { [action.key]: on })"
              />
              <div
                v-else
                class="s-perm__fact"
                :class="
                  isAllowed(module.key, action.key) ? 's-perm__fact--yes' : 's-perm__fact--no'
                "
              >
                <span class="s-perm__mark" aria-hidden="true">
                  <Check v-if="isAllowed(module.key, action.key)" :size="14" :stroke-width="2.5" />
                  <X v-else :size="14" :stroke-width="2.5" />
                </span>
                <span class="s-perm__fact-text">
                  <span class="ds-sr-only">{{
                    isAllowed(module.key, action.key) ? 'Can: ' : 'Cannot: '
                  }}</span>
                  <span class="s-perm__fact-label">{{ action.label }}</span>
                  <span v-if="action.detail" class="s-perm__fact-detail">{{ action.detail }}</span>
                </span>
              </div>
            </li>
          </ul>
        </div>
      </li>
    </ul>
  </SFormSection>
</template>

<script setup lang="ts">
import { reactive, useId, type Component } from 'vue'
import {
  ArrowLeftRight,
  Check,
  HandCoins,
  Handshake,
  Package,
  ReceiptText,
  UserPlus,
  Wallet,
  X,
} from '~/icons'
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
  /** Show the section heading (off when the page title already says "Permissions") */
  showTitle?: boolean
}

const props = withDefaults(defineProps<Props>(), {
  disabled: false,
  lockedModules: () => [],
  lockedBadge: 'Owner only',
  showTitle: true,
})

function isLocked(key: PermissionModule): boolean {
  return props.disabled || props.lockedModules.includes(key)
}
const emit = defineEmits<{ 'update:modelValue': [StaffPermissions] }>()

type Level = 'none' | 'view' | 'manage' | 'custom'

const LEVELS: Array<{ value: Level; label: string }> = [
  { value: 'none', label: 'No access' },
  { value: 'view', label: 'View only' },
  { value: 'manage', label: 'Full access' },
  { value: 'custom', label: 'Choose' },
]

/** Financial figures: hidden, visible, or visible and able to record business expenses. */
const VISIBILITY_LEVELS: Array<{ value: Level; label: string }> = [
  { value: 'none', label: 'Hidden' },
  { value: 'view', label: 'Can see' },
  { value: 'manage', label: 'See + expenses' },
]

function levelsFor(key: PermissionModule) {
  return key === 'financials' ? VISIBILITY_LEVELS : LEVELS
}

type ActionKey = 'view' | 'create' | 'edit' | 'delete' | 'refund' | 'correctPrice' | 'withdraw'

interface PermissionAreaAction {
  key: ActionKey
  /** What the person can do, in plain words */
  label: string
  /** The fine print: limits, records kept, who is told */
  detail?: string
}

interface PermissionArea {
  key: PermissionModule
  title: string
  icon: Component
  /** What this part of Storvv is */
  about: string
  actions: PermissionAreaAction[]
}

/** Shown once above the areas, so every level name means one thing everywhere. */
const LEGEND = [
  { term: 'No access', meaning: 'The area is hidden from them.' },
  { term: 'View only', meaning: 'They can look, but not change anything.' },
  { term: 'Full access', meaning: 'They can look, add, change and delete.' },
  { term: 'Choose', meaning: 'You tick exactly which actions they get.' },
]

const baseId = useId()

const modules: PermissionArea[] = [
  {
    key: 'products',
    title: 'Inventory',
    icon: Package,
    about: 'Your categories and products: what you stock, how many, and the prices.',
    actions: [
      { key: 'view', label: 'See categories, products, stock counts and prices' },
      { key: 'create', label: 'Add new products and categories' },
      {
        key: 'edit',
        label: 'Change product details, prices and stock counts',
        detail: 'Every change is kept in the item’s history.',
      },
      { key: 'delete', label: 'Delete products and categories' },
    ],
  },
  {
    key: 'receipts',
    title: 'Sales',
    icon: ReceiptText,
    about: 'Selling, receipts and orders: everything that happens at the till.',
    actions: [
      { key: 'view', label: 'See sales and receipts' },
      { key: 'create', label: 'Record new sales and issue receipts' },
      { key: 'delete', label: 'Delete sales' },
      {
        key: 'edit',
        label: 'Correct receipt details',
        detail: 'Fix customer details and notes on a sale. Every edit is recorded.',
      },
      {
        key: 'refund',
        label: 'Refund and cancel orders',
      },
      {
        key: 'correctPrice',
        label: 'Correct prices on sales',
        detail:
          'Fix a price typed wrongly. They must give a reason, cuts above 10% need a manager PIN, and you’re told about every lowered price.',
      },
      {
        key: 'withdraw',
        label: 'Withdraw sales marked sold by mistake',
        detail:
          'Within 24 hours, take a sale off the records and put its items back in stock. Also undoes "sold" on stock loans.',
      },
    ],
  },
  {
    key: 'leads',
    title: 'Sales leads',
    icon: UserPlus,
    about: 'People who have asked about a product but haven’t bought yet.',
    actions: [
      { key: 'view', label: 'See sales leads' },
      { key: 'create', label: 'Add new leads' },
      { key: 'edit', label: 'Update leads and move them along' },
      { key: 'delete', label: 'Delete leads' },
    ],
  },
  {
    key: 'buybacks',
    title: 'Customer trade-ins',
    icon: HandCoins,
    about: 'Items you buy back from customers, and your trade-in history.',
    actions: [
      { key: 'view', label: 'See trade-ins' },
      { key: 'create', label: 'Record new trade-ins' },
      { key: 'edit', label: 'Update trade-ins' },
      { key: 'delete', label: 'Delete trade-ins' },
    ],
  },
  {
    key: 'sellerLoans',
    title: 'Stock lent out',
    icon: Handshake,
    about: 'Stock you hand to other sellers to sell for you. Everyone on your team can use it.',
    actions: [
      { key: 'view', label: 'See stock that is lent out' },
      { key: 'create', label: 'Lend stock out' },
      { key: 'edit', label: 'Update loans and mark items sold or returned' },
      { key: 'delete', label: 'Delete stock loans' },
    ],
  },
  {
    key: 'multiStoreSync',
    title: 'Branch transfers',
    icon: ArrowLeftRight,
    about: 'Moving stock between your branches, and reports across all of them.',
    actions: [
      { key: 'view', label: 'See transfers and reports across branches' },
      { key: 'create', label: 'Request a transfer' },
      { key: 'edit', label: 'Approve, send and receive transfers' },
    ],
  },
  {
    key: 'financials',
    title: 'Money figures',
    icon: Wallet,
    about: 'Revenue, sales totals, stock value, cost and profit, plus Reports and Profit & loss.',
    actions: [
      {
        key: 'view',
        label: 'See money figures',
        detail: 'Revenue, totals, stock value, cost and profit, Reports, and Profit & loss.',
      },
      { key: 'create', label: 'Record business expenses' },
      { key: 'edit', label: 'Edit business expenses' },
      { key: 'delete', label: 'Delete business expenses' },
    ],
  },
]

/** Actions that Choose (custom) turns into tick boxes */
const CRUD_KEYS: ActionKey[] = ['create', 'edit', 'delete']
/** Sales extras that are always ticked one by one once they can see sales */
const RECEIPT_EXTRA_KEYS: ActionKey[] = ['edit', 'refund', 'correctPrice', 'withdraw']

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

function isAllowed(key: PermissionModule, action: ActionKey): boolean {
  // Stock lent out: everyone can view, lend and update; only delete is a choice
  if (key === 'sellerLoans' && action !== 'delete') return true
  return Boolean((props.modelValue[key] as unknown as Record<string, boolean>)[action])
}

function isActionEditable(key: PermissionModule, action: ActionKey): boolean {
  if (key === 'sellerLoans') return action === 'delete'
  if (key === 'receipts' && RECEIPT_EXTRA_KEYS.includes(action)) {
    return props.modelValue.receipts.view
  }
  return levelOf(key) === 'custom' && CRUD_KEYS.includes(action)
}

/** One plain sentence on what the chosen level means for this area */
function levelNote(key: PermissionModule): string {
  if (key === 'sellerLoans') {
    return 'Everyone can see, lend and update stock loans. Tick below if they may also delete them.'
  }
  const level = levelOf(key)
  if (key === 'financials') {
    if (level === 'none') return 'Money totals, cost and profit are hidden from them everywhere.'
    if (level === 'view') return 'They can see the money figures, but not record expenses.'
    return 'They can see the money figures and keep track of business expenses.'
  }
  if (level === 'none') return 'This area is hidden from them.'
  if (level === 'view') return 'They can look, but can’t change anything here.'
  if (level === 'manage') return 'They can do everything here.'
  return 'Tick exactly what they can do here.'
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
