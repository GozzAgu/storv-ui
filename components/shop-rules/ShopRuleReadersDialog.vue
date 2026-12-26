<template>
  <SDialog v-model:open="open" title="Who has read this" :description="rule?.text">
    <ul v-if="readers.length > 0" class="s-list">
      <li v-for="reader in readers" :key="reader.uid" class="s-list__item">
        <span class="s-list__main">
          <span class="s-list__primary">{{ reader.name }}</span>
          <span class="s-list__secondary">{{ detail(reader) }}</span>
        </span>
        <SBadge :tone="reader.confirmedAt ? 'success' : 'warning'">
          {{ reader.confirmedAt ? 'Confirmed' : 'Not yet' }}
        </SBadge>
      </li>
    </ul>
    <SEmptyState
      v-else
      title="No staff on this branch yet"
      description="Staff you add will be asked to confirm this rule."
    />

    <section v-for="wording in earlier" :key="wording.version" class="s-shop-rules__earlier">
      <h3 class="s-shop-rules__heading">Earlier wording</h3>
      <p class="s-shop-rules__quote">{{ wording.text }}</p>
      <ul class="s-shop-rules__names">
        <li v-for="c in wording.confirmations" :key="c.id">
          {{ c.staffName }}, {{ formatRuleTime(c.confirmedAt) }}
        </li>
      </ul>
    </section>

    <template #footer><SButton @click="open = false">Close</SButton></template>
  </SDialog>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import SBadge from '~/components/s/SBadge.vue'
import SButton from '~/components/s/SButton.vue'
import SDialog from '~/components/s/SDialog.vue'
import SEmptyState from '~/components/s/SEmptyState.vue'
import {
  earlierWordings,
  shopRuleReaders,
  type ShopRule,
  type ShopRuleConfirmation,
  type ShopRuleReader,
} from '~/types/shop-rules'
import { formatRuleTime } from '~/utils/shop-rule-time'

const props = defineProps<{
  rule: ShopRule | null
  confirmations: ShopRuleConfirmation[]
  staff: Array<{ uid: string; name: string }>
}>()
const open = defineModel<boolean>('open', { required: true })

const readers = computed(() =>
  props.rule ? shopRuleReaders(props.rule, props.confirmations, props.staff) : []
)
const earlier = computed(() => (props.rule ? earlierWordings(props.rule, props.confirmations) : []))

function detail(reader: ShopRuleReader): string {
  if (reader.left) return `${formatRuleTime(reader.confirmedAt)}, no longer on the team`
  if (reader.confirmedAt) return formatRuleTime(reader.confirmedAt)
  return reader.outdated ? 'Only confirmed an earlier wording' : "Hasn't confirmed it"
}
</script>
