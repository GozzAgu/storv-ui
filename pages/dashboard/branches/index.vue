<template>
  <div class="ds-root s-c s-page s-team s-branches">
    <template v-if="!isBranchPage">
      <SPageHeader title="Branches">
        <template #description>
          Each branch keeps its own stock, team and sales. Switch between them from the top bar.
        </template>
        <template v-if="userStore.isSuperAdmin && canManage && eligibleStores.length > 0" #actions>
          <SButton variant="primary" :disabled="!canAddStore" @click="openCreateStoreModal">
            <template #leading><Plus :size="16" :stroke-width="2" aria-hidden="true" /></template>
            Add branch
          </SButton>
        </template>
      </SPageHeader>

      <SCard v-if="!userStore.isSuperAdmin && !isBranchAdmin">
        <SEmptyState
          title="Only the account owner can manage branches"
          description="Ask the owner of this account to add or change branches."
        >
          <template #icon><Store :size="24" :stroke-width="1.75" /></template>
        </SEmptyState>
      </SCard>

      <SCard v-else-if="!canManage">
        <SEmptyState
          title="Branches are turned off"
          description="Your workspace is set up for a single location. Switch your workspace style to Growing business in Settings to add and manage branches."
        >
          <template #icon><Store :size="24" :stroke-width="1.75" /></template>
          <template #actions>
            <SButton variant="primary" :to="dashPath('/settings#workspace-style')"
              >Open Settings</SButton
            >
          </template>
        </SEmptyState>
      </SCard>

      <template v-else>
        <p v-if="isBranchAdmin" class="s-notice">
          You can edit your branch's details. Only the account owner can add, delete or deactivate
          branches.
        </p>
        <p
          v-if="userStore.isSuperAdmin && eligibleStores.length > 0 && !canAddStore"
          class="s-notice"
        >
          {{ storeLimitMessage }}
          <NuxtLink v-if="!onTrial" :to="dashPath('/settings?upgrade=1')" class="s-link"
            >Open Plan &amp; billing</NuxtLink
          >
        </p>
        <p v-if="userStore.isSuperAdmin && viewOnlyStoreCount > 0" class="s-notice">
          {{ viewOnlyStoreCount }}
          {{ viewOnlyStoreCount === 1 ? 'branch is' : 'branches are' }} view only on your current
          plan<template v-if="viewOnlyStoreNames.length">
            ({{ viewOnlyStoreNames.join(', ') }})</template
          >. You can open them and look, but not sell or edit. Your oldest branches stay fully
          usable.
          <NuxtLink :to="dashPath('/settings?upgrade=1')" class="s-link"
            >Upgrade to use them fully</NuxtLink
          >.
        </p>

        <SCard v-if="listPending" flush aria-busy="true">
          <ul class="s-list" aria-label="Loading branches">
            <li v-for="i in 3" :key="i" class="s-list__item" aria-hidden="true">
              <SSkeleton width="32px" height="32px" />
              <div class="s-list__main">
                <SSkeleton width="35%" height="14px" />
                <SSkeleton width="50%" height="12px" />
              </div>
              <SSkeleton width="56px" height="20px" />
            </li>
          </ul>
        </SCard>

        <SCard v-else-if="storesError && eligibleStores.length === 0">
          <SEmptyState title="Couldn't load your branches" :description="storesError">
            <template #icon><Store :size="24" :stroke-width="1.75" /></template>
            <template #actions>
              <SButton @click="storesStore.fetchStores({ force: true })">Try again</SButton>
            </template>
          </SEmptyState>
        </SCard>

        <SCard v-else-if="userStore.isSuperAdmin && eligibleStores.length === 0">
          <SEmptyState
            title="Add your first branch"
            description="A branch is a shop or location. Your stock, staff and sales are kept separate for each one."
          >
            <template #icon><Store :size="24" :stroke-width="1.75" /></template>
            <template #actions>
              <SButton variant="primary" @click="openCreateStoreModal">
                <template #leading
                  ><Plus :size="16" :stroke-width="2" aria-hidden="true"
                /></template>
                Add branch
              </SButton>
            </template>
          </SEmptyState>
        </SCard>

        <template v-else>
          <dl class="s-metrics">
            <div class="s-metrics__item">
              <dt class="s-metrics__label">Branches</dt>
              <dd class="s-metrics__value">{{ visibleStores.length }}</dd>
            </div>
            <div class="s-metrics__item">
              <dt class="s-metrics__label">Active</dt>
              <dd class="s-metrics__value">{{ activeBranchCount }}</dd>
            </div>
            <div v-if="userStore.isSuperAdmin && maxStores >= 0" class="s-metrics__item">
              <dt class="s-metrics__label">Plan allows</dt>
              <dd class="s-metrics__value">{{ maxStores }}</dd>
            </div>
          </dl>

          <section class="s-table-card s-dept-table" aria-label="Branches">
            <!-- Phone -->
            <SCard flush class="s-only-sm">
              <ul class="s-list">
                <li v-for="store in visibleStores" :key="store.id">
                  <div
                    class="s-list__item s-table__row--interactive"
                    role="button"
                    tabindex="0"
                    @click="openBranchTeams(store)"
                    @keydown.enter.self="openBranchTeams(store)"
                  >
                    <SEntityIcon kind="branch" />
                    <span class="s-list__main">
                      <span class="s-list__primary">{{ store.name }}</span>
                      <span class="s-list__secondary">{{ branchSummary(store) }}</span>
                      <span v-if="branchCountsLabel(store)" class="s-list__secondary">{{
                        branchCountsLabel(store)
                      }}</span>
                    </span>
                    <span class="s-list__end">
                      <SBadge :tone="branchStatus(store).tone" size="sm">{{
                        branchStatus(store).label
                      }}</SBadge>
                    </span>
                    <span @click.stop>
                      <SIconButton
                        :label="`Actions for ${store.name}`"
                        size="sm"
                        :data-branch-actions-anchor="store.id"
                        aria-haspopup="menu"
                        :aria-expanded="openMenuId === store.id"
                        @click="toggleMenu(store.id)"
                      >
                        <EllipsisVertical :size="16" :stroke-width="2" aria-hidden="true" />
                      </SIconButton>
                    </span>
                  </div>
                </li>
              </ul>
            </SCard>

            <!-- Tablet and desktop -->
            <div class="s-table-wrap s-hide-sm">
              <table class="s-table">
                <thead>
                  <tr>
                    <th scope="col">Branch</th>
                    <th scope="col">Team</th>
                    <th scope="col" class="s-hide-md">Address</th>
                    <th scope="col" class="s-hide-lg">Contact</th>
                    <th scope="col">Status</th>
                    <th scope="col" class="s-table__actions">
                      <span class="ds-sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr
                    v-for="store in visibleStores"
                    :key="store.id"
                    class="s-table__row--interactive"
                    tabindex="0"
                    @click="openBranchTeams(store)"
                    @keydown.enter.self="openBranchTeams(store)"
                  >
                    <td>
                      <div class="s-team__cell">
                        <SEntityIcon kind="branch" />
                        <span class="s-team__cell-text">
                          <span class="s-table__primary">{{ store.name }}</span>
                          <span v-if="store.description" class="s-table__secondary">{{
                            store.description
                          }}</span>
                        </span>
                      </div>
                    </td>
                    <td>
                      <span v-if="branchStats[store.id]" class="s-team__cell-text">
                        <span class="s-table__primary"
                          >{{ branchStats[store.id].teamCount }}
                          {{ branchStats[store.id].teamCount === 1 ? 'team' : 'teams' }}</span
                        >
                        <span class="s-table__secondary"
                          >{{ branchStats[store.id].staffCount }} staff</span
                        >
                      </span>
                      <span v-else class="s-table__muted">{{ EMPTY_CELL }}</span>
                    </td>
                    <td class="s-hide-md">
                      <span v-if="store.address" class="s-dept-table__type">{{
                        store.address
                      }}</span>
                      <span v-else class="s-table__muted">{{ EMPTY_CELL }}</span>
                    </td>
                    <td class="s-hide-lg">
                      <span v-if="store.phone || store.email" class="s-team__cell-text">
                        <span v-if="store.phone" class="s-dept-table__type">{{ store.phone }}</span>
                        <span v-if="store.email" class="s-table__secondary">{{ store.email }}</span>
                      </span>
                      <span v-else class="s-table__muted">{{ EMPTY_CELL }}</span>
                    </td>
                    <td>
                      <SBadge :tone="branchStatus(store).tone" dot>{{
                        branchStatus(store).label
                      }}</SBadge>
                    </td>
                    <td class="s-table__actions" @click.stop>
                      <SIconButton
                        :label="`Actions for ${store.name}`"
                        size="sm"
                        :data-branch-actions-anchor="store.id"
                        aria-haspopup="menu"
                        :aria-expanded="openMenuId === store.id"
                        @click="toggleMenu(store.id)"
                      >
                        <EllipsisVertical :size="16" :stroke-width="2" aria-hidden="true" />
                      </SIconButton>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </template>
      </template>
    </template>
    <SMenu
      :open="Boolean(openMenuId && branchForMenu && menuFixedStyle)"
      :style="menuFixedStyle"
      menu-id="branch"
      label="Branch actions"
      @close="closeBranchMenu"
    >
      <SMenuItem
        label="Manage team"
        :icon="Users"
        @select="runBranchMenuAction(openBranchTeams)"
      />
      <SMenuItem
        v-if="userStore.isSuperAdmin && branchForMenu && branchForMenu.id !== currentStore?.id"
        label="Switch to this branch"
        :icon="ArrowLeftRight"
        @select="runBranchMenuAction((store) => switchStore(store.id))"
      />
      <SMenuItem label="Edit details" :icon="Pencil" @select="runBranchMenuAction(editStore)" />
      <SMenuItem
        v-if="userStore.isSuperAdmin && branchForMenu && branchForMenu.id !== currentStore?.id"
        label="Delete branch"
        :icon="Trash2"
        danger
        @select="runBranchMenuAction(confirmDelete)"
      />
    </SMenu>

    <component
      :is="isBranchPage ? SPageFlow : SDialog"
      :back="isBranchPage ? { to: branchPageBack, label: 'Branches' } : undefined"
      v-model:open="branchFormOpen"
      placement="right"
      :title="editingStore ? 'Edit branch' : 'Add branch'"
      :description="
        editingStore ? undefined : 'Name the branch and add the details customers see on receipts.'
      "
      :dismissible="!isSubmittingStore"
    >
      <form id="branch-form" class="s-form" @submit.prevent="handleStoreSubmit">
        <SStep
          :number="1"
          :title="useRegionBranchPicker ? 'Choose where the branch is' : 'Name the branch'"
          :hint="
            useRegionBranchPicker
              ? 'The branch is named after its city and area.'
              : 'Staff pick this name when they switch branches.'
          "
          :done="!!storeForm.name"
        >
          <template v-if="useRegionBranchPicker">
            <SSelect
              v-model="branchCity"
              label="City"
              :options="branchCityOptions"
              placeholder="Choose a city"
              :hint="`Cities in ${branchRegionLabel}, based on your account region.`"
              required
            />
            <SInput
              v-model="branchLocality"
              label="Area"
              placeholder="e.g. Lekki or GRA"
              hint="Optional. Helps tell apart two branches in the same city."
            />
          </template>
          <SInput
            v-else
            v-model="storeForm.name"
            label="Branch name"
            placeholder="e.g. Main shop"
            required
          />
          <SCheckbox
            v-if="editingStore && userStore.isSuperAdmin"
            v-model="storeForm.isActive"
            label="Branch is active"
          />
        </SStep>

        <SStep
          :number="2"
          title="Add contact details"
          hint="Printed on receipts so customers can reach this branch."
          optional
        >
          <SInput v-model="storeForm.address" label="Address" autocomplete="street-address" />
          <SInput v-model="storeForm.phone" label="Phone" type="tel" autocomplete="tel" />
          <SInput v-model="storeForm.email" label="Email" type="email" autocomplete="email" />
        </SStep>

        <SStep
          :number="3"
          title="Add notes for your team"
          hint="Cashiers see their note on Quick sale and checkout."
          optional
        >
          <STextarea v-model="storeForm.description" label="Description" :rows="2" />
          <STextarea
            v-model="storeForm.sellScreenNote"
            label="Note for cashiers"
            :rows="3"
            placeholder="e.g. 10% off accessories today"
            hint="Shown on Quick sale and checkout for this branch."
          />
        </SStep>
      </form>
      <template #footer>
        <SStepSummary>
          <template v-if="!storeForm.name">
            {{
              useRegionBranchPicker ? 'Start by choosing a city.' : 'Start by naming the branch.'
            }}
          </template>
          <template v-else-if="editingStore">
            Saving changes to <strong>{{ storeForm.name }}</strong>
          </template>
          <template v-else>
            <strong>{{ storeForm.name }}</strong> will be added as a new branch
          </template>
        </SStepSummary>
        <SButton :disabled="isSubmittingStore" @click="closeStoreModal">Cancel</SButton>
        <SButton
          variant="primary"
          type="submit"
          form="branch-form"
          :loading="isSubmittingStore"
          :disabled="!storeForm.name"
        >
          {{ editingStore ? 'Save changes' : 'Add branch' }}
        </SButton>
      </template>
    </component>

    <SDialog
      v-model:open="showDeleteModal"
      role="alertdialog"
      size="sm"
      :title="`Delete ${storeToDelete?.name ?? 'branch'}?`"
      description="This removes the branch. Its teams, staff, stock and sales aren't moved anywhere, so handle them first. This can't be undone."
      :dismissible="!isDeletingStore"
    >
      <template #footer>
        <SButton :disabled="isDeletingStore" @click="showDeleteModal = false">Cancel</SButton>
        <SButton variant="danger" :loading="isDeletingStore" @click="handleStoreDelete">
          Delete branch
        </SButton>
      </template>
    </SDialog>

    <SDialog
      v-model:open="showStoreSelectionModal"
      title="Start using your branch"
      description="Your branch is ready. Choose it to start adding stock and sales."
      size="sm"
      :dismissible="false"
    >
      <ul class="s-list" aria-label="Your branches">
        <li v-for="store in storesStore.stores" :key="store.id">
          <button
            type="button"
            class="s-list__item s-list__hit"
            @click="handleStoreSelection(store.id)"
          >
            <span class="s-list__main">
              <span class="s-list__primary">{{ store.name }}</span>
              <span v-if="store.address" class="s-list__secondary">{{ store.address }}</span>
            </span>
            <SBadge v-if="newlyCreatedStoreId === store.id" tone="accent" size="sm">New</SBadge>
          </button>
        </li>
      </ul>
    </SDialog>
  </div>
</template>

<script setup lang="ts">
import SEntityIcon from '~/components/s/SEntityIcon.vue'
import { useFirstLoad } from '~/composables/useFirstLoad'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { ArrowLeftRight, EllipsisVertical, Pencil, Plus, Store, Trash2, Users } from '~/icons'
import { storeDepartmentsPath } from '~/utils/department-routes'
import SBadge from '~/components/s/SBadge.vue'
import SButton from '~/components/s/SButton.vue'
import SCard from '~/components/s/SCard.vue'
import SCheckbox from '~/components/s/SCheckbox.vue'
import SDialog from '~/components/s/SDialog.vue'
import SPageFlow from '~/components/s/SPageFlow.vue'
import SEmptyState from '~/components/s/SEmptyState.vue'
import SIconButton from '~/components/s/SIconButton.vue'
import SInput from '~/components/s/SInput.vue'
import SMenu from '~/components/s/SMenu.vue'
import SMenuItem from '~/components/s/SMenuItem.vue'
import SPageHeader from '~/components/s/SPageHeader.vue'
import SSelect from '~/components/s/SSelect.vue'
import SSkeleton from '~/components/s/SSkeleton.vue'
import SStep from '~/components/s/SStep.vue'
import SStepSummary from '~/components/s/SStepSummary.vue'
import STextarea from '~/components/s/STextarea.vue'
import { useStoresStore } from '~/stores/stores'
import { useUserStore } from '~/stores/user'
import { useDepartmentsStore } from '~/stores/departments'
import { useBranchManagement } from '~/composables/useBranchManagement'
import { useAnchoredRowMenu } from '~/composables/useAnchoredRowMenu'
import type { Store as Branch } from '~/composables/useStores'
import { getVisibleMenuAnchorElement } from '~/utils/menuAnchor'
import { EMPTY_CELL } from '~/utils/ui-empty'

definePageMeta({
  layout: 'dashboard',
})

const { dashPath } = useDashboardPaths()
const storesStore = useStoresStore()
const userStore = useUserStore()
const departmentsStore = useDepartmentsStore()

// Per-branch team & staff counts, keyed by branch id.
const branchStats = ref<Record<string, { teamCount: number; staffCount: number }>>({})

function branchCountsLabel(store: Branch): string {
  const stats = branchStats.value[store.id]
  if (!stats) return ''
  const teams = `${stats.teamCount} ${stats.teamCount === 1 ? 'team' : 'teams'}`
  return `${teams} · ${stats.staffCount} staff`
}

const {
  storesLoading,
  storesError,
  currentStore,
  eligibleStores,
  viewOnlyStoreCount,
  viewOnlyStoreNames,
  isViewOnlyStore,
  maxStores,
  canAddStore,
  storeLimitMessage,
  onTrial,
  canManageBranches,
  showCreateModal,
  showDeleteModal,
  showStoreSelectionModal,
  editingStore,
  storeToDelete,
  isSubmittingStore,
  isDeletingStore,
  newlyCreatedStoreId,
  storeForm,
  branchCity,
  branchLocality,
  availableBranchCities,
  branchRegionLabel,
  useRegionBranchPicker,
  switchStore,
  closeStoreModal,
  editStore,
  openCreateStoreModal,
  handleStoreSubmit,
  handleStoreSelection,
  confirmDelete,
  handleStoreDelete,
} = useBranchManagement()

const { isAdmin, hasAdminGrant } = usePermissions()
/** Branch admin with the "branches" extra: edits their own branch only. */
const isBranchAdmin = computed(
  () => !userStore.isSuperAdmin && isAdmin.value && hasAdminGrant('branches')
)

/** A workspace without multi-location can still create its very first branch. */
const canManage = computed(
  () => isBranchAdmin.value || canManageBranches.value || storesStore.stores.length === 0
)

const visibleStores = computed(() =>
  isBranchAdmin.value
    ? eligibleStores.value.filter((store) => store.id === currentStore.value?.id)
    : eligibleStores.value
)

const activeBranchCount = computed(
  () => visibleStores.value.filter((store) => store.isActive).length
)

const branchCityOptions = computed(() =>
  availableBranchCities.value.map((city) => ({ label: city, value: city }))
)

const branchFormOpen = computed({
  get: () => showCreateModal.value,
  set: (open: boolean) => {
    if (!open) closeStoreModal()
  },
})

/** Desktop adds and edits a branch on its own page (?view=branch); phones keep the drawer. */
const { isPage: isBranchPage, back: branchPageBack } = useRoutedFormPage(branchFormOpen, 'branch', {
  fromUrl: false,
})

function branchStatus(store: Branch): {
  label: string
  tone: 'accent' | 'success' | 'neutral' | 'warning'
} {
  const isCurrent = store.id === currentStore.value?.id
  if (userStore.isSuperAdmin && isViewOnlyStore(store.id)) {
    return { label: isCurrent ? 'Current · View only' : 'View only', tone: 'warning' }
  }
  if (isCurrent) return { label: 'Current', tone: 'accent' }
  if (store.isActive) return { label: 'Active', tone: 'success' }
  return { label: 'Inactive', tone: 'neutral' }
}

function branchSummary(store: Branch): string {
  return store.address || store.description || store.phone || 'No address yet'
}

const { openMenuId, menuFixedStyle, toggleMenu } = useAnchoredRowMenu({
  anchorAttr: 'data-branch-actions-anchor',
  estimatedMenuHeight: 176,
})

const branchForMenu = computed(
  () => visibleStores.value.find((store) => store.id === openMenuId.value) ?? null
)

function runBranchMenuAction(action: (store: Branch) => unknown) {
  const store = branchForMenu.value
  openMenuId.value = null
  if (store) action(store)
}

/** Open a branch's teams (Branch → Team → Staff). The page is branch-scoped by its URL. */
function openBranchTeams(store: Branch) {
  void navigateTo(storeDepartmentsPath(store.id))
}

function closeBranchMenu() {
  const id = openMenuId.value
  openMenuId.value = null
  if (id) nextTick(() => getVisibleMenuAnchorElement('data-branch-actions-anchor', id)?.focus())
}

onMounted(() => {
  if (storesStore.stores.length === 0 && !storesStore.loading) {
    void storesStore.fetchStores()
  }
})

// Show the skeleton from the first frame until branches have loaded once
const { pending: listPending } = useFirstLoad(
  () => storesLoading.value,
  () => eligibleStores.value.length > 0
)

// Load each visible branch's team & staff counts (and refresh when the branch set changes).
watch(
  () => visibleStores.value.map((store) => store.id).join(','),
  async (ids) => {
    if (!ids) {
      branchStats.value = {}
      return
    }
    branchStats.value = await departmentsStore.fetchBranchStats(
      visibleStores.value.map((store) => store.id)
    )
  },
  { immediate: true }
)
</script>
