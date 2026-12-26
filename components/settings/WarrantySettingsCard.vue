<template>
  <SCard
    title="Warranty"
    description="Set how long you cover what you sell. Storvv works out the end date on every sale, so staff can search a serial number and see if it's still covered."
  >
    <form id="settings-warranty-form" class="s-settings__rows" @submit.prevent="submit">
      <div class="s-settings__row">
        <SCheckbox
          v-model="form.enabled"
          variant="switch"
          label="Track warranty on sales"
          description="Starts from your next sale. Sales already recorded don't change."
        />
      </div>

      <template v-if="form.enabled">
        <div class="s-settings__row">
          <div class="s-settings__row-text">
            <span class="s-settings__row-label">Usual warranty</span>
            <p class="s-settings__row-hint">For every category you don't list below.</p>
          </div>
          <div class="s-settings__control">
            <SSelect
              v-model="form.defaultTerm"
              :options="WARRANTY_TERM_OPTIONS"
              aria-label="Usual warranty"
            />
          </div>
        </div>

        <section class="s-form-section">
          <h3 class="s-form-section__title">Categories with a different warranty</h3>
          <p class="s-form-meta">
            Applies to categories with the same name in every branch, and to the categories inside
            them. If you rename a category, choose it here again.
          </p>
          <ul v-if="form.categories.length" class="s-warranty__list">
            <li v-for="(row, index) in form.categories" :key="row.name" class="s-warranty__row">
              <span class="s-warranty__name">{{ row.name }}</span>
              <SSelect
                v-model="row.term"
                class="s-warranty__term"
                :options="WARRANTY_TERM_OPTIONS"
                :aria-label="`Warranty for ${row.name}`"
              />
              <SIconButton
                :label="`Remove ${row.name}`"
                size="sm"
                @click="form.categories.splice(index, 1)"
              >
                <Trash2 :size="16" :stroke-width="1.75" aria-hidden="true" />
              </SIconButton>
            </li>
          </ul>
          <SSelect
            v-if="unusedCategories.length"
            :key="form.categories.length"
            :model-value="''"
            :options="unusedCategories"
            placeholder="Add a category"
            aria-label="Add a category"
            @update:model-value="addCategory"
          />
        </section>
      </template>

      <section class="s-form-section">
        <STextarea
          v-model="form.warrantyPolicy"
          label="Warranty policy on receipts"
          hint="Printed at the bottom of every receipt. Say what is and isn't covered."
          placeholder="e.g. Covers factory faults only. Screen damage, water damage and opened devices are not covered."
          :rows="4"
          maxlength="2000"
        />
      </section>
    </form>
    <template #footer>
      <SButton variant="primary" type="submit" form="settings-warranty-form" :loading="saving">
        Save warranty
      </SButton>
    </template>
  </SCard>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import SButton from '~/components/s/SButton.vue'
import SCard from '~/components/s/SCard.vue'
import SCheckbox from '~/components/s/SCheckbox.vue'
import SIconButton from '~/components/s/SIconButton.vue'
import SSelect from '~/components/s/SSelect.vue'
import STextarea from '~/components/s/STextarea.vue'
import { Trash2 } from '~/icons'
import {
  categoryWarrantyTerm,
  resolveWarrantySettings,
  WARRANTY_TERM_OPTIONS,
  type WarrantySettings,
} from '~/utils/warranty'

const props = defineProps<{
  settings: WarrantySettings
  /** The wording printed on receipts. */
  policy: string
  /** Category names at this branch. */
  categoryNames: string[]
  saving?: boolean
}>()

const emit = defineEmits<{ save: [settings: WarrantySettings, policy: string] }>()

const form = ref({ ...resolveWarrantySettings(props.settings), warrantyPolicy: props.policy })
watch(
  () => [props.settings, props.policy] as const,
  ([settings, policy]) => {
    form.value = { ...resolveWarrantySettings(settings), warrantyPolicy: policy }
  }
)

const unusedCategories = computed(() => {
  const unused = new Map<string, string>()
  for (const raw of props.categoryNames) {
    const name = raw.trim()
    if (name && !categoryWarrantyTerm(form.value, name)) unused.set(name.toLowerCase(), name)
  }
  return [...unused.values()]
    .sort((a, b) => a.localeCompare(b))
    .map((name) => ({ value: name, label: name }))
})

function addCategory(name: string | number | null | undefined) {
  if (!name) return
  form.value.categories.push({ name: String(name), term: form.value.defaultTerm })
}

function submit() {
  const { warrantyPolicy, ...settings } = form.value
  emit('save', resolveWarrantySettings(settings), warrantyPolicy.trim())
}
</script>
