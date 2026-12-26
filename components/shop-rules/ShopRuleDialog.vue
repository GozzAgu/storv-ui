<template>
  <SDialog
    v-model:open="open"
    size="sm"
    :title="rule ? 'Edit rule' : 'Add a rule'"
    description="One clear rule at a time is easiest to remember."
    :dismissible="!saving"
  >
    <SForm id="shop-rule-form" @submit="submit">
      <SField label="Rule" required :hint="`${text.length} of ${SHOP_RULE_MAX}`">
        <STextarea
          v-model="text"
          :rows="4"
          :maxlength="SHOP_RULE_MAX"
          placeholder="e.g. No refund after 7 days."
        />
      </SField>
      <p v-if="rule" class="s-callout">
        If you change the wording, everyone will be asked to confirm it again.
      </p>
      <p v-if="error" class="s-field__error" role="alert">{{ error }}</p>
    </SForm>
    <template #footer>
      <SDialogActions
        :primary-label="rule ? 'Save changes' : 'Add rule'"
        :primary-loading="saving"
        :primary-disabled="!!validateShopRuleText(text)"
        :cancel-disabled="saving"
        @cancel="open = false"
        @primary="submit"
      />
    </template>
  </SDialog>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import SDialog from '~/components/s/SDialog.vue'
import SDialogActions from '~/components/s/SDialogActions.vue'
import SField from '~/components/s/SField.vue'
import SForm from '~/components/s/SForm.vue'
import STextarea from '~/components/s/STextarea.vue'
import { SHOP_RULE_MAX, validateShopRuleText, type ShopRule } from '~/types/shop-rules'
import { shopRuleErrorMessage } from '~/utils/shop-rule-error'

const props = defineProps<{
  /** The rule to edit; leave out to add one. */
  rule: ShopRule | null
  /** Starting text for a new rule. */
  suggestion?: string
  /** Throw to keep the dialog open with the message. */
  save: (text: string) => Promise<void>
}>()
const open = defineModel<boolean>('open', { required: true })

const text = ref('')
const saving = ref(false)
const error = ref('')

watch(open, (isOpen) => {
  if (!isOpen) return
  text.value = props.rule?.text ?? props.suggestion ?? ''
  error.value = ''
})

async function submit() {
  if (saving.value || validateShopRuleText(text.value)) return
  saving.value = true
  error.value = ''
  try {
    await props.save(text.value)
    open.value = false
  } catch (err) {
    console.error('[shop rules] save failed', err)
    error.value = shopRuleErrorMessage(err)
  } finally {
    saving.value = false
  }
}
</script>
