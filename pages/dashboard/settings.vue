<template>
  <div class="ds-root s-c s-page s-settings-page">
    <SPageHeader title="Settings">
      <template #description>
        Business details, plan, inventory defaults, and how sales are recorded.
      </template>
      <template v-if="!canEditSharedSettings" #actions>
        <SBadge tone="warning" dot>View only</SBadge>
      </template>
    </SPageHeader>

    <section class="s-tab-panel">
      <div class="s-tab-panel__head">
        <STabs
          :model-value="activeSettingsTab"
          :tabs="settingsTabs"
          label="Settings sections"
          @update:model-value="onSettingsTabChange"
        />
      </div>
      <div class="s-tab-panel__body">
        <div v-if="activeSettingsTab === 'account' && userStore.isSuperAdmin" class="s-settings">
          <SCard
            title="Company logo"
            description="Shown on receipts and branch cards. Your personal photo is on Profile."
          >
            <div class="s-settings__logo">
              <div class="s-settings__logo-frame">
                <img v-if="accountLogoUrl" :src="displayAccountLogoSrc" alt="Company logo" />
                <Store v-else :size="24" :stroke-width="1.75" aria-hidden="true" />
              </div>
              <div class="s-settings__logo-actions">
                <SButton
                  variant="secondary"
                  size="sm"
                  :loading="isUploadingAccountLogo"
                  :disabled="isUploadingAccountLogo"
                  @click="accountLogoInput?.click()"
                >
                  <template #leading
                    ><Upload :size="16" :stroke-width="2" aria-hidden="true"
                  /></template>
                  {{ accountLogoUrl ? 'Replace logo' : 'Upload logo' }}
                </SButton>
                <SButton v-if="accountLogoUrl" variant="ghost" size="sm" @click="removeAccountLogo">
                  Remove
                </SButton>
                <input
                  ref="accountLogoInput"
                  type="file"
                  accept="image/*"
                  class="ds-sr-only"
                  tabindex="-1"
                  aria-hidden="true"
                  @change="handleAccountLogoUpload"
                />
              </div>
            </div>
          </SCard>

          <SubscriptionPlanPanel
            :current-subscription-label="currentSubscriptionLabel"
            :billing-cycle-label="currentBillingCycleLabel"
            :current-price-label="currentPlanPriceLabel"
            :status-label="subscriptionStatusBadgeLabel"
            :status-tone="subscriptionStatusTone"
            :subscription-renewal-label="subscriptionRenewalLabel"
            :trial-summary="trialSummary"
            :keeps-first-medium-terms="keepsFirstMediumTerms"
            :plan-change-warning="selectedPlanWarning"
            v-model:selected-billing-cycle="selectedBillingCycle"
            v-model:selected-upgrade-plan="selectedUpgradePlan"
            :change-plan-options="changePlanOptions"
            :upgrade-price-preview="upgradePricePreview"
            :pricing-loading="pricingLoading"
            :can-cancel="canCancelSubscription"
            :disabled="!canEditSettings"
            :is-upgrading="isUpgradingSubscription"
            :is-canceling="isCancelingSubscription"
            :billing-history="billingHistory"
            :show-qa-plan-switcher="showQaPlanSwitcher"
            :qa-current-plan-id="storedSubscriptionPlan"
            :qa-switching="isQaSwitchingPlan"
            :add-ons-available="addOnsAvailable"
            :add-ons="addOnRows"
            :add-on-prices="addOnPriceLabels"
            :plan-prices="comparePlanPrices"
            :add-on-store-options="addOnStoreOptions"
            :add-on-busy="addOnBusy"
            :manage-on-web="Boolean(billingOnWebUrl)"
            @manage-on-web="openWebBilling"
            @upgrade="handleUpgradeSubscription"
            @cancel="openCancelConfirm"
            @qa-set-plan="handleQaSetPlan"
            @buy-add-on="handleBuyAddOn"
            @cancel-add-on="handleCancelAddOn"
          />

          <SCard
            id="workspace-style"
            title="Workspace style"
            description="How much of the app to show. This doesn't change what you pay."
          >
            <ExperienceModePicker
              :model-value="selectedExperienceMode"
              :disabled="!canEditSettings || isSavingExperienceMode"
              @update:model-value="onExperienceModeChange"
            />
          </SCard>

          <SCard
            id="operations-tools"
            title="Operations tools"
            description="Turn end-of-day and credit tools on or off. Off hides the page from the menu for everyone in this store."
          >
            <div class="s-settings__rows">
              <div class="s-settings__row">
                <SCheckbox
                  :model-value="operationsSettings.cashUp"
                  variant="switch"
                  label="Cash-up"
                  description="End-of-shift drawer count against the cash your sales took."
                  :disabled="!canEditSettings || isSavingOperations"
                  @update:model-value="(v) => onOperationsToggle('cashUp', v)"
                />
              </div>
              <div class="s-settings__row">
                <SCheckbox
                  :model-value="operationsSettings.stocktake"
                  variant="switch"
                  label="Stocktake"
                  description="Count stock on the shelf against the system and flag shrinkage."
                  :disabled="!canEditSettings || isSavingOperations"
                  @update:model-value="(v) => onOperationsToggle('stocktake', v)"
                />
              </div>
              <div class="s-settings__row">
                <SCheckbox
                  :model-value="operationsSettings.debtors"
                  variant="switch"
                  label="Debtors"
                  description="Credit book of who still owes you, with WhatsApp reminders."
                  :disabled="!canEditSettings || isSavingOperations"
                  @update:model-value="(v) => onOperationsToggle('debtors', v)"
                />
              </div>
            </div>
          </SCard>

          <ScheduledBackupPanel />
          <CancelDataPolicyPanel />
          <InventoryAuditPanel />
        </div>

        <SCard
          v-else-if="activeSettingsTab === 'assignment' && isStaff"
          title="Your assignment"
          description="The branch and department linked to your account."
        >
          <SSkeleton v-if="isLoadingStoreInfo" :lines="3" />
          <dl v-else class="s-settings__facts">
            <div>
              <dt>Branch</dt>
              <dd>{{ storeInfo.name || EMPTY_CELL }}</dd>
            </div>
            <div>
              <dt>Department</dt>
              <dd>{{ staffWorkspace.departmentName || EMPTY_CELL }}</dd>
            </div>
            <div v-if="staffWorkspace.position">
              <dt>Position</dt>
              <dd>{{ staffWorkspace.position }}</dd>
            </div>
            <div v-if="staffWorkspace.staffRole">
              <dt>Team role</dt>
              <dd class="s-settings__capitalize">{{ staffWorkspace.staffRole }}</dd>
            </div>
          </dl>
        </SCard>

        <SCard
          v-else-if="activeSettingsTab === 'store-info'"
          :title="showBranchDetails ? 'Branch details' : 'Store information'"
          :description="
            showBranchDetails
              ? 'Contact details for your branch.'
              : 'Business details shown on receipts and invoices.'
          "
        >
          <template v-if="canEditSharedSettings && !isEditingStore && !isLoadingStoreInfo" #actions>
            <SButton variant="secondary" size="sm" @click="enableEditing('store')">
              <template #leading
                ><Pencil :size="16" :stroke-width="2" aria-hidden="true"
              /></template>
              Edit
            </SButton>
          </template>

          <SSkeleton v-if="isLoadingStoreInfo" :lines="4" />
          <dl v-else-if="!isEditingStore" class="s-settings__details">
            <div v-for="detail in storeInfoDetails" :key="detail.label" class="s-settings__detail">
              <dt>{{ detail.label }}</dt>
              <dd :class="{ 's-settings__detail-empty': !detail.value }">
                {{ detail.value || 'Not set' }}
              </dd>
            </div>
          </dl>
          <form
            v-else
            id="settings-store-form"
            class="s-settings__grid"
            @submit.prevent="saveStoreInfo"
          >
            <SInput
              v-model="storeInfo.name"
              label="Branch name"
              placeholder="Enter branch name"
              :disabled="!canEditSharedSettings"
            />
            <SInput
              v-model="storeInfo.businessType"
              label="Business type"
              placeholder="For example, perfume shop"
              :disabled="!canEditSharedSettings"
            />
            <SInput
              v-model="storeInfo.email"
              type="email"
              label="Email"
              placeholder="store@example.com"
              autocomplete="email"
              :disabled="!canEditSharedSettings"
            />
            <SInput
              v-model="storeInfo.phone"
              type="tel"
              label="Phone"
              placeholder="Enter phone number"
              autocomplete="tel"
              :disabled="!canEditSharedSettings"
            />
            <div class="s-settings__span">
              <STextarea
                v-model="storeInfo.address"
                label="Address"
                placeholder="Enter store address"
                :rows="2"
                :disabled="!canEditSharedSettings"
              />
            </div>
          </form>

          <template v-if="isEditingStore" #footer>
            <SButton variant="secondary" @click="cancelEditing('store')">Cancel</SButton>
            <SButton variant="primary" type="submit" form="settings-store-form"
              >Save changes</SButton
            >
          </template>
        </SCard>

        <SCard
          v-else-if="activeSettingsTab === 'inventory'"
          title="Inventory"
          description="Stock alerts and defaults for new products."
        >
          <form
            id="settings-inventory-form"
            class="s-settings__rows"
            @submit.prevent="saveInventorySettings"
          >
            <div class="s-settings__row">
              <div class="s-settings__row-text">
                <label class="s-settings__row-label" for="settings-low-stock"
                  >Low stock alert</label
                >
                <p class="s-settings__row-hint">
                  Flag a product when its stock falls below this quantity.
                </p>
              </div>
              <div class="s-settings__control s-settings__control--narrow">
                <SInput
                  id="settings-low-stock"
                  v-model="inventorySettings.lowStockThreshold"
                  type="number"
                  inputmode="numeric"
                  min="1"
                  :disabled="!canEditSharedSettings"
                >
                  <template #suffix>units</template>
                </SInput>
              </div>
            </div>
            <div class="s-settings__row">
              <SCheckbox
                v-model="inventorySettings.autoReorder"
                variant="switch"
                label="Auto-reorder"
                description="Create purchase orders when stock is low."
                :disabled="!canEditSharedSettings"
              />
            </div>
            <div class="s-settings__row">
              <div class="s-settings__row-text">
                <label class="s-settings__row-label" for="settings-default-category"
                  >Default category</label
                >
                <p class="s-settings__row-hint">
                  Used for new products when no category is picked.
                </p>
              </div>
              <div class="s-settings__control">
                <SSelect
                  id="settings-default-category"
                  v-model="inventorySettings.defaultCategory"
                  :options="defaultCategoryOptions"
                  :disabled="!canEditSharedSettings"
                />
              </div>
            </div>
          </form>
          <template v-if="canEditSharedSettings" #footer>
            <SButton variant="primary" type="submit" form="settings-inventory-form"
              >Save inventory settings</SButton
            >
          </template>
        </SCard>

        <StorefrontSettingsPanel
          v-else-if="activeSettingsTab === 'storefront'"
          :can-edit="canEditSettings && userStore.isSuperAdmin"
        />

        <template v-else-if="activeSettingsTab === 'payments'">
          <SCard
            title="Checkout payments"
            description="Payment methods staff can pick on new sales and balance payments."
          >
            <ul class="s-settings__chips" aria-label="Payment methods">
              <li
                v-for="(tender, index) in paymentTenders"
                :key="`${tender}-${index}`"
                class="s-settings__chip"
              >
                {{ tender }}
                <button
                  v-if="canEditSharedSettings"
                  type="button"
                  class="s-settings__chip-remove"
                  :aria-label="`Remove ${tender}`"
                  @click="removePaymentTender(index)"
                >
                  <X :size="14" :stroke-width="2" aria-hidden="true" />
                </button>
              </li>
            </ul>
            <form
              v-if="canEditSharedSettings"
              class="s-settings__add"
              @submit.prevent="addPaymentTender"
            >
              <SInput
                v-model="newPaymentTender"
                label="Add a method"
                placeholder="For example, OPay or Moniepoint"
              />
              <SButton type="submit" variant="secondary" :disabled="!newPaymentTender.trim()">
                <template #leading
                  ><Plus :size="16" :stroke-width="2" aria-hidden="true"
                /></template>
                Add
              </SButton>
            </form>
            <template v-if="canEditSharedSettings" #footer>
              <SButton variant="ghost" @click="resetPaymentTendersToDefault"
                >Reset to defaults</SButton
              >
              <SButton variant="primary" @click="savePaymentSettings">Save payment methods</SButton>
            </template>
          </SCard>
          <PaymentsV2SettingsCard :tenders="paymentTenders" />
        </template>

        <SCard
          v-else-if="activeSettingsTab === 'sales-receipts'"
          title="Sales & receipts"
          description="Receipt numbering and printing."
        >
          <form
            id="settings-receipt-form"
            class="s-settings__rows"
            @submit.prevent="saveReceiptSettings"
          >
            <div class="s-settings__row">
              <div class="s-settings__row-text">
                <label class="s-settings__row-label" for="settings-receipt-prefix"
                  >Receipt prefix</label
                >
                <p class="s-settings__row-hint">
                  Added before every receipt number, for example REC-.
                </p>
              </div>
              <div class="s-settings__control s-settings__control--narrow">
                <SInput
                  id="settings-receipt-prefix"
                  v-model="receiptSettings.prefix"
                  placeholder="REC-"
                  :disabled="!canEditSharedSettings"
                />
              </div>
            </div>
            <div class="s-settings__row">
              <div class="s-settings__row-text">
                <label class="s-settings__row-label" for="settings-receipt-next"
                  >Next receipt number</label
                >
                <p class="s-settings__row-hint">The number the next sale will use.</p>
              </div>
              <div class="s-settings__control s-settings__control--narrow">
                <SInput
                  id="settings-receipt-next"
                  v-model="receiptSettings.nextNumber"
                  type="number"
                  inputmode="numeric"
                  min="1"
                  :disabled="!canEditSharedSettings"
                />
              </div>
            </div>
            <div class="s-settings__row">
              <SCheckbox
                v-model="receiptSettings.autoPrint"
                variant="switch"
                label="Print receipts automatically"
                description="Open the print dialog as soon as a sale is completed."
                :disabled="!canEditSharedSettings"
              />
            </div>
          </form>
          <template v-if="canEditSharedSettings" #footer>
            <SButton variant="primary" type="submit" form="settings-receipt-form"
              >Save receipt settings</SButton
            >
          </template>
        </SCard>

        <SCard
          v-else-if="activeSettingsTab === 'sounds'"
          title="Sounds"
          description="Short chimes that play on this device. Saved on this device only."
        >
          <div class="s-settings__sounds">
            <SCheckbox
              :model-value="signinChimeOn"
              variant="switch"
              label="Sign-in chime"
              description="A soft cue when you finish signing in."
              @update:model-value="onSigninChimeToggle"
            />
            <SCheckbox
              :model-value="saleChimeOn"
              variant="switch"
              label="Completed-sale chime"
              description="A bright “cha-ching” each time a sale is recorded."
              @update:model-value="onSaleChimeToggle"
            />
            <SCheckbox
              :model-value="balanceChimeOn"
              variant="switch"
              label="Balance payment chime"
              description="The same “cha-ching” when a customer pays down an outstanding balance."
              @update:model-value="onBalanceChimeToggle"
            />
            <SCheckbox
              :model-value="refundChimeOn"
              variant="switch"
              label="Refund chime"
              description="A gentle descending tone when a refund goes back, money out."
              @update:model-value="onRefundChimeToggle"
            />
            <SCheckbox
              :model-value="scanChimeOn"
              variant="switch"
              label="Scan beep"
              description="A short beep when an item is scanned or added to the cart."
              @update:model-value="onScanChimeToggle"
            />
            <SCheckbox
              :model-value="notifyChimeOn"
              variant="switch"
              label="Notification ping"
              description="A soft ping when a new notification arrives."
              @update:model-value="onNotifyChimeToggle"
            />
          </div>
        </SCard>

        <SCard
          v-else-if="activeSettingsTab === 'tax'"
          title="Tax & VAT"
          description="Add a Nigerian VAT line to receipts and invoices. Default rate is 7.5%."
        >
          <form id="settings-tax-form" class="s-settings__rows" @submit.prevent="saveTaxSettings">
            <div class="s-settings__row">
              <SCheckbox
                v-model="taxSettings.vatEnabled"
                variant="switch"
                label="Charge VAT on sales"
                description="Show a VAT line on receipts, PDFs and emailed invoices."
                :disabled="!canEditSharedSettings"
              />
            </div>
            <template v-if="taxSettings.vatEnabled">
              <div class="s-settings__row">
                <div class="s-settings__row-text">
                  <label class="s-settings__row-label" for="settings-vat-rate">VAT rate (%)</label>
                  <p class="s-settings__row-hint">Nigeria's standard rate is 7.5%.</p>
                </div>
                <div class="s-settings__control s-settings__control--narrow">
                  <SInput
                    id="settings-vat-rate"
                    v-model="taxSettings.vatRate"
                    type="number"
                    inputmode="decimal"
                    min="0"
                    max="100"
                    step="0.1"
                    :disabled="!canEditSharedSettings"
                  />
                </div>
              </div>
              <div class="s-settings__row">
                <div class="s-settings__row-text">
                  <label class="s-settings__row-label" for="settings-vat-mode"
                    >How VAT applies</label
                  >
                  <p class="s-settings__row-hint">
                    Inclusive keeps your current prices and shows the VAT already inside them.
                    Exclusive adds VAT on top at checkout.
                  </p>
                </div>
                <div class="s-settings__control">
                  <SSelect
                    id="settings-vat-mode"
                    v-model="taxSettings.vatMode"
                    :options="vatModeOptions"
                    :disabled="!canEditSharedSettings"
                  />
                </div>
              </div>
              <div class="s-settings__row">
                <div class="s-settings__row-text">
                  <label class="s-settings__row-label" for="settings-vat-tin"
                    >Tax Identification Number (TIN)</label
                  >
                  <p class="s-settings__row-hint">Printed on the invoice for registered buyers.</p>
                </div>
                <div class="s-settings__control s-settings__control--narrow">
                  <SInput
                    id="settings-vat-tin"
                    v-model="taxSettings.tin"
                    placeholder="e.g. 01234567-0001"
                    :disabled="!canEditSharedSettings"
                  />
                </div>
              </div>
              <div class="s-settings__row">
                <div class="s-settings__row-text">
                  <label class="s-settings__row-label" for="settings-vat-regname"
                    >Registered business name</label
                  >
                  <p class="s-settings__row-hint">
                    Optional. Use when your registered name differs from your store name.
                  </p>
                </div>
                <div class="s-settings__control">
                  <SInput
                    id="settings-vat-regname"
                    v-model="taxSettings.businessRegName"
                    :disabled="!canEditSharedSettings"
                  />
                </div>
              </div>
            </template>
          </form>
          <template v-if="canEditSharedSettings" #footer>
            <SButton variant="primary" type="submit" form="settings-tax-form"
              >Save tax settings</SButton
            >
          </template>
        </SCard>

        <WarrantySettingsCard
          v-else-if="activeSettingsTab === 'warranty'"
          :settings="warrantySettings"
          :policy="warrantyPolicy"
          :category-names="inventoryStore.folders.map((folder) => folder.name)"
          :saving="savingWarranty"
          @save="saveWarranty"
        />

        <LoyaltySettingsCard v-else-if="activeSettingsTab === 'rewards'" />

        <DailySummarySettingsCard v-else-if="activeSettingsTab === 'daily-summary'" />

        <SCard
          v-else-if="activeSettingsTab === 'data-export' && canExportData"
          title="Data export"
          description="Download everything your business has recorded in Storvv, as Excel files in one ZIP."
        >
          <SSelect
            v-if="dataExportBranchOptions.length > 1"
            v-model="dataExportBranch"
            label="Branches"
            :options="dataExportBranchOptions"
            :disabled="dataExporting"
          />
          <ul class="s-settings__exports">
            <li v-for="item in DATA_EXPORT_SUMMARY" :key="item.key">
              <FileSpreadsheet :size="20" :stroke-width="1.75" aria-hidden="true" />
              <div>
                <p class="s-settings__row-label">{{ item.label }}</p>
                <p class="s-settings__row-hint">{{ item.description }}</p>
              </div>
            </li>
          </ul>
          <template #footer>
            <p v-if="dataExportStatus" class="s-settings__status" role="status">
              {{ dataExportStatus }}
            </p>
            <p v-else-if="dataExportFile" class="s-settings__status" role="status">
              Your export is ready.
            </p>
            <SButton v-if="dataExportFile" variant="primary" @click="shareDataExport">
              Save or send file
            </SButton>
            <SButton
              v-else
              variant="primary"
              :loading="dataExporting"
              :disabled="dataExporting"
              @click="handleExportAllStoreData"
            >
              <template #leading
                ><Download :size="16" :stroke-width="2" aria-hidden="true"
              /></template>
              {{ dataExporting ? 'Exporting…' : 'Export everything' }}
            </SButton>
          </template>
        </SCard>
      </div>
    </section>

    <SDialog
      v-model:open="cancelConfirmOpen"
      role="alertdialog"
      title="Cancel auto-renew?"
      :description="cancelConfirmSubtitle"
    >
      <p class="s-settings__dialog-text">
        Paystack will stop charging on your next billing date. You keep
        {{ currentSubscriptionLabel }} until
        {{ cancelGraceEndLabel || 'the end of your current billing period' }}, then your account
        moves to Storvv Micro.
      </p>
      <p v-if="keepsFirstMediumTerms" class="s-settings__dialog-text">
        {{ LEAVING_FIRST_MEDIUM_TERMS }}
      </p>
      <template #footer>
        <SButton variant="secondary" @click="cancelConfirmOpen = false">Keep auto-renew</SButton>
        <SButton variant="danger" @click="proceedCancelSubscription">Cancel auto-renew</SButton>
      </template>
    </SDialog>
  </div>

  <TotpConfirmModal
    v-model="totpModalOpen"
    :title="totpModalTitle"
    :description="totpModalDescription"
    @confirm="confirmTotp"
    @cancel="cancelTotp"
  />
</template>

<script setup lang="ts">
import { ref, reactive, shallowRef, computed, onMounted, watch, nextTick } from 'vue'
import { useRoute } from 'vue-router'
import { useFirebaseAuth } from '~/composables/useFirebaseAuth'
import { useUser } from '~/composables/useUser'
import { useFirestore } from '~/composables/useFirestore'
import { useAuthStore } from '~/stores/auth'
import { useUserStore } from '~/stores/user'
import { useStoresStore } from '~/stores/stores'
import { useInventoryStore } from '~/stores/inventory'
import { useAppToast } from '~/composables/useAppToast'
import StorefrontSettingsPanel from '~/components/dashboard/StorefrontSettingsPanel.vue'
import PaymentsV2SettingsCard from '~/components/payments/PaymentsV2SettingsCard.vue'
import WarrantySettingsCard from '~/components/settings/WarrantySettingsCard.vue'
import LoyaltySettingsCard from '~/components/loyalty/LoyaltySettingsCard.vue'
import DailySummarySettingsCard from '~/components/settings/DailySummarySettingsCard.vue'
import { loyaltyUiFlag } from '~/composables/useLoyalty'
import { Download, FileSpreadsheet, Pencil, Plus, Store, Upload, X } from '~/icons'
import SBadge from '~/components/s/SBadge.vue'
import SButton from '~/components/s/SButton.vue'
import SCard from '~/components/s/SCard.vue'
import SCheckbox from '~/components/s/SCheckbox.vue'
import SDialog from '~/components/s/SDialog.vue'
import SInput from '~/components/s/SInput.vue'
import SPageHeader from '~/components/s/SPageHeader.vue'
import SSelect from '~/components/s/SSelect.vue'
import SSkeleton from '~/components/s/SSkeleton.vue'
import STabs from '~/components/s/STabs.vue'
import STextarea from '~/components/s/STextarea.vue'
import CancelDataPolicyPanel from '~/components/growth/CancelDataPolicyPanel.vue'
import InventoryAuditPanel from '~/components/growth/InventoryAuditPanel.vue'
import ScheduledBackupPanel from '~/components/growth/ScheduledBackupPanel.vue'
import { EMPTY_CELL } from '~/utils/ui-empty'
import { isStorefrontDashboardHidden } from '~/utils/storefront-launch'
import {
  ADD_ON_ELIGIBLE_PLAN,
  formatNairaWhole,
  getLiveSubscriptionAddOns,
  SUBSCRIPTION_ADD_ON_LABELS,
  SUBSCRIPTION_PLANS,
  type SubscriptionAddOnKind,
  type SubscriptionPlan,
  resolveEffectiveSubscriptionPlan,
  normalizeSubscriptionPlan,
  resolvePlanTerms,
} from '~/types/subscription'
import { BILLING_CYCLE_LABELS, type SubscriptionBillingCycle } from '~/types/subscription-billing'
import {
  initializePaystackSubscription,
  type PaystackInitializeFetcher,
} from '~/utils/paystack-upgrade'
import {
  cancelPaystackSubscription,
  type PaystackCancelFetcher,
} from '~/utils/paystack-cancel-subscription'
import { canShowDevPlanSwitcher, getChangeablePaidPlans } from '~/utils/subscription-plan-switcher'
import { isDemoModeActive } from '~/utils/demo-mode'
import {
  playLoginChime,
  playSaleChime,
  playBalanceChime,
  playRefundChime,
  playScanBeep,
  playNotifyPing,
} from '~/utils/chime'
import { useChimeSetting } from '~/composables/useChimeSetting'
import SubscriptionPlanPanel from '~/components/settings/SubscriptionPlanPanel.vue'
import ExperienceModePicker from '~/components/settings/ExperienceModePicker.vue'
import type { BillingHistoryEntry } from '~/server/api/paystack/billing-history.get'
import { getTrialSummary, subscriptionStatusLabel } from '~/utils/subscription-billing-ui'
import { LEAVING_FIRST_MEDIUM_TERMS, planChangeWarning } from '~/utils/plan-change-warning'
import { formatUpgradeSuccessMessage } from '~/utils/subscription-upgrade-unlocks'
import { scrollDashboardToElement } from '~/utils/native-dashboard-scroll'
import type { ExperienceMode } from '~/types/business-experience'
import { normalizeExperienceMode } from '~/types/business-experience'
import { getEffectiveApiBase } from '~/utils/capacitor-api-base'
import { isCapacitorNative } from '~/utils/capacitor-env'
import { webBillingUrl } from '~/utils/web-billing'
import TotpConfirmModal from '~/components/security/TotpConfirmModal.vue'
import { useTotpConfirmModal } from '~/composables/useTotpConfirmModal'
import { resolveTotpForSensitiveAction } from '~/utils/security-api-errors'
import {
  extractUploadFailureMessage,
  isBillingDelinquentMessage,
} from '~/utils/storage-billing-errors'
import { BILLING_BLOCKED_USER_MESSAGE } from '~/utils/cloud-user-messages'
import { isCloudinaryUrl, optimizeCloudinaryLogo } from '~/utils/cloudinary'
import { prepareImageUpload } from '~/utils/image-upload'
import {
  resolveStaffWorkspaceContext,
  applyWorkspaceToSettingsStoreInfo,
  fillSettingsStoreInfoFromStore,
  type StaffWorkspaceContext,
} from '~/composables/useStaffWorkspaceContext'
import { DEFAULT_PAYMENT_TENDERS, normalizePaymentTenderList } from '~/utils/payment-tenders'
import { saveSharedSettingsAsAdmin } from '~/utils/admin-settings-api'
import { mergeStoreInfoIntoDetails } from '~/utils/store-details-merge'
import { clearOwnerWorkspaceContextCache } from '~/utils/owner-workspace-context'
import { getQueryUserId } from '~/composables/useFirestorePaths'
import type { StoreSettings } from '~/composables/useUser'
import { resolveWarrantySettings, type WarrantySettings } from '~/utils/warranty'
import type { SharedSettingsSection } from '~/types/staff-permissions'
import { useStoreDataExport } from '~/composables/useStoreDataExport'
import { DATA_EXPORT_SUMMARY } from '~/utils/data-export-catalog'
import { blobToFile, canShareFiles, downloadBlob, shareFilesNative } from '~/utils/file-share'
import { useProductAnalytics } from '~/composables/useProductAnalytics'
import { useFunnelAnalytics } from '~/composables/useFunnelAnalytics'
import { openChurnSurveyModal } from '~/composables/growth-prompts-state'
import { useBackupPreferences } from '~/composables/useBackupPreferences'
import { useSensitiveAction } from '~/composables/useSensitiveAction'
import { NAIRA_PRICES } from '~/composables/useMarketingPricing'
type AccountLogoUploadResult = { url: string; path: string }

definePageMeta({
  layout: 'dashboard',
})

useHead({
  title: 'Settings - Storvv',
})

const { dashPath } = useDashboardPaths()

// Store information
const storeInfo = reactive({
  name: '',
  businessType: '',
  email: '',
  phone: '',
  address: '',
})

const backupStoreInfo = reactive({ ...storeInfo })
const isEditingStore = ref(false)
const isLoadingStoreInfo = ref(true)
const storeInfoDetails = computed(() =>
  [
    { label: 'Branch name', value: storeInfo.name },
    { label: 'Business type', value: storeInfo.businessType },
    { label: 'Email', value: storeInfo.email },
    { label: 'Phone', value: storeInfo.phone },
    { label: 'Address', value: storeInfo.address },
  ].map((detail) => ({ ...detail, value: String(detail.value ?? '').trim() }))
)

// Get user data and load store info
const { currentUser } = useFirebaseAuth()
const { getUserDocument, updateStoreDetails, updateUserDocument } = useUser()
const userStore = useUserStore()
const storesStore = useStoresStore()
const authStore = useAuthStore()
const { authFetch, getAuthHeaders } = useAuthenticatedFetch()
const inventoryStore = useInventoryStore()
const toast = useAppToast()

const {
  exporting: dataExporting,
  exportStatus: dataExportStatus,
  exportAllData,
} = useStoreDataExport()

/** `''` is every branch. Admins export their own branch only. */
const dataExportBranch = ref('')
const dataExportBranchOptions = computed(() => {
  if (!userStore.isSuperAdmin || storesStore.stores.length < 2) return []
  return [
    { value: '', label: 'All branches' },
    ...storesStore.stores.map((store) => ({ value: store.id, label: store.name })),
  ]
})
/** On phones the share sheet only opens from a tap, so the finished file waits for one. */
const dataExportFile = shallowRef<File | null>(null)
watch(dataExportBranch, () => (dataExportFile.value = null))

const { confirm: confirmSensitive } = useSensitiveAction()

async function handleExportAllStoreData() {
  if (!(await confirmSensitive('export-data'))) return
  try {
    const everyBranch = userStore.isSuperAdmin && !dataExportBranch.value
    const branchIds = everyBranch
      ? storesStore.stores.map((store) => store.id)
      : [dataExportBranch.value || storesStore.currentStoreId || '']
    const result = await exportAllData(branchIds)
    const file = blobToFile(result.blob, result.filename)
    if (isCapacitorNative() && canShareFiles([file])) {
      dataExportFile.value = file
    } else {
      downloadBlob(result.blob, result.filename)
      toast.success(
        `Exported ${result.records.toLocaleString()} records from ${result.branches} ${
          result.branches === 1 ? 'branch' : 'branches'
        }.`
      )
      if (everyBranch) await markBackupExported()
    }
  } catch (error: unknown) {
    toast.error(error instanceof Error ? error.message : 'Export failed')
  }
}

async function shareDataExport() {
  if (!dataExportFile.value) return
  try {
    await shareFilesNative({ files: [dataExportFile.value], title: 'Storvv data export' })
  } catch (error: unknown) {
    // Closing the share sheet is not a failure; the file stays ready for another try.
    if ((error as { name?: string })?.name !== 'AbortError') {
      toast.error('Could not open the share sheet. Try again.')
    }
    return
  }
  dataExportFile.value = null
  if (userStore.isSuperAdmin && !dataExportBranch.value) await markBackupExported()
}

const { loadPricing, formatUpgradePrice, formatPlanPrice, getAddOnAmountKobo, pricingLoading } =
  useSubscriptionPlanPricing()
const { syncSubscriptionStatus } = useSubscriptionBillingUi()
const route = useRoute()

// Check if user is super admin (only super admins can edit settings)
const canEditSettings = computed(() => {
  return userStore.isSuperAdmin
})

const { isAdmin, hasAdminGrant } = usePermissions()
/** Business details, inventory, receipt and checkout settings: owner, or admin with the extra. */
const canEditSharedSettings = computed(
  () => userStore.isSuperAdmin || (isAdmin.value && hasAdminGrant('storeSettings'))
)
/** Admins save through the server; the owner's own saves are unchanged. */
const savesAsAdmin = computed(() => !userStore.isSuperAdmin && canEditSharedSettings.value)
const canExportData = computed(
  () => !isStaff.value || (isAdmin.value && hasAdminGrant('dataExport'))
)
const showBranchDetails = computed(() => isStaff.value && !canEditSharedSettings.value)

async function saveSharedSection(
  section: SharedSettingsSection,
  values: Record<string, unknown>
): Promise<boolean> {
  const ownerUserId = await getQueryUserId()
  const storeId = storesStore.currentStoreId
  if (!ownerUserId || !storeId) {
    toast.error('Unable to determine your workspace. Please try again.')
    return false
  }
  try {
    await saveSharedSettingsAsAdmin({ ownerUserId, storeId }, section, values)
    clearOwnerWorkspaceContextCache()
    toast.success('Settings saved successfully!')
    return true
  } catch (error: unknown) {
    toast.error(error instanceof Error ? error.message : 'Failed to save settings.')
    return false
  }
}

// Subscription
const currentSubscription = computed<SubscriptionPlan>(() => {
  return resolveEffectiveSubscriptionPlan(userStore.userData)
})
const currentSubscriptionLabel = computed(() => {
  return SUBSCRIPTION_PLANS.find((p) => p.id === currentSubscription.value)?.name || 'Storvv Micro'
})

/** Stored plan (not grace-effective), used for Paystack change-plan targets. */
const storedSubscriptionPlan = computed(() =>
  normalizeSubscriptionPlan(userStore.userData?.subscription)
)

const changePlanOptions = computed(() => getChangeablePaidPlans(storedSubscriptionPlan.value))

const billingHistory = ref<BillingHistoryEntry[]>([])
const cancelConfirmOpen = ref(false)
const isSavingExperienceMode = ref(false)
const selectedExperienceMode = ref<ExperienceMode>(
  normalizeExperienceMode(userStore.userData?.storeDetails?.experienceMode)
)

watch(
  () => userStore.userData?.storeDetails?.experienceMode,
  (mode) => {
    selectedExperienceMode.value = normalizeExperienceMode(mode)
  }
)

const trialSummary = computed(() => getTrialSummary(userStore.userData))

const currentBillingCycleLabel = computed(() => {
  if (trialSummary.value) return null
  const cycle = userStore.userData?.subscriptionBillingCycle
  return cycle ? BILLING_CYCLE_LABELS[cycle] : null
})

const currentPlanPriceLabel = computed(() => {
  if (trialSummary.value) return null
  const cycle = userStore.userData?.subscriptionBillingCycle || 'monthly'
  return formatPlanPrice(currentSubscription.value, cycle)
})

const subscriptionStatusBadgeLabel = computed(() =>
  trialSummary.value
    ? 'Free trial'
    : subscriptionStatusLabel(
        userStore.userData?.subscriptionStatus,
        normalizeSubscriptionPlan(userStore.userData?.subscription),
        resolveEffectiveSubscriptionPlan(userStore.userData)
      )
)

const subscriptionStatusTone = computed(() => {
  const status = userStore.userData?.subscriptionStatus
  if (status === 'past_due' || userStore.userData?.subscriptionPaymentIssue) return 'error'
  if (status === 'canceled') return 'warning'
  if (currentSubscription.value === 'storvv_micro') return 'neutral'
  return 'success'
})

const upgradePricePreview = computed(() => {
  if (!selectedUpgradePlan.value) return null
  return formatUpgradePrice(selectedUpgradePlan.value, selectedBillingCycle.value)
})

const cancelGraceEndLabel = computed(() => {
  const iso = userStore.userData?.subscriptionCurrentPeriodEnd
  if (!iso) return null
  const date = new Date(iso)
  if (!Number.isFinite(date.getTime())) return null
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
})

const cancelConfirmSubtitle = computed(() =>
  cancelGraceEndLabel.value
    ? `Access continues until ${cancelGraceEndLabel.value}`
    : 'Your paid period will remain active until it ends'
)

const selectedUpgradePlan = ref<SubscriptionPlan | ''>('')
const selectedBillingCycle = ref<SubscriptionBillingCycle>('monthly')
const isUpgradingSubscription = ref(false)
const isQaSwitchingPlan = ref(false)

const showQaPlanSwitcher = computed(() =>
  canShowDevPlanSwitcher({
    isDemo: isDemoModeActive(),
  })
)

watch(
  changePlanOptions,
  (options) => {
    if (options.length === 0) {
      selectedUpgradePlan.value = ''
      return
    }
    const selectionStillValid = options.some((plan) => plan.id === selectedUpgradePlan.value)
    if (!selectedUpgradePlan.value || !selectionStillValid) {
      selectedUpgradePlan.value = options[0].id
    }
  },
  { immediate: true }
)

const subscriptionRenewalLabel = computed(() => {
  const status = userStore.userData?.subscriptionStatus
  const cycle = userStore.userData?.subscriptionBillingCycle
  const periodEnd = userStore.userData?.subscriptionCurrentPeriodEnd
  if (userStore.userData?.subscriptionPaymentIssue) {
    return "We received a payment we couldn't match to your plan. Our team has been alerted and will sort it out."
  }
  if (!cycle || currentSubscription.value === 'storvv_micro' || trialSummary.value) return null

  const cycleLabel = BILLING_CYCLE_LABELS[cycle].toLowerCase()
  if (status === 'past_due') {
    return 'Last renewal failed. Update your card or switch plan below.'
  }
  if (status === 'canceled') {
    if (periodEnd) {
      const formatted = new Date(periodEnd).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
      return `Auto-renew off · access until ${formatted}`
    }
    return 'Auto-renew off · pick a plan below to subscribe again'
  }
  if (periodEnd) {
    const formatted = new Date(periodEnd).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    })
    return `Next charge · ${formatted}`
  }
  if (status === 'active') {
    return `Renews ${cycleLabel}`
  }
  return null
})

const canCancelSubscription = computed(() => {
  if (!canEditSettings.value) return false
  if (currentSubscription.value === 'storvv_micro' || trialSummary.value) return false
  return userStore.userData?.subscriptionStatus !== 'canceled'
})

const isCancelingSubscription = ref(false)
const totpModalTitle = ref('Confirm upgrade')
const totpModalDescription = ref('Enter your authenticator code to start the subscription upgrade.')
const {
  open: totpModalOpen,
  prompt: promptTotp,
  confirm: confirmTotp,
  cancel: cancelTotp,
} = useTotpConfirmModal()

const { trackEvent } = useProductAnalytics()
const { recordMilestone } = useFunnelAnalytics()
const { markBackupExported } = useBackupPreferences()

const billingOnWebUrl = computed(() =>
  import.meta.client && isCapacitorNative()
    ? webBillingUrl(String(useRuntimeConfig().public.appOrigin || ''))
    : null
)

function openWebBilling() {
  if (billingOnWebUrl.value) window.open(billingOnWebUrl.value, '_blank', 'noopener,noreferrer')
}

const handleUpgradeSubscription = async () => {
  if (billingOnWebUrl.value) return openWebBilling()
  if (!canEditSettings.value) {
    toast.error('Only super admins can change subscription')
    return
  }
  if (!currentUser.value) {
    toast.error('You must be signed in to change your plan')
    return
  }
  if (!selectedUpgradePlan.value) return

  const direction =
    changePlanOptions.value.find((p) => p.id === selectedUpgradePlan.value)?.direction || 'upgrade'

  trackEvent('upgrade_started', {
    plan: selectedUpgradePlan.value,
    billing_cycle: selectedBillingCycle.value,
    direction,
  })

  totpModalTitle.value = direction === 'downgrade' ? 'Confirm downgrade' : 'Confirm plan change'
  totpModalDescription.value =
    direction === 'downgrade'
      ? 'Enter your authenticator code to switch to a lower paid plan via Paystack.'
      : 'Enter your authenticator code to start the subscription checkout.'
  isUpgradingSubscription.value = true
  try {
    const totpCode = await resolveTotpForSensitiveAction(promptTotp)
    const headers = await getAuthHeaders()
    const result = await initializePaystackSubscription(
      {
        planId: selectedUpgradePlan.value,
        email: currentUser.value.email || '',
        userId: currentUser.value.uid,
        billingCycle: selectedBillingCycle.value,
        totpCode,
      },
      $fetch as PaystackInitializeFetcher,
      getEffectiveApiBase() || undefined,
      headers
    )
    if (result.ok) {
      window.location.href = result.authorizationUrl
      return
    }
    toast.error(result.message)
  } finally {
    isUpgradingSubscription.value = false
  }
}

async function handleQaSetPlan(planId: SubscriptionPlan) {
  if (!showQaPlanSwitcher.value || !canEditSettings.value) return
  isQaSwitchingPlan.value = true
  try {
    if (isDemoModeActive()) {
      const { applyDemoSubscriptionPlan } = await import('~/utils/demo-bridge')
      applyDemoSubscriptionPlan(planId)
      await storesStore.applyPlanToCurrentStoreSelection()
      toast.success(`Demo plan set to ${SUBSCRIPTION_PLANS.find((p) => p.id === planId)?.name}`)
      return
    }

    const headers = await getAuthHeaders()
    await $fetch('/api/dev/set-subscription', {
      method: 'POST',
      headers,
      body: { planId, billingCycle: selectedBillingCycle.value || 'monthly' },
      baseURL: getEffectiveApiBase() || undefined,
    })
    if (currentUser.value) {
      await userStore.fetchUserData(currentUser.value.uid)
    }
    await storesStore.applyPlanToCurrentStoreSelection()
    toast.success(`Plan set to ${SUBSCRIPTION_PLANS.find((p) => p.id === planId)?.name}`)
  } catch (err: unknown) {
    const e = err as { data?: { message?: string }; message?: string }
    toast.error(e?.data?.message || e?.message || 'Could not switch plan')
  } finally {
    isQaSwitchingPlan.value = false
  }
}

const addOnBusy = ref<string | null>(null)

const addOnsAvailable = computed(
  () =>
    canEditSettings.value &&
    currentSubscription.value === ADD_ON_ELIGIBLE_PLAN &&
    !trialSummary.value
)

const addOnPriceLabels = computed(() => ({
  store: formatNairaWhole(getAddOnAmountKobo('store') / 100),
  staff: formatNairaWhole(getAddOnAmountKobo('staff') / 100),
}))

/** On Medium since before it became one store, so they keep two stores and transfers. */
const keepsFirstMediumTerms = computed(
  () =>
    resolveEffectiveSubscriptionPlan(userStore.userData) === 'storvv_medium' &&
    resolvePlanTerms(userStore.userData) === 'first'
)

const selectedPlanWarning = computed(() =>
  planChangeWarning({
    nextPlan: selectedUpgradePlan.value,
    stores: storesStore.stores,
    keepsFirstMediumTerms: keepsFirstMediumTerms.value,
  })
)

/** Monthly price of each plan for the comparison, from the amounts Paystack charges. */
const comparePlanPrices = computed(() => {
  const out: Partial<Record<SubscriptionPlan, string>> = { storvv_micro: 'Free' }
  for (const plan of ['storvv_medium', 'storvv_enterprise'] as const) {
    // The demo and a slow pricing call fall back to the published Nigerian price.
    const published = NAIRA_PRICES[plan === 'storvv_medium' ? 'medium' : 'enterprise']
    out[plan] = formatPlanPrice(plan, 'monthly') ?? `${formatNairaWhole(published.monthly)} / month`
  }
  return out
})

const addOnStoreOptions = computed(() =>
  storesStore.stores.map((store) => ({ value: store.id, label: store.name || 'Unnamed store' }))
)

const addOnRows = computed(() =>
  getLiveSubscriptionAddOns(userStore.userData?.subscriptionAddOns).map((addOn) => {
    const storeName = addOn.storeId ? storesStore.getStoreById(addOn.storeId)?.name : null
    const label =
      addOn.kind === 'staff'
        ? `Staff seat · ${storeName || 'Removed store'}`
        : SUBSCRIPTION_ADD_ON_LABELS.store
    let detail = `${addOnPriceLabels.value[addOn.kind]} / month · renews monthly`
    if (addOn.status === 'past_due') detail = 'Payment failed · Paystack will retry your card'
    if (addOn.status === 'canceled' && addOn.endsAt) {
      detail = `Removed · available until ${new Date(addOn.endsAt).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })}`
    }
    return { id: addOn.id, label, detail, canCancel: addOn.status !== 'canceled' }
  })
)

function apiErrorMessage(err: unknown, fallback: string): string {
  const e = err as { data?: { message?: string }; message?: string }
  return e?.data?.message || e?.message || fallback
}

async function handleBuyAddOn(kind: SubscriptionAddOnKind, storeId?: string) {
  if (billingOnWebUrl.value) return openWebBilling()
  if (!addOnsAvailable.value || !currentUser.value) return
  totpModalTitle.value = kind === 'store' ? 'Add a store' : 'Add a staff seat'
  totpModalDescription.value = `Enter your authenticator code to continue to Paystack. ${addOnPriceLabels.value[kind]} / month, billed separately from your plan.`
  addOnBusy.value = kind
  try {
    const totpCode = await resolveTotpForSensitiveAction(promptTotp)
    const headers = await getAuthHeaders()
    const result = await $fetch<{ authorization_url?: string }>('/api/paystack/addons/initialize', {
      method: 'POST',
      headers,
      body: { kind, storeId, totpCode },
      baseURL: getEffectiveApiBase() || undefined,
    })
    if (result.authorization_url) {
      trackEvent('addon_checkout_started', { kind })
      window.location.href = result.authorization_url
      return
    }
    toast.error('Could not start checkout')
  } catch (err: unknown) {
    toast.error(apiErrorMessage(err, 'Could not start checkout'))
  } finally {
    addOnBusy.value = null
  }
}

async function handleCancelAddOn(addOnId: string) {
  if (!canEditSettings.value || !currentUser.value) return
  totpModalTitle.value = 'Remove add-on'
  totpModalDescription.value =
    'Enter your authenticator code to stop this add-on. It stays available until the end of the month you paid for.'
  addOnBusy.value = addOnId
  try {
    const totpCode = await resolveTotpForSensitiveAction(promptTotp)
    const headers = await getAuthHeaders()
    const result = await $fetch<{ endsAt?: string | null }>('/api/paystack/addons/cancel', {
      method: 'POST',
      headers,
      body: { addOnId, totpCode },
      baseURL: getEffectiveApiBase() || undefined,
    })
    await userStore.fetchUserData(currentUser.value.uid)
    toast.success(
      result.endsAt
        ? `Add-on removed. You can keep using it until ${new Date(result.endsAt).toLocaleDateString(
            undefined,
            { month: 'short', day: 'numeric' }
          )}.`
        : 'Add-on removed.'
    )
  } catch (err: unknown) {
    toast.error(apiErrorMessage(err, 'Could not remove add-on'))
  } finally {
    addOnBusy.value = null
  }
}

async function loadBillingHistory() {
  if (!canEditSettings.value) return
  try {
    const data = (await authFetch('/api/paystack/billing-history')) as {
      entries?: BillingHistoryEntry[]
    }
    billingHistory.value = data.entries || []
  } catch {
    billingHistory.value = []
  }
}

function openCancelConfirm() {
  if (!canCancelSubscription.value) return
  cancelConfirmOpen.value = true
}

async function proceedCancelSubscription() {
  cancelConfirmOpen.value = false
  await handleCancelSubscription()
}

async function onExperienceModeChange(mode: ExperienceMode) {
  if (!currentUser.value || !canEditSettings.value) return
  if (mode === selectedExperienceMode.value) return

  isSavingExperienceMode.value = true
  try {
    const targetUserId = await getTargetUserId()
    if (!targetUserId) return
    const userData = await getUserDocument(targetUserId)
    const currentStoreDetails = userData?.storeDetails
    if (!currentStoreDetails?.storeName) {
      toast.error('Store details are missing. Complete store setup first.')
      selectedExperienceMode.value = normalizeExperienceMode(currentStoreDetails?.experienceMode)
      return
    }

    await updateUserDocument(targetUserId, {
      storeDetails: {
        ...currentStoreDetails,
        experienceMode: mode,
        onboardingExperienceChosen: true,
      },
    })
    selectedExperienceMode.value = mode
    await userStore.fetchUserData(currentUser.value.uid)
    toast.success(mode === 'solo' ? 'Switched to simple workspace' : 'Switched to full workspace')
  } catch (error: unknown) {
    toast.error(error instanceof Error ? error.message : 'Could not update workspace style')
    selectedExperienceMode.value = normalizeExperienceMode(
      userStore.userData?.storeDetails?.experienceMode
    )
  } finally {
    isSavingExperienceMode.value = false
  }
}

const handleCancelSubscription = async () => {
  if (!canCancelSubscription.value) return
  if (!currentUser.value) {
    toast.error('You must be signed in to cancel')
    return
  }

  totpModalTitle.value = 'Cancel auto-renew'
  totpModalDescription.value =
    'Enter your authenticator code to stop future Paystack charges. Your current plan stays active until the billing period ends.'

  isCancelingSubscription.value = true
  try {
    const totpCode = await resolveTotpForSensitiveAction(promptTotp)
    if (!totpCode) return

    const headers = await getAuthHeaders()
    const result = await cancelPaystackSubscription(
      { totpCode },
      $fetch as PaystackCancelFetcher,
      getEffectiveApiBase() || undefined,
      headers
    )

    if (!result.ok) {
      toast.error(result.message)
      return
    }

    await userStore.fetchUserData(currentUser.value.uid)

    if (result.subscriptionCurrentPeriodEnd) {
      const formatted = new Date(result.subscriptionCurrentPeriodEnd).toLocaleDateString(
        undefined,
        { month: 'short', day: 'numeric', year: 'numeric' }
      )
      toast.success(`Auto-renew canceled. Your plan stays active until ${formatted}.`)
    } else {
      toast.success('Auto-renew canceled.')
    }

    await recordMilestone('subscriptionCanceledAt', {
      plan: currentSubscription.value,
      grace_end: result.subscriptionCurrentPeriodEnd,
    })
    openChurnSurveyModal()
  } finally {
    isCancelingSubscription.value = false
  }
}

const isStaff = computed(() => userStore.userData?.role === 'staff')

const { enabled: signinChimeOn, setEnabled: setSigninChime } = useChimeSetting('signin')
const { enabled: saleChimeOn, setEnabled: setSaleChime } = useChimeSetting('sale')
const { enabled: balanceChimeOn, setEnabled: setBalanceChime } = useChimeSetting('balance')
const { enabled: refundChimeOn, setEnabled: setRefundChime } = useChimeSetting('refund')
const { enabled: scanChimeOn, setEnabled: setScanChime } = useChimeSetting('scan')
const { enabled: notifyChimeOn, setEnabled: setNotifyChime } = useChimeSetting('notify')
function onSigninChimeToggle(value: boolean) {
  setSigninChime(value)
  // Play a sample so turning it on is immediately audible.
  if (value) playLoginChime()
}
function onSaleChimeToggle(value: boolean) {
  setSaleChime(value)
  if (value) playSaleChime()
}
function onBalanceChimeToggle(value: boolean) {
  setBalanceChime(value)
  if (value) playBalanceChime()
}
function onRefundChimeToggle(value: boolean) {
  setRefundChime(value)
  if (value) playRefundChime()
}
function onScanChimeToggle(value: boolean) {
  setScanChime(value)
  if (value) playScanBeep()
}
function onNotifyChimeToggle(value: boolean) {
  setNotifyChime(value)
  if (value) playNotifyPing()
}

const settingsTabs = computed(() => {
  const tabs: Array<{ value: string; label: string }> = []
  if (userStore.isSuperAdmin) tabs.push({ value: 'account', label: 'Account & workspace' })
  if (isStaff.value) tabs.push({ value: 'assignment', label: 'Your assignment' })
  tabs.push({
    value: 'store-info',
    label: showBranchDetails.value ? 'Branch details' : 'Store information',
  })
  tabs.push({ value: 'inventory', label: 'Inventory' })
  if (userStore.isSuperAdmin && !isStorefrontDashboardHidden()) {
    tabs.push({ value: 'storefront', label: 'Storefront' })
  }
  tabs.push({ value: 'payments', label: 'Checkout payments' })
  tabs.push({ value: 'sales-receipts', label: 'Sales & receipts' })
  tabs.push({ value: 'sounds', label: 'Sounds' })
  if (canEditSharedSettings.value) {
    tabs.push({ value: 'warranty', label: 'Warranty' })
    tabs.push({ value: 'tax', label: 'Tax & VAT' })
  }
  if (userStore.isSuperAdmin && loyaltyUiFlag()) {
    tabs.push({ value: 'rewards', label: 'Customer rewards' })
  }
  if (userStore.isSuperAdmin) tabs.push({ value: 'daily-summary', label: 'Daily summary' })
  if (canExportData.value) tabs.push({ value: 'data-export', label: 'Data export' })
  return tabs
})

const activeSettingsTab = ref(settingsTabs.value[0]?.value ?? 'account')
// Role/plan data (userStore.isSuperAdmin, isStaff) can still be loading when this component is
// set up, so the very first computed tab list may be missing "Account & workspace"/"Your
// assignment". keep snapping to the first tab until the user actually picks one themselves,
// not just until the current value happens to still be valid.
let hasPickedSettingsTab = false

watch(
  settingsTabs,
  (tabs) => {
    if (!hasPickedSettingsTab || !tabs.some((tab) => tab.value === activeSettingsTab.value)) {
      activeSettingsTab.value = tabs[0]?.value ?? 'account'
    }
  },
  { immediate: true }
)

function onSettingsTabChange(value: string) {
  hasPickedSettingsTab = true
  activeSettingsTab.value = value
}

const staffWorkspace = ref<StaffWorkspaceContext>({
  staff: null,
  store: null,
  storeName: '',
  storeEmail: '',
  storePhone: '',
  storeAddress: '',
  businessType: '',
  departmentName: '',
  departmentId: '',
  staffRole: '',
  position: '',
})

const accountLogoInput = ref<HTMLInputElement | null>(null)
const isUploadingAccountLogo = ref(false)

const accountLogoUrl = computed(() => userStore.userData?.storeLogoUrl || '')
const displayAccountLogoSrc = computed(() => optimizeCloudinaryLogo(accountLogoUrl.value))

function isFirebaseStorageUnknown(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code: string }).code === 'storage/unknown'
  )
}

/**
 * When Cloudinary env is set, upload there (no Firebase Storage / billing required for logos).
 * Otherwise: Firebase client → server Admin fallback.
 */
async function uploadAccountLogoWithFallback(
  file: File,
  userId: string
): Promise<{ url: string; path: string }> {
  const cloudinary = useCloudinary()
  if (cloudinary.isConfigured.value) {
    const { url } = await cloudinary.uploadImage(file)
    if (import.meta.dev) console.info('[Account logo] Uploaded via Cloudinary')
    return { url, path: '' }
  }

  const { uploadImage } = useFirebaseStorage()
  try {
    return await uploadImage(file, userId, { folder: 'account-logo' })
  } catch (err) {
    if (!isFirebaseStorageUnknown(err)) throw err
    if (import.meta.dev) {
      console.warn('[Account logo] Browser Storage upload failed; retrying via server…', err)
    }
    const body = new FormData()
    body.append('file', file)
    try {
      return await authFetch<AccountLogoUploadResult>('/api/storage/upload-account-logo', {
        method: 'POST',
        body,
      })
    } catch (apiErr: unknown) {
      const serverHint = extractUploadFailureMessage(apiErr)
      if (isBillingDelinquentMessage(serverHint)) {
        throw new Error(BILLING_BLOCKED_USER_MESSAGE)
      }
      throw new Error(
        `Could not complete upload (${serverHint}). Please try again or contact Storvv support if this continues.`
      )
    }
  }
}

const handleAccountLogoUpload = async (event: Event) => {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file || !authStore.currentUser || !userStore.isSuperAdmin) return

  isUploadingAccountLogo.value = true
  input.value = ''

  try {
    const userId = authStore.currentUser.uid
    const logo = await prepareImageUpload(file, { maxEdge: 512, name: 'logo' })
    const { url } = await uploadAccountLogoWithFallback(logo, userId)

    await updateUserDocument(userId, { storeLogoUrl: url })
    userStore.$patch((state) => {
      if (state.userData) state.userData = { ...state.userData, storeLogoUrl: url }
    })
    await storesStore.updateAllStoresLogo(url)
    toast.success('Company logo updated for all stores')
  } catch (err: unknown) {
    if (import.meta.dev) console.error('[Company logo upload]', err)
    const { getFirebaseStorageErrorMessage } = useFirebaseStorage()
    const msg = err instanceof Error ? err.message : getFirebaseStorageErrorMessage(err)
    toast.error(msg)
  } finally {
    isUploadingAccountLogo.value = false
  }
}

const removeAccountLogo = async () => {
  if (!authStore.currentUser || !userStore.isSuperAdmin) return

  const currentLogoUrl = accountLogoUrl.value
  try {
    if (currentLogoUrl && !isCloudinaryUrl(currentLogoUrl)) {
      const { deleteImageByUrl } = useFirebaseStorage()
      await deleteImageByUrl(currentLogoUrl)
    }
    await updateUserDocument(authStore.currentUser!.uid, { storeLogoUrl: '' })
    userStore.$patch((state) => {
      if (state.userData) state.userData = { ...state.userData, storeLogoUrl: '' }
    })
    await storesStore.updateAllStoresLogo('')
    toast.success('Company logo removed from all stores')
  } catch (err: unknown) {
    const { getFirebaseStorageErrorMessage } = useFirebaseStorage()
    toast.error(getFirebaseStorageErrorMessage(err))
  }
}

// Inventory settings
const inventorySettings = reactive({
  lowStockThreshold: 10,
  autoReorder: false,
  defaultCategory: 'general',
})

const defaultCategoryOptions = [
  { value: 'general', label: 'General' },
  { value: 'electronics', label: 'Electronics' },
  { value: 'clothing', label: 'Clothing' },
  { value: 'food', label: 'Food & Beverages' },
  { value: 'office', label: 'Office Supplies' },
]

// Receipt settings
const receiptSettings = reactive({
  prefix: 'REC-',
  nextNumber: 1001,
  autoPrint: false,
})

/** Operations tools that can be switched off per store (default on). */
const operationsSettings = reactive({
  cashUp: true,
  stocktake: true,
  debtors: true,
})
const isSavingOperations = ref(false)

// Tax / VAT settings (Nigerian output VAT, default 7.5%)
const taxSettings = reactive({
  vatEnabled: false,
  vatRate: 7.5,
  vatMode: 'inclusive' as 'inclusive' | 'exclusive',
  tin: '',
  businessRegName: '',
})

const vatModeOptions = [
  { value: 'inclusive', label: 'Prices include VAT (extract from total)' },
  { value: 'exclusive', label: 'Add VAT on top of prices' },
]

function hydrateTaxSettings(raw: unknown) {
  if (!raw || typeof raw !== 'object') return
  const tax = raw as {
    vatEnabled?: boolean
    vatRate?: number
    vatMode?: string
    tin?: string
    businessRegName?: string
  }
  taxSettings.vatEnabled = tax.vatEnabled === true
  taxSettings.vatRate = typeof tax.vatRate === 'number' ? tax.vatRate : 7.5
  taxSettings.vatMode = tax.vatMode === 'exclusive' ? 'exclusive' : 'inclusive'
  taxSettings.tin = tax.tin ?? ''
  taxSettings.businessRegName = tax.businessRegName ?? ''
}

const warrantySettings = ref<WarrantySettings>(resolveWarrantySettings(null))
const warrantyPolicy = ref('')
const savingWarranty = ref(false)

function hydrateWarranty(settings: StoreSettings | undefined) {
  warrantySettings.value = resolveWarrantySettings(settings?.warranty)
  warrantyPolicy.value = settings?.receipt?.warrantyPolicy ?? ''
}

async function saveWarranty(settings: WarrantySettings, policy: string) {
  if (!canEditSharedSettings.value || savingWarranty.value) return
  savingWarranty.value = true
  try {
    const saved = savesAsAdmin.value
      ? await saveSharedSection('warranty', { ...settings, warrantyPolicy: policy })
      : await updateStoreSettings({ warranty: settings, receipt: { warrantyPolicy: policy } })
    if (!saved) return
    warrantySettings.value = settings
    warrantyPolicy.value = policy
  } finally {
    savingWarranty.value = false
  }
}

watch(
  activeSettingsTab,
  (tab) => {
    if (tab === 'warranty' && inventoryStore.folders.length === 0) void inventoryStore.fetchFolders()
  },
  { immediate: true }
)

const paymentTenders = ref<string[]>([...DEFAULT_PAYMENT_TENDERS])
const newPaymentTender = ref('')

function addPaymentTender() {
  const label = newPaymentTender.value.trim()
  if (!label) return
  if (!paymentTenders.value.some((t) => t.toLowerCase() === label.toLowerCase())) {
    paymentTenders.value.push(label)
  }
  newPaymentTender.value = ''
}

function removePaymentTender(index: number) {
  paymentTenders.value.splice(index, 1)
}

function resetPaymentTendersToDefault() {
  paymentTenders.value = [...DEFAULT_PAYMENT_TENDERS]
}

// Helper function to get the correct user ID (super admin UID if staff)
const getTargetUserId = async (): Promise<string | null> => {
  if (!currentUser.value) return null

  // Fetch user data if not loaded
  if (!userStore.userData) {
    await userStore.fetchUserData(currentUser.value.uid)
  }

  return (await getQueryUserId()) ?? currentUser.value.uid
}

async function loadSettingsFromFirestore() {
  if (!currentUser.value) {
    isLoadingStoreInfo.value = false
    return
  }
  isLoadingStoreInfo.value = true
  try {
    const { isDemoModeActive } = await import('~/utils/demo-mode')
    if (isDemoModeActive()) {
      await userStore.fetchUserData(currentUser.value.uid)
      await storesStore.fetchStores()
      await storesStore.initializeCurrentStore()
      const userData = userStore.userData
      if (userData?.storeDetails) {
        storeInfo.name = userData.storeDetails.storeName || storeInfo.name
        storeInfo.email = userData.storeDetails.storeEmail || storeInfo.email
        storeInfo.phone = userData.storeDetails.storePhone || storeInfo.phone
        storeInfo.address = userData.storeDetails.storeAddress || storeInfo.address
        storeInfo.businessType = userData.storeDetails.storeDescription || storeInfo.businessType
        const settings = userData.storeDetails.settings
        if (settings?.inventory) {
          inventorySettings.lowStockThreshold =
            settings.inventory.lowStockThreshold ?? inventorySettings.lowStockThreshold
          inventorySettings.autoReorder =
            settings.inventory.autoReorder ?? inventorySettings.autoReorder
          inventorySettings.defaultCategory =
            settings.inventory.defaultCategory || inventorySettings.defaultCategory
        }
        if (settings?.receipt) {
          receiptSettings.prefix = settings.receipt.prefix || receiptSettings.prefix
          receiptSettings.nextNumber = settings.receipt.nextNumber ?? receiptSettings.nextNumber
          receiptSettings.autoPrint = settings.receipt.autoPrint ?? receiptSettings.autoPrint
        }
        if (settings?.operations) {
          operationsSettings.cashUp = settings.operations.cashUp ?? operationsSettings.cashUp
          operationsSettings.stocktake =
            settings.operations.stocktake ?? operationsSettings.stocktake
          operationsSettings.debtors = settings.operations.debtors ?? operationsSettings.debtors
        }
        if (settings?.payment?.paymentMethods) {
          paymentTenders.value = normalizePaymentTenderList(settings.payment.paymentMethods)
        }
        hydrateTaxSettings((settings as { tax?: unknown } | undefined)?.tax)
        hydrateWarranty(settings)
        Object.assign(backupStoreInfo, { ...storeInfo })
      }
      return
    }
    if (!userStore.userData) {
      await userStore.fetchUserData(currentUser.value.uid)
    }
    if (userStore.userData?.subscriptionBillingCycle) {
      selectedBillingCycle.value = userStore.userData.subscriptionBillingCycle
    }
    if (userStore.isSuperAdmin) {
      await storesStore.fetchStores()
      await storesStore.initializeCurrentStore()
    } else if (isStaff.value) {
      const ctx = await resolveStaffWorkspaceContext()
      staffWorkspace.value = ctx
      applyWorkspaceToSettingsStoreInfo(storeInfo, ctx)
      fillSettingsStoreInfoFromStore(storeInfo, ctx.store || storesStore.currentStore)
      Object.assign(backupStoreInfo, { ...storeInfo })
    }
    const targetUserId = await getTargetUserId()
    if (!targetUserId) return
    const userData = await getUserDocument(targetUserId)
    if (userData?.storeDetails) {
      if (!showBranchDetails.value) {
        storeInfo.name = userData.storeDetails.storeName || ''
        storeInfo.email = userData.storeDetails.storeEmail || ''
        storeInfo.phone = userData.storeDetails.storePhone || ''
        storeInfo.address = userData.storeDetails.storeAddress || ''
        storeInfo.businessType = userData.storeDetails.storeDescription || ''
        Object.assign(backupStoreInfo, { ...storeInfo })
      } else if (!storeInfo.name) {
        storeInfo.name = userData.storeDetails.storeName || ''
        storeInfo.email = userData.storeDetails.storeEmail || storeInfo.email
        storeInfo.phone = userData.storeDetails.storePhone || storeInfo.phone
        storeInfo.address = userData.storeDetails.storeAddress || storeInfo.address
        storeInfo.businessType = userData.storeDetails.storeDescription || storeInfo.businessType
        Object.assign(backupStoreInfo, { ...storeInfo })
      }
      if (userData.storeDetails.settings) {
        const settings = userData.storeDetails.settings
        if (settings.inventory) {
          inventorySettings.lowStockThreshold = settings.inventory.lowStockThreshold ?? 10
          inventorySettings.autoReorder = settings.inventory.autoReorder ?? false
          inventorySettings.defaultCategory = settings.inventory.defaultCategory || 'general'
        }
        if (settings.receipt) {
          receiptSettings.prefix = settings.receipt.prefix || 'REC-'
          receiptSettings.nextNumber = settings.receipt.nextNumber ?? 1001
          receiptSettings.autoPrint = settings.receipt.autoPrint ?? false
        }
        if (settings.operations) {
          operationsSettings.cashUp = settings.operations.cashUp ?? true
          operationsSettings.stocktake = settings.operations.stocktake ?? true
          operationsSettings.debtors = settings.operations.debtors ?? true
        }
        if (settings.payment?.paymentMethods) {
          paymentTenders.value = normalizePaymentTenderList(settings.payment.paymentMethods)
        }
        hydrateTaxSettings((settings as { tax?: unknown }).tax)
        hydrateWarranty(settings)
      }
    }
  } catch (error) {
    console.error('Error loading store info:', error)
  } finally {
    isLoadingStoreInfo.value = false
  }
}

watch(showBranchDetails, () => {
  if (currentUser.value) void loadSettingsFromFirestore()
})

// Load store information and settings from Firestore
onMounted(async () => {
  // Deep links (#settings-subscription, #workspace-style, legacy #advanced-features) all land in the "account" tab.
  if (
    import.meta.client &&
    ['#settings-subscription', '#workspace-style', '#advanced-features'].includes(
      window.location.hash
    ) &&
    settingsTabs.value.some((tab) => tab.value === 'account')
  ) {
    activeSettingsTab.value = 'account'
    hasPickedSettingsTab = true
  }

  const tabParam = String(route.query.tab || '').trim()
  if (tabParam === 'branches') {
    await navigateTo({ path: dashPath('/branches'), replace: true })
    return
  }
  if (tabParam && settingsTabs.value.some((tab) => tab.value === tabParam)) {
    activeSettingsTab.value = tabParam
    hasPickedSettingsTab = true
  }

  // Handle Paystack callback after payment redirect
  const refParam = route.query.reference as string | undefined
  const isPaystackCallback =
    route.query.paystack_callback === '1' || (refParam && String(refParam).startsWith('storvv_'))
  if (currentUser.value && refParam && isPaystackCallback) {
    try {
      const verify = (await authFetch(
        `/api/paystack/verify?reference=${encodeURIComponent(refParam)}`
      )) as {
        success?: boolean
        paid?: boolean
        userId?: string
        planId?: string
        addOn?: SubscriptionAddOnKind
        message?: string
      }
      if (verify.paid && verify.userId === currentUser.value.uid && verify.addOn) {
        await userStore.fetchUserData(currentUser.value.uid)
        await storesStore.applyPlanToCurrentStoreSelection()
        toast.success(
          verify.addOn === 'store'
            ? 'Extra store added. You can create another branch now.'
            : 'Staff seat added. You can invite another team member to that store.'
        )
        trackEvent('addon_purchased', { kind: verify.addOn })
        if (import.meta.client && window.history.replaceState) {
          window.history.replaceState({}, '', '/dashboard/settings')
        }
      } else if (verify.paid && verify.userId === currentUser.value.uid && verify.planId) {
        const previousPlan = currentSubscription.value
        await userStore.fetchUserData(currentUser.value.uid)
        toast.success(formatUpgradeSuccessMessage(verify.planId as SubscriptionPlan, previousPlan))
        await recordMilestone('firstUpgradeSuccessAt', {
          plan: verify.planId,
          previous_plan: previousPlan,
        })
        trackEvent('upgrade_success', { plan: verify.planId, previous_plan: previousPlan })
        selectedUpgradePlan.value = ''
        if (import.meta.client && window.history.replaceState) {
          window.history.replaceState({}, '', '/dashboard/settings')
        }
      } else if (!verify.paid && verify.message) {
        toast.error(verify.message)
        if (import.meta.client && window.history.replaceState) {
          window.history.replaceState({}, '', '/dashboard/settings')
        }
      }
    } catch (e) {
      toast.error('Could not verify payment')
      if (import.meta.client && window.history.replaceState) {
        window.history.replaceState({}, '', '/dashboard/settings')
      }
    }
  }

  if (currentUser.value) {
    await loadSettingsFromFirestore()
    await syncSubscriptionStatus()
    await loadPricing()
    await loadBillingHistory()
    if (route.query.upgrade === '1' && import.meta.client) {
      await nextTick()
      scrollDashboardToElement('#settings-subscription', { offset: 16 })
    }
  } else {
    isLoadingStoreInfo.value = false
  }
})

// Functions
const enableEditing = (section: string) => {
  if (!canEditSharedSettings.value) {
    toast.error('Only super admins can edit settings')
    return
  }

  if (section === 'store') {
    isEditingStore.value = true
    Object.assign(backupStoreInfo, { ...storeInfo })
  }
}

const cancelEditing = (section: string) => {
  if (section === 'store') {
    isEditingStore.value = false
    Object.assign(storeInfo, { ...backupStoreInfo })
  }
}

const updateStoreSettings = async (settings: any): Promise<boolean> => {
  if (!currentUser.value) {
    toast.error('You must be signed in to save settings')
    return false
  }

  if (savesAsAdmin.value) {
    for (const section of ['inventory', 'receipt', 'payment', 'tax', 'operations'] as const) {
      if (settings[section] && !(await saveSharedSection(section, settings[section]))) return false
    }
    return true
  }

  try {
    const targetUserId = await getTargetUserId()
    if (!targetUserId) {
      toast.error('Unable to determine target user. Please try again.')
      return false
    }

    const userData = await getUserDocument(targetUserId)
    const currentStoreDetails = userData?.storeDetails || {}
    const currentSettings = (currentStoreDetails as any).settings || {}
    const nextStoreDetails = {
      ...currentStoreDetails,
      settings: {
        ...currentSettings,
        ...settings,
        // Settings saves the numbering and Profile the wording: neither may wipe the other's.
        ...(settings.receipt && {
          receipt: { ...currentSettings.receipt, ...settings.receipt },
        }),
      },
    }

    const { updateUserDocument } = useUser()
    await updateUserDocument(targetUserId, {
      storeDetails: nextStoreDetails,
    } as any)

    // Keep live checkout pickers in sync with the saved account methods
    if (userStore.userData?.uid === targetUserId) {
      userStore.userData = {
        ...userStore.userData,
        storeDetails: nextStoreDetails as any,
      }
    }

    toast.success('Settings saved successfully!')
    return true
  } catch (error: any) {
    console.error('Error saving settings:', error)
    toast.error(error.message || 'Failed to save settings. Please try again.')
    return false
  }
}

const saveStoreInfo = async () => {
  if (!currentUser.value) {
    toast.error('You must be signed in to save store information')
    return
  }

  if (!canEditSharedSettings.value) {
    toast.error('Only super admins can edit store settings')
    return
  }

  if (savesAsAdmin.value) {
    const saved = await saveSharedSection('business', {
      storeName: storeInfo.name,
      storeEmail: storeInfo.email,
      storePhone: storeInfo.phone,
      storeAddress: storeInfo.address,
      storeDescription: storeInfo.businessType,
    })
    if (saved) {
      isEditingStore.value = false
      Object.assign(backupStoreInfo, { ...storeInfo })
    }
    return
  }

  try {
    const targetUserId = await getTargetUserId()
    if (!targetUserId) {
      toast.error('Unable to determine target user. Please try again.')
      return
    }

    const userData = await getUserDocument(targetUserId)
    if (!userData) {
      toast.error('Could not load your current settings, so nothing was saved. Please try again.')
      return
    }
    await updateStoreDetails(
      targetUserId,
      mergeStoreInfoIntoDetails(userData?.storeDetails, {
        storeName: storeInfo.name,
        storeEmail: storeInfo.email,
        storePhone: storeInfo.phone,
        storeAddress: storeInfo.address,
        storeDescription: storeInfo.businessType,
      })
    )

    isEditingStore.value = false
    Object.assign(backupStoreInfo, { ...storeInfo })
    toast.success('Store information updated successfully!')
  } catch (error: any) {
    console.error('Error saving store info:', error)
    toast.error(error.message || 'Failed to save store information. Please try again.')
  }
}

// Save inventory settings
const saveInventorySettings = async () => {
  if (!canEditSharedSettings.value) {
    toast.error('Only super admins can edit settings')
    return
  }

  await updateStoreSettings({
    inventory: {
      lowStockThreshold: inventorySettings.lowStockThreshold,
      autoReorder: inventorySettings.autoReorder,
      defaultCategory: inventorySettings.defaultCategory,
    },
  })

  // Refresh user data to get updated settings
  if (currentUser.value) {
    await userStore.fetchUserData(currentUser.value.uid)
  }

  // Update low stock counts for all folders with the new threshold
  try {
    const folders = inventoryStore.folders
    for (const folder of folders) {
      await inventoryStore.updateLowStockCount(folder.id)
    }
    toast.success('Low stock counts updated with new threshold!')
  } catch (error: any) {
    console.error('Error updating low stock counts:', error)
    // Don't show error to user, just log it - the threshold is saved anyway
  }
}

const savePaymentSettings = async () => {
  if (!canEditSharedSettings.value) {
    toast.error('Only super admins can edit settings')
    return
  }
  const methods = normalizePaymentTenderList(paymentTenders.value)
  paymentTenders.value = methods
  await updateStoreSettings({
    payment: { paymentMethods: methods },
  })
}

// Save receipt settings
const saveReceiptSettings = async () => {
  if (!canEditSharedSettings.value) {
    toast.error('Only super admins can edit settings')
    return
  }

  await updateStoreSettings({
    receipt: {
      prefix: receiptSettings.prefix,
      nextNumber: receiptSettings.nextNumber,
      autoPrint: receiptSettings.autoPrint,
    },
  })
}

async function onOperationsToggle(key: 'cashUp' | 'stocktake' | 'debtors', value: boolean) {
  if (!canEditSettings.value) return
  operationsSettings[key] = value
  isSavingOperations.value = true
  try {
    await updateStoreSettings({
      operations: {
        cashUp: operationsSettings.cashUp,
        stocktake: operationsSettings.stocktake,
        debtors: operationsSettings.debtors,
      },
    })
  } finally {
    isSavingOperations.value = false
  }
}

const saveTaxSettings = async () => {
  if (!canEditSharedSettings.value) {
    toast.error('Only super admins can edit settings')
    return
  }
  if (taxSettings.vatEnabled && !(Number(taxSettings.vatRate) > 0)) {
    toast.error('Enter a VAT rate greater than 0 to turn VAT on.')
    return
  }

  await updateStoreSettings({
    tax: {
      vatEnabled: taxSettings.vatEnabled,
      vatRate: Number(taxSettings.vatRate),
      vatMode: taxSettings.vatMode,
      tin: taxSettings.tin.trim(),
      businessRegName: taxSettings.businessRegName.trim(),
    },
  })
}
</script>
