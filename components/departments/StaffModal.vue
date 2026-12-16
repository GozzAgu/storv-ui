<template>
  <component
    :is="props.variant === 'page' ? SPageFlow : SDialog"
    :back="props.variant === 'page' ? props.back : undefined"
    placement="right"
    :open="props.modelValue"
    :title="dialogTitle"
    :size="section === 'permissions' ? 'lg' : 'md'"
    @update:open="(value: boolean) => emit('update:modelValue', value)"
  >
    <div
      v-if="emailSentSuccess"
      class="s-auth-status s-auth-status--success s-record-status"
      role="status"
    >
      <span class="s-auth-status__icon" aria-hidden="true">
        <CheckCircleIcon :size="24" :stroke-width="1.75" />
      </span>
      <h3 class="s-auth-status__title">Invite emailed</h3>
      <p class="s-auth-status__body">
        We emailed sign-in details to
        <strong>{{ formData.email }}</strong
        >. They can change the password after signing in.
      </p>
    </div>

    <div
      v-else-if="showTemporaryPassword"
      class="s-auth-status s-auth-status--success s-record-status"
      role="status"
    >
      <span class="s-auth-status__icon" aria-hidden="true">
        <CheckCircleIcon :size="24" :stroke-width="1.75" />
      </span>
      <h3 class="s-auth-status__title">Account created</h3>
      <p class="s-auth-status__body">
        Share this one-time password with
        <strong>{{ formData.email }}</strong
        >. They can change it in Profile after signing in.
      </p>
      <div class="s-record-secret">
        <code class="s-record-secret__code">{{ temporaryPasswordToShow }}</code>
        <SButton size="sm" variant="ghost" @click="copyTemporaryPassword">
          <template #leading>
            <ClipboardDocumentIcon
              v-if="!copiedPassword"
              :size="16"
              :stroke-width="2"
              aria-hidden="true"
            />
            <CheckCircleIcon v-else :size="16" :stroke-width="2" aria-hidden="true" />
          </template>
          {{ copiedPassword ? 'Copied' : 'Copy' }}
        </SButton>
      </div>
      <SButton size="sm" variant="ghost" @click="openMailtoInvite(temporaryPasswordToShow)">
        Open in email app instead
      </SButton>
    </div>

    <SForm v-else id="staff-drawer-form" @submit="handleSubmit">
      <SFormSection v-if="staffLimitReached && !isEdit">
        <p class="s-notice">
          Your plan staff limit is reached for this store.
          <NuxtLink v-if="!onTrial" to="/dashboard/settings?upgrade=1" class="s-link"
            >Upgrade</NuxtLink
          >
        </p>
        <p v-if="staffLimitMessage" class="s-field__hint">{{ staffLimitMessage }}</p>
      </SFormSection>

      <SStep
        v-if="section !== 'permissions'"
        :number="1"
        title="Who are they?"
        :hint="
          isEdit
            ? 'Their name, contact and job title.'
            : 'We use their email to set up their sign-in.'
        "
        :done="whoStepDone"
      >
        <div class="s-form-pair">
          <SField label="First name" required>
            <SInput v-model="formData.firstName" required placeholder="First name" />
          </SField>
          <SField label="Last name" required>
            <SInput v-model="formData.lastName" required placeholder="Last name" />
          </SField>
        </div>
        <SField
          label="Email"
          required
          :hint="isEdit ? 'This is their sign-in email, so it can’t be changed here.' : undefined"
        >
          <SInput
            v-model="formData.email"
            type="email"
            required
            :disabled="isEdit"
            placeholder="email@example.com"
          />
        </SField>
        <div class="s-form-pair">
          <SField label="Phone" hint="Optional">
            <SInput v-model="formData.phone" type="tel" placeholder="+1234567890" />
          </SField>
          <SField label="Position" required>
            <SInput v-model="formData.position" required placeholder="e.g. Sales associate" />
          </SField>
        </div>
      </SStep>

      <SStep
        v-if="!isEdit"
        :number="2"
        title="Choose how they get their password"
        hint="We create a secure password for them. They can change it after signing in."
      >
        <SCheckbox
          v-model="emailCredentialsToStaff"
          label="Email sign-in details"
          :description="
            emailCredentialsToStaff
              ? 'A random password is generated and emailed when the account is created.'
              : 'A random password is generated. You can copy it after the account is created.'
          "
        />
        <div>
          <SButton size="sm" variant="ghost" @click="regeneratePassword">
            <template #leading>
              <ArrowPathIcon :size="16" :stroke-width="2" aria-hidden="true" />
            </template>
            Regenerate password
          </SButton>
        </div>
      </SStep>

      <SStep
        v-if="section !== 'permissions'"
        :number="isEdit ? 2 : 3"
        title="Add their job details"
        hint="Hire date starts as today. Salary is only for your records."
      >
        <div class="s-form-pair">
          <SField label="Hire date" required>
            <SInput v-model="formData.hireDate" type="date" required />
          </SField>
          <SField label="Salary" hint="Optional">
            <SInput
              v-model="formData.salary"
              type="number"
              min="0"
              step="0.01"
              placeholder="Optional"
            />
          </SField>
        </div>
        <SField label="Status" required>
          <SSelect v-model="formData.status" required :disabled="isRemovedStaff">
            <option value="active">Active</option>
            <option v-if="isRemovedStaff" value="inactive">Removed</option>
            <option value="on_leave">On leave</option>
          </SSelect>
        </SField>
      </SStep>

      <SStep
        v-if="showAccessStep && section !== 'details'"
        :number="section === 'permissions' ? 1 : isEdit ? 3 : 4"
        title="Choose what they can do"
        :hint="
          isEdit
            ? 'Change only what you need. Admin and payment access save as soon as you change them.'
            : 'They start with sensible defaults. Change only what you need.'
        "
      >
        <StaffAdminAccess v-if="isEdit" :staff="props.staff" @saved="onAdminSaved" />

        <StaffPermissionsPanel
          v-if="canEditStaffPermissions"
          v-model="formData.permissions"
          :locked-modules="lockedPermissionModules"
          :locked-badge="isStoreOwner ? 'Turn on Transfer stock' : 'Owner only'"
          :show-title="section !== 'permissions'"
        />
        <StaffPaymentPermissions
          v-if="props.staff?.authUid"
          :member-uid="props.staff.authUid"
          :member-is-admin="targetIsAdmin"
        />
      </SStep>

      <p v-if="errorMessage" class="s-field__error" role="alert">{{ errorMessage }}</p>
    </SForm>

    <template #footer>
      <SStepSummary v-if="!emailSentSuccess && !showTemporaryPassword">
        <template v-if="staffLimitReached">
          Your plan's staff limit is reached, so you can't add anyone else yet.
        </template>
        <template v-else-if="!whoStepDone">{{ whoStepNextAction }}</template>
        <template v-else-if="section === 'permissions'">
          Saving updates what <strong>{{ staffFullName }}</strong> can do. You may be asked for your
          authenticator code.
        </template>
        <template v-else-if="isEdit">
          Saving updates <strong>{{ staffFullName }}</strong
          >'s details.
        </template>
        <template v-else>
          <strong>{{ staffFullName }}</strong> joins
          {{ staffDepartmentName || 'this department' }} as {{ formData.position.trim() }} ·
          {{
            emailCredentialsToStaff
              ? 'we email their sign-in details'
              : 'you copy their password next'
          }}
        </template>
      </SStepSummary>
      <SDialogActions
        v-if="emailSentSuccess"
        cancel-label="Done"
        :show-primary="false"
        @cancel="closeAfterSuccess"
      />
      <SDialogActions
        v-else-if="showTemporaryPassword"
        cancel-label="Done"
        primary-label="Email to staff instead"
        :primary-loading="isSendingInviteEmail"
        :primary-disabled="isSendingInviteEmail"
        @cancel="closeAfterSuccess"
        @primary="emailCredentialsAfterCreate"
      />
      <SDialogActions
        v-else
        :primary-label="staffFooterPrimaryLabel"
        :primary-loading="isSubmitting"
        :primary-disabled="isSubmitting || !isFormValid || staffLimitReached"
        @cancel="handleClose"
        @primary="handleSubmit"
      />
      <TotpConfirmModal
        v-model="totpModalOpen"
        title="Confirm with authenticator"
        description="Enter your 6-digit code to add this staff member or change what they can do."
        @confirm="confirmTotp"
        @cancel="cancelTotp"
      />
    </template>
  </component>
</template>

<script setup lang="ts">
import { friendlyDisplayMessage } from '~/utils/friendly-error'
import SDialog from '~/components/s/SDialog.vue'
import SPageFlow from '~/components/s/SPageFlow.vue'
import SCheckbox from '~/components/s/SCheckbox.vue'
import SDialogActions from '~/components/s/SDialogActions.vue'
import SField from '~/components/s/SField.vue'
import SForm from '~/components/s/SForm.vue'
import SFormSection from '~/components/s/SFormSection.vue'
import SStep from '~/components/s/SStep.vue'
import SStepSummary from '~/components/s/SStepSummary.vue'
import SInput from '~/components/s/SInput.vue'
import SSelect from '~/components/s/SSelect.vue'
import { ref, watch, computed, onMounted } from 'vue'
import { CheckCircleIcon, ClipboardDocumentIcon, ArrowPathIcon } from '~/utils/app-icons'
import SButton from '~/components/s/SButton.vue'
import type { Staff } from '~/composables/useStaff'
import { useStaffStore } from '~/stores/staff'
import { useDepartmentsStore } from '~/stores/departments'
import { useStaffInvitePasswordsStore } from '~/stores/staffInvitePasswords'
import { useStaffInviteEmail } from '~/composables/useStaffInviteEmail'
import { useAuthStore } from '~/stores/auth'
import { useUserStore } from '~/stores/user'
import { useAppToast } from '~/composables/useAppToast'
import { getApiErrorMessage } from '~/utils/api-error-message'
import { isTrialActive, staffLimitReachedMessage } from '~/types/subscription'
import { useProductAnalytics } from '~/composables/useProductAnalytics'
import StaffPermissionsPanel from '~/components/departments/StaffPermissionsPanel.vue'
import StaffPaymentPermissions from '~/components/payments/StaffPaymentPermissions.vue'
import StaffAdminAccess from '~/components/departments/StaffAdminAccess.vue'
import TotpConfirmModal from '~/components/security/TotpConfirmModal.vue'
import { useTotpConfirmModal } from '~/composables/useTotpConfirmModal'
import { resolveTotpForSensitiveAction } from '~/utils/security-api-errors'
import type {
  PermissionModule,
  StaffAdminAccessResult,
  StaffPermissions,
} from '~/types/staff-permissions'
import {
  deriveDefaultPermissions,
  normalizeStaffAdminGrants,
  resolveStaffPermissions,
} from '~/utils/staff-permissions'

interface Props {
  /** 'page' shows it as a full page (desktop); the default is a drawer. */
  variant?: 'drawer' | 'page'
  back?: { to: string; label: string }
  modelValue: boolean
  departmentId: string
  staff?: Staff | null
  /**
   * Which part of an existing staff member to edit: their details (name, contact, job) or their
   * permissions. Adding someone always shows the whole form.
   */
  section?: 'all' | 'details' | 'permissions'
}

const props = defineProps<Props>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  success: []
  error: [error: string]
}>()

const staffStore = useStaffStore()
const departmentsStore = useDepartmentsStore()
const staffInvitePasswordsStore = useStaffInvitePasswordsStore()
const { sendStaffInviteEmail } = useStaffInviteEmail()
const authStore = useAuthStore()
const userStore = useUserStore()
const toast = useAppToast()
const {
  open: totpModalOpen,
  prompt: promptTotp,
  confirm: confirmTotp,
  cancel: cancelTotp,
} = useTotpConfirmModal()

/** Key-order-independent form of a permission map, to tell whether it changed. */
function stablePermissionsKey(value: unknown): string {
  const stable = (v: unknown): unknown =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(
          Object.keys(v as Record<string, unknown>)
            .sort()
            .map((k) => [k, stable((v as Record<string, unknown>)[k])])
        )
      : v
  return JSON.stringify(stable(value ?? null))
}
const { plan, canAddStaff, staffLimitForStore } = useSubscriptionFeatures()
const onTrial = computed(() => isTrialActive(userStore.userData))
const { canEditStaffPermissions, isStoreOwner } = usePermissions()

const isRemovedStaff = computed(() => props.staff?.status === 'inactive')

/** An admin can always view transfers; changing them waits for "Transfer stock to other branches". */
const targetIsAdmin = ref(false)
const targetCanTransfer = ref(false)
const lockedPermissionModules = computed<PermissionModule[]>(() => {
  if (!isStoreOwner.value) return ['financials']
  return targetIsAdmin.value && !targetCanTransfer.value ? ['multiStoreSync'] : []
})

/** Admin and transfer changes reset parts of the matrix on the server; show what it saved. */
function onAdminSaved(result: StaffAdminAccessResult) {
  targetIsAdmin.value = result.admin
  targetCanTransfer.value = result.adminGrants.stockTransfers
  formData.value.permissions = resolveStaffPermissions({
    admin: result.admin,
    adminGrants: result.adminGrants,
    permissions: result.permissions ?? formData.value.permissions,
  })
}

const formData = ref({
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  position: '',
  permissions: deriveDefaultPermissions({}) as StaffPermissions,
  hireDate: new Date().toISOString().split('T')[0]!,
  salary: undefined as number | undefined,
  status: 'active' as 'active' | 'inactive' | 'on_leave',
})

// Random password for new staff (generated, not typed; regenerate icon keeps it private)
const generatedPassword = ref('')
function generateRandomPassword(length = 14): string {
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
  const lower = 'abcdefghjkmnpqrstuvwxyz'
  const digits = '23456789'
  const symbols = '!@#$%&*'
  const all = upper + lower + digits + symbols
  const getRandom = (str: string) => str[Math.floor(Math.random() * str.length)]!
  let out = getRandom(upper) + getRandom(lower) + getRandom(digits) + getRandom(symbols)
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const rest = new Uint8Array(length - 4)
    crypto.getRandomValues(rest)
    for (let i = 0; i < rest.length; i++) out += all[rest[i]! % all.length]
  } else {
    for (let i = 4; i < length; i++) out += all[Math.floor(Math.random() * all.length)]
  }
  return out
    .split('')
    .sort(() => (Math.random() > 0.5 ? 1 : -1))
    .join('')
}

function regeneratePassword() {
  generatedPassword.value = generateRandomPassword()
}

const isSubmitting = ref(false)
const errorMessage = ref('')
const showTemporaryPassword = ref(false)
const temporaryPasswordToShow = ref('')
const copiedPassword = ref(false)
const emailCredentialsToStaff = ref(true)
const emailSentSuccess = ref(false)
const isSendingInviteEmail = ref(false)

const createdStaffMeta = ref<{
  staffId: string
  storeId: string
  departmentName: string
} | null>(null)

const isEdit = computed(() => !!props.staff)
const section = computed(() => (isEdit.value ? props.section ?? 'all' : 'all'))

const dialogTitle = computed(() => {
  if (!isEdit.value) return 'Add staff'
  if (section.value === 'permissions') {
    return staffFullName.value ? `Permissions · ${staffFullName.value}` : 'Permissions'
  }
  if (section.value === 'details') return 'Edit staff details'
  return 'Edit staff'
})

const staffFooterPrimaryLabel = computed(() => {
  if (section.value === 'permissions') return 'Save permissions'
  if (section.value === 'details') return 'Save details'
  if (isEdit.value) return 'Update staff'
  return emailCredentialsToStaff.value ? 'Add staff and email invite' : 'Add staff'
})

/** Guided-form helpers: step 1 is done once every required "who" field is filled. */
const whoStepDone = computed(
  () =>
    !!(
      formData.value.firstName.trim() &&
      formData.value.lastName.trim() &&
      formData.value.email.trim() &&
      formData.value.position.trim()
    )
)
const whoStepNextAction = computed(() => {
  const f = formData.value
  if (!f.firstName.trim() || !f.lastName.trim()) return 'Start with their first and last name.'
  if (!f.email.trim()) return 'Now add their email address.'
  return 'Now add their position, like Sales associate.'
})
const staffFullName = computed(() =>
  `${formData.value.firstName} ${formData.value.lastName}`.trim()
)
const staffDepartmentName = computed(
  () => departmentsStore.getDepartmentById(props.departmentId)?.name || ''
)
/** Permissions, admin and payment panels each hide themselves when they don't apply. */
const showAccessStep = computed(
  () => canEditStaffPermissions.value || (isEdit.value && !!props.staff?.authUid)
)

const staffStoreId = computed(() => departmentsStore.getDepartmentById(props.departmentId)?.storeId)

const storeStaffCount = computed(() => {
  const storeId = staffStoreId.value
  if (!storeId) return 0
  return staffStore.staff.filter((member) => {
    const memberDept = departmentsStore.getDepartmentById(member.departmentId)
    return memberDept?.storeId === storeId && member.status !== 'inactive'
  }).length
})

const staffLimitReached = computed(
  () => !isEdit.value && !canAddStaff(storeStaffCount.value, staffStoreId.value)
)

const staffLimitMessage = computed(() => {
  const max = staffLimitForStore(staffStoreId.value)
  if (max < 0) return ''
  return staffLimitReachedMessage(plan.value, max, onTrial.value)
})

const isFormValid = computed(() => {
  const base = !!(
    formData.value.firstName &&
    formData.value.lastName &&
    formData.value.email &&
    formData.value.position &&
    formData.value.hireDate
  )
  // Permissions alone never need the details form (older records may lack a position)
  if (section.value === 'permissions') return true
  if (isEdit.value) return base
  return base && !!generatedPassword.value
})

const resetForm = () => {
  formData.value = {
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    position: '',
    permissions: deriveDefaultPermissions({}),
    hireDate: new Date().toISOString().split('T')[0]!,
    salary: undefined,
    status: 'active',
  }
  generatedPassword.value = generateRandomPassword()
  errorMessage.value = ''
  showTemporaryPassword.value = false
  temporaryPasswordToShow.value = ''
  copiedPassword.value = false
  emailSentSuccess.value = false
  createdStaffMeta.value = null
}

const copyTemporaryPassword = async () => {
  if (!temporaryPasswordToShow.value) return
  try {
    await navigator.clipboard.writeText(temporaryPasswordToShow.value)
    copiedPassword.value = true
    setTimeout(() => {
      copiedPassword.value = false
    }, 2000)
  } catch {
    // ignore
  }
}

const closeAfterSuccess = () => {
  showTemporaryPassword.value = false
  temporaryPasswordToShow.value = ''
  emailSentSuccess.value = false
  createdStaffMeta.value = null
  emit('success')
  emit('update:modelValue', false)
}

async function emailStaffCredentials(params: {
  staffId: string
  storeId: string
  departmentName: string
  temporaryPassword: string
}) {
  const ownerUserId = authStore.currentUser?.uid
  if (!ownerUserId) throw new Error('Sign in required')

  await sendStaffInviteEmail({
    ownerUserId,
    storeId: params.storeId,
    departmentId: props.departmentId,
    staffId: params.staffId,
    staffEmail: formData.value.email.trim().toLowerCase(),
    staffName: `${formData.value.firstName} ${formData.value.lastName}`.trim(),
    departmentName: params.departmentName,
    businessName:
      userStore.userData?.storeDetails?.storeName || userStore.userData?.name || 'Storvv',
    temporaryPassword: params.temporaryPassword,
    // Match the created temporary password (and StaffInvitePasswordsPanel). reset_link is for
    // re-invites without a known password and needs Firebase Admin password-reset generation.
    mode: 'credentials',
  })
  const { trackEvent } = useProductAnalytics()
  trackEvent('staff_invite_sent', { mode: 'credentials' })
}

function inviteSignInUrl() {
  const config = useRuntimeConfig()
  const origin = String(config.public.appOrigin || '')
    .trim()
    .replace(/\/$/, '')
  return origin ? `${origin}/signin` : 'https://app.storvv.com/signin'
}

function openMailtoInvite(password: string) {
  const email = formData.value.email.trim()
  const name = `${formData.value.firstName} ${formData.value.lastName}`.trim() || 'there'
  const business =
    userStore.userData?.storeDetails?.storeName || userStore.userData?.name || 'Storvv'
  const signInUrl = inviteSignInUrl()
  const subject = encodeURIComponent(`Your Storvv sign-in for ${business}`)
  const body = encodeURIComponent(
    [
      `Hi ${name},`,
      '',
      `You've been invited to ${business} on Storvv.`,
      '',
      `Sign in: ${signInUrl}`,
      `Email: ${email}`,
      `Temporary password: ${password}`,
      '',
      'Change this password after you sign in.',
    ].join('\n')
  )
  window.open(`mailto:${encodeURIComponent(email)}?subject=${subject}&body=${body}`, '_blank')
}

function inviteEmailFailureMessage(error: unknown) {
  const message = getApiErrorMessage(error, 'Could not send invite email')
  return `${message} You can copy the password below, or open your email app.`
}

async function emailCredentialsAfterCreate() {
  const meta = createdStaffMeta.value
  const password = temporaryPasswordToShow.value
  if (!meta || !password) return

  isSendingInviteEmail.value = true
  try {
    await emailStaffCredentials({
      staffId: meta.staffId,
      storeId: meta.storeId,
      departmentName: meta.departmentName,
      temporaryPassword: password,
    })
    toast.success(`Sign-in details emailed to ${formData.value.email}`)
    showTemporaryPassword.value = false
    temporaryPasswordToShow.value = ''
    emailSentSuccess.value = true
  } catch (error: unknown) {
    toast.error(inviteEmailFailureMessage(error))
    openMailtoInvite(password)
  } finally {
    isSendingInviteEmail.value = false
  }
}

watch(
  () => props.modelValue,
  (isOpen) => {
    if (isOpen) {
      resetForm()
      targetIsAdmin.value = props.staff?.admin === true
      targetCanTransfer.value = normalizeStaffAdminGrants(props.staff?.adminGrants).stockTransfers
      if (props.staff) {
        formData.value = {
          firstName: props.staff.firstName || '',
          lastName: props.staff.lastName || '',
          email: props.staff.email || '',
          phone: props.staff.phone || '',
          position: props.staff.position || '',
          permissions: resolveStaffPermissions(props.staff),
          hireDate: props.staff.hireDate || new Date().toISOString().split('T')[0]!,
          salary: props.staff.salary,
          status: (props.staff.status as 'active' | 'inactive' | 'on_leave') || 'active',
        }
      } else {
        generatedPassword.value = generateRandomPassword()
      }
    } else {
      resetForm()
    }
  },
  { immediate: true }
)

const handleClose = () => {
  emit('update:modelValue', false)
}

const handleSubmit = async () => {
  if (!isEdit.value && staffLimitReached.value) {
    errorMessage.value = staffLimitMessage.value || 'Staff limit reached for your plan.'
    return
  }
  if (!isFormValid.value) {
    errorMessage.value = 'Please fill in all required fields correctly.'
    return
  }

  isSubmitting.value = true
  errorMessage.value = ''

  try {
    if (isEdit.value && props.staff) {
      // Changing what someone may do is confirmed with the authenticator, like deactivating.
      const permissionsChanged =
        canEditStaffPermissions.value &&
        section.value !== 'details' &&
        stablePermissionsKey(formData.value.permissions) !==
          stablePermissionsKey(props.staff.permissions)
      const totpCode = permissionsChanged
        ? await resolveTotpForSensitiveAction(promptTotp)
        : undefined
      if (section.value === 'permissions') {
        if (permissionsChanged) {
          await staffStore.updateStaff(
            props.staff.id,
            { permissions: formData.value.permissions },
            totpCode
          )
        }
      } else
        await staffStore.updateStaff(
          props.staff.id,
          {
            firstName: formData.value.firstName,
            lastName: formData.value.lastName,
            phone: formData.value.phone.trim(),
            position: formData.value.position,
            ...(canEditStaffPermissions.value && section.value !== 'details'
              ? { permissions: formData.value.permissions }
              : {}),
            hireDate: formData.value.hireDate,
            salary: formData.value.salary,
            ...(formData.value.status !== props.staff.status
              ? { status: formData.value.status }
              : {}),
          },
          totpCode
        )
    } else {
      const totpCode = await resolveTotpForSensitiveAction(promptTotp)
      const result = await staffStore.createStaff(
        {
          departmentId: props.departmentId,
          firstName: formData.value.firstName,
          lastName: formData.value.lastName,
          email: formData.value.email,
          password: generatedPassword.value,
          phone: formData.value.phone.trim() || undefined,
          position: formData.value.position,
          permissions: canEditStaffPermissions.value
            ? formData.value.permissions
            : deriveDefaultPermissions({}),
          hireDate: formData.value.hireDate,
          salary: formData.value.salary,
          status: formData.value.status,
        },
        totpCode
      )
      const created = result as { staffId: string; temporaryPassword?: string }
      if (created?.temporaryPassword) {
        const dept =
          departmentsStore.getDepartmentById(props.departmentId) ||
          (await departmentsStore.fetchDepartment(props.departmentId).catch(() => null))
        const departmentName = dept?.name || 'Department'
        const storeId = dept?.storeId || ''

        createdStaffMeta.value = {
          staffId: created.staffId,
          storeId,
          departmentName,
        }

        if (emailCredentialsToStaff.value && storeId) {
          isSendingInviteEmail.value = true
          try {
            await emailStaffCredentials({
              staffId: created.staffId,
              storeId,
              departmentName,
              temporaryPassword: created.temporaryPassword,
            })
            emailSentSuccess.value = true
            toast.success(`Sign-in details emailed to ${formData.value.email}`)
            return
          } catch (error: unknown) {
            toast.error(inviteEmailFailureMessage(error))
            openMailtoInvite(created.temporaryPassword)
          } finally {
            isSendingInviteEmail.value = false
          }
        } else if (emailCredentialsToStaff.value && !storeId) {
          toast.warning(
            'Staff was created but email could not be sent. This department has no store assigned.'
          )
        }

        temporaryPasswordToShow.value = created.temporaryPassword
        showTemporaryPassword.value = true
        if (!emailCredentialsToStaff.value) {
          staffInvitePasswordsStore.recordInvite({
            staffId: created.staffId,
            storeId,
            staffEmail: formData.value.email.trim().toLowerCase(),
            staffName: `${formData.value.firstName} ${formData.value.lastName}`.trim(),
            password: created.temporaryPassword,
            departmentId: props.departmentId,
            departmentName,
          })
        }
        return
      }
    }

    emit('success')
    emit('update:modelValue', false)
  } catch (error: any) {
    console.error('[StaffModal] Save failed:', error)
    const message = friendlyDisplayMessage(
      getApiErrorMessage(error, ''),
      "Couldn't save this staff member. Please try again."
    )
    toast.error(message)
    emit('error', message)
  } finally {
    isSubmitting.value = false
  }
}

onMounted(() => {
  // Any initialization logic can go here
})
</script>
