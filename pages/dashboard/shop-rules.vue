<template>
  <div class="ds-root s-c s-page s-shop-rules">
    <SPageHeader
      title="Shop rules"
      :description="
        isManagerView
          ? 'Write the rules for this branch. Staff confirm each one, and you can see who has read it.'
          : 'The rules for this branch. Confirm each one after you read it.'
      "
    >
      <template v-if="canManageStaff && ready" #actions>
        <SButton variant="primary" @click="openEditor(null)">
          <template #leading><Plus :size="16" :stroke-width="2" aria-hidden="true" /></template>
          Add rule
        </SButton>
      </template>
    </SPageHeader>

    <div v-if="!ready" class="s-shop-rules__list" role="status" aria-label="Loading">
      <SCard v-for="i in 3" :key="i"><SSkeleton width="70%" height="20px" /></SCard>
    </div>

    <SEmptyState
      v-else-if="store.error && !store.loadedFor"
      title="We couldn't load the shop rules"
      :description="store.error"
    >
      <template #actions><SButton @click="load(true)">Try again</SButton></template>
    </SEmptyState>

    <template v-else>
      <!-- Staff, including branch admins: what they still have to confirm -->
      <section v-if="isStaff && store.toConfirm.length > 0" class="s-shop-rules__list">
        <h2 class="s-shop-rules__heading">For you to read</h2>
        <SCard flush>
          <ul class="s-list">
            <li
              v-for="rule in store.toConfirm"
              :key="rule.id"
              class="s-list__item s-shop-rules__row"
            >
              <div class="s-shop-rules__main">
                <p class="s-shop-rules__text">{{ rule.text }}</p>
                <p v-if="wasConfirmedBefore(rule)" class="s-list__secondary">
                  Wording changed since you confirmed it
                </p>
              </div>
              <SButton
                class="s-shop-rules__end"
                variant="primary"
                size="sm"
                :loading="confirmingId === rule.id"
                :disabled="!!confirmingId"
                @click="confirmRule(rule)"
              >
                I've read this and I understand
              </SButton>
            </li>
          </ul>
        </SCard>
      </section>

      <!-- Owner and branch admins: every rule and who has confirmed it -->
      <template v-if="isManagerView">
        <SCard v-if="activeRules.length > 0" flush>
          <div class="s-list__item s-shop-rules__reminder">
            <div>
              <h2 class="s-card__title">Remind staff</h2>
              <p class="s-card__description">
                Shows while they're using Storvv, until they confirm every rule.
              </p>
            </div>
            <SSelect
              v-if="isStoreOwner"
              v-model="reminder"
              :options="SHOP_RULE_REMINDER_OPTIONS"
              :disabled="savingReminder"
              aria-label="How often to remind staff"
              @update:model-value="saveReminder"
            />
            <SBadge v-else>{{ reminderLabel }}</SBadge>
          </div>
        </SCard>

        <STabs
          v-if="removedRules.length > 0"
          v-model="tab"
          :tabs="[
            { value: 'current', label: 'Current' },
            { value: 'removed', label: 'Removed' },
          ]"
          label="Shop rules"
        />

        <SEmptyState
          v-if="activeRules.length === 0 && tab === 'current'"
          title="No rules yet"
          description="Start with one that has caused trouble before. Tap an example to use it."
        >
          <template v-if="canManageStaff" #actions>
            <div class="s-shop-rules__examples">
              <SButton
                v-for="example in SHOP_RULE_EXAMPLES"
                :key="example"
                @click="openEditor(null, example)"
              >
                {{ example }}
              </SButton>
            </div>
          </template>
        </SEmptyState>

        <SCard v-else flush>
          <ul class="s-list">
            <li
              v-for="rule in tab === 'removed' ? removedRules : activeRules"
              :key="rule.id"
              class="s-list__item s-shop-rules__row s-shop-rules__row--inline"
            >
              <div class="s-shop-rules__main">
                <p class="s-shop-rules__text">{{ rule.text }}</p>
                <p class="s-list__secondary">
                  <span class="s-hide-sm">{{ history(rule) }}</span>
                  <span class="s-only-sm">{{ history(rule, formatRuleDate) }}</span>
                </p>
              </div>
              <div class="s-shop-rules__end">
                <SButton size="sm" title="See who has confirmed" @click="openReaders(rule)">
                  <template v-if="rule.active && people.length > 0" #leading>
                    <span
                      class="s-shop-rules__dot"
                      :class="{ 's-shop-rules__dot--done': confirmedCount(rule) === people.length }"
                      aria-hidden="true"
                    />
                  </template>
                  {{
                    rule.active && people.length > 0
                      ? `${confirmedCount(rule)} of ${people.length} confirmed`
                      : 'See who'
                  }}
                </SButton>
                <template v-if="canManageStaff">
                  <template v-if="rule.active">
                    <SIconButton
                      class="s-hide-sm"
                      label="Edit rule"
                      size="sm"
                      @click="openEditor(rule)"
                    >
                      <Pencil :size="16" :stroke-width="1.75" aria-hidden="true" />
                    </SIconButton>
                    <SIconButton
                      class="s-hide-sm"
                      label="Remove rule"
                      size="sm"
                      @click="askRemove(rule)"
                    >
                      <Trash2 :size="16" :stroke-width="1.75" aria-hidden="true" />
                    </SIconButton>
                    <!-- Phones: both actions sit behind the three dots -->
                    <SIconButton
                      class="s-only-sm"
                      label="Rule actions"
                      size="sm"
                      :data-rule-actions-anchor="rule.id"
                      aria-haspopup="menu"
                      :aria-expanded="openMenuId === rule.id"
                      @click="toggleMenu(rule.id)"
                    >
                      <EllipsisVertical :size="16" :stroke-width="2" aria-hidden="true" />
                    </SIconButton>
                  </template>
                  <SButton v-else size="sm" :loading="changing" @click="setActive(rule, true)">
                    Bring back
                  </SButton>
                </template>
              </div>
            </li>
          </ul>
        </SCard>
      </template>

      <!-- Other staff: what they've already confirmed -->
      <template v-else>
        <section v-if="confirmedRules.length > 0" class="s-shop-rules__list">
          <h2 class="s-shop-rules__heading">You've confirmed</h2>
          <SCard flush>
            <ul class="s-list">
              <li
                v-for="{ rule, at } in confirmedRules"
                :key="rule.id"
                class="s-list__item s-shop-rules__row"
              >
                <div class="s-shop-rules__main">
                  <p class="s-shop-rules__text">{{ rule.text }}</p>
                  <p class="s-list__secondary">Confirmed {{ formatRuleTime(at) }}</p>
                </div>
              </li>
            </ul>
          </SCard>
        </section>
        <SEmptyState
          v-else-if="store.toConfirm.length === 0"
          title="No rules yet"
          description="When the owner adds shop rules, they'll show up here for you to read."
        />
      </template>
    </template>

    <SMenu
      :open="Boolean(ruleForMenu && menuFixedStyle)"
      :style="menuFixedStyle"
      menu-id="shop-rule"
      label="Rule actions"
      @close="closeMenu"
    >
      <SMenuItem label="Edit rule" :icon="Pencil" @select="runMenuAction(openEditor)" />
      <SMenuItem label="Remove rule" :icon="Trash2" danger @select="runMenuAction(askRemove)" />
    </SMenu>

    <ShopRuleDialog
      v-model:open="editorOpen"
      :rule="editing"
      :suggestion="suggestion"
      :save="saveRule"
    />
    <ShopRuleReadersDialog
      v-model:open="readersOpen"
      :rule="readersFor"
      :confirmations="store.confirmations"
      :staff="people"
    />
    <SDialog
      v-model:open="removeOpen"
      size="sm"
      title="Remove this rule?"
      description="Staff will stop seeing it. The record of who confirmed it is kept under Removed."
    >
      <p class="s-shop-rules__quote">{{ removing?.text }}</p>
      <template #footer>
        <SDialogActions
          primary-label="Remove rule"
          primary-variant="danger"
          :primary-loading="changing"
          @cancel="removeOpen = false"
          @primary="removing && setActive(removing, false)"
        />
      </template>
    </SDialog>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import ShopRuleDialog from '~/components/shop-rules/ShopRuleDialog.vue'
import ShopRuleReadersDialog from '~/components/shop-rules/ShopRuleReadersDialog.vue'
import SBadge from '~/components/s/SBadge.vue'
import SButton from '~/components/s/SButton.vue'
import SCard from '~/components/s/SCard.vue'
import SDialog from '~/components/s/SDialog.vue'
import SDialogActions from '~/components/s/SDialogActions.vue'
import SEmptyState from '~/components/s/SEmptyState.vue'
import SIconButton from '~/components/s/SIconButton.vue'
import SMenu from '~/components/s/SMenu.vue'
import SMenuItem from '~/components/s/SMenuItem.vue'
import SPageHeader from '~/components/s/SPageHeader.vue'
import SSelect from '~/components/s/SSelect.vue'
import SSkeleton from '~/components/s/SSkeleton.vue'
import STabs from '~/components/s/STabs.vue'
import { EllipsisVertical, Pencil, Plus, Trash2 } from '~/icons'
import { useAnchoredRowMenu } from '~/composables/useAnchoredRowMenu'
import { useAppToast } from '~/composables/useAppToast'
import { useDashboardPageRefreshRegister } from '~/composables/useDashboardPageRefresh'
import { runDashboardShellBootstrap } from '~/composables/useDashboardShellBootstrap'
import { usePermissions } from '~/composables/usePermissions'
import { useAuthStore } from '~/stores/auth'
import { useShopRulesStore } from '~/stores/shop-rules'
import { useStaffStore } from '~/stores/staff'
import { useStoresStore } from '~/stores/stores'
import {
  confirmationFor,
  SHOP_RULE_EXAMPLES,
  SHOP_RULE_REMINDER_OPTIONS,
  type ShopRule,
} from '~/types/shop-rules'
import { shopRuleErrorMessage } from '~/utils/shop-rule-error'
import { formatRuleDate, formatRuleTime } from '~/utils/shop-rule-time'

definePageMeta({ layout: 'dashboard' })
useHead({ title: 'Shop rules - Storvv' })

const store = useShopRulesStore()
const staffStore = useStaffStore()
const storesStore = useStoresStore()
const authStore = useAuthStore()
const toast = useAppToast()
const { isStaff, isAdmin, isStoreOwner, canManageStaff } = usePermissions()

const isManagerView = computed(() => isStoreOwner.value || isAdmin.value)
const ready = ref(false)
const tab = ref('current')

const activeRules = computed(() => store.rules.filter((rule) => rule.active))
const removedRules = computed(() => store.rules.filter((rule) => !rule.active))
watch(removedRules, (list) => {
  if (list.length === 0) tab.value = 'current'
})

const people = computed(() =>
  staffStore.staff.map((person) => ({
    uid: person.authUid || person.id,
    name: `${person.firstName} ${person.lastName}`.trim() || person.email,
  }))
)
const myUid = computed(() => authStore.currentUser?.uid ?? '')

function confirmedCount(rule: ShopRule): number {
  return people.value.filter(({ uid }) => confirmationFor(rule, store.confirmations, uid)).length
}

const confirmedRules = computed(() =>
  activeRules.value.flatMap((rule) => {
    const mine = confirmationFor(rule, store.confirmations, myUid.value)
    return mine ? [{ rule, at: mine.confirmedAt }] : []
  })
)

function wasConfirmedBefore(rule: ShopRule): boolean {
  return store.confirmations.some((c) => c.ruleId === rule.id && c.staffUid === myUid.value)
}

function history(rule: ShopRule, format = formatRuleTime): string {
  if (!rule.active) return `Removed ${format(rule.updatedAt)}`
  if (rule.version > 1) return `Changed ${format(rule.updatedAt)}`
  return `Added ${format(rule.createdAt)}`
}

let loadId = 0
async function load(force = false) {
  const id = ++loadId
  ready.value = false
  try {
    await runDashboardShellBootstrap()
    await Promise.all([
      store.fetch(force),
      isManagerView.value ? staffStore.fetchStaff() : undefined,
    ])
  } catch (error) {
    console.error('[shop rules] load failed', error)
  }
  if (id === loadId) ready.value = true
}
onMounted(() => load(true))
useDashboardPageRefreshRegister(() => load(true))
watch(
  () => storesStore.currentStoreId,
  (next, previous) => {
    if (previous && next !== previous) void load()
  }
)

const reminderLabel = computed(
  () => SHOP_RULE_REMINDER_OPTIONS.find((o) => o.value === store.reminderMinutes)?.label
)
/** What the box shows; goes back to the saved choice when a save fails. */
const reminder = ref<string | number | null | undefined>(store.reminderMinutes)
watch(
  () => store.reminderMinutes,
  (minutes) => (reminder.value = minutes)
)
const savingReminder = ref(false)
async function saveReminder(minutes: string | number | null | undefined) {
  if (typeof minutes !== 'number' || savingReminder.value) return
  savingReminder.value = true
  try {
    await store.setReminder(minutes)
    toast.success(minutes ? 'Reminder saved' : 'Reminders turned off')
  } catch (error) {
    console.error('[shop rules] reminder failed', error)
    reminder.value = store.reminderMinutes
    toast.error(shopRuleErrorMessage(error))
  } finally {
    savingReminder.value = false
  }
}

const editorOpen = ref(false)
const editing = ref<ShopRule | null>(null)
const suggestion = ref('')
function openEditor(rule: ShopRule | null, text = '') {
  editing.value = rule
  suggestion.value = text
  editorOpen.value = true
}
async function saveRule(text: string) {
  if (editing.value) await store.updateText(editing.value, text)
  else await store.create(text)
  toast.success(editing.value ? 'Rule saved' : 'Rule added')
}

const readersOpen = ref(false)
const readersFor = ref<ShopRule | null>(null)
function openReaders(rule: ShopRule) {
  readersFor.value = rule
  readersOpen.value = true
}

const removeOpen = ref(false)
const removing = ref<ShopRule | null>(null)
const changing = ref(false)
function askRemove(rule: ShopRule) {
  removing.value = rule
  removeOpen.value = true
}
async function setActive(rule: ShopRule, active: boolean) {
  if (changing.value) return
  changing.value = true
  try {
    await store.setActive(rule, active)
    removeOpen.value = false
    toast.success(active ? 'Rule brought back' : 'Rule removed')
  } catch (error) {
    console.error('[shop rules] change failed', error)
    toast.error(shopRuleErrorMessage(error))
  } finally {
    changing.value = false
  }
}

const { openMenuId, menuFixedStyle, toggleMenu, closeMenu } = useAnchoredRowMenu({
  anchorAttr: 'data-rule-actions-anchor',
  estimatedMenuHeight: 104,
})
const ruleForMenu = computed(
  () => activeRules.value.find((rule) => rule.id === openMenuId.value) ?? null
)
function runMenuAction(action: (rule: ShopRule) => void) {
  const rule = ruleForMenu.value
  closeMenu()
  if (rule) action(rule)
}

const confirmingId = ref('')
async function confirmRule(rule: ShopRule) {
  if (confirmingId.value) return
  confirmingId.value = rule.id
  try {
    await store.confirm(rule)
    toast.success('Confirmed')
  } catch (error) {
    console.error('[shop rules] confirm failed', error)
    const changed = error instanceof Error && error.message.startsWith('This rule has just')
    toast.error(changed ? (error as Error).message : shopRuleErrorMessage(error))
  } finally {
    confirmingId.value = ''
  }
}
</script>
