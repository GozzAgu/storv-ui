<template>
  <SCard v-if="count > 0">
    <div class="s-shop-rules__notice">
      <div>
        <h2 class="s-card__title">
          {{ count === 1 ? '1 shop rule to read' : `${count} shop rules to read` }}
        </h2>
        <p class="s-card__description">Read each one and confirm you understand it.</p>
      </div>
      <SButton variant="primary" :to="dashPath('shop-rules')">Read now</SButton>
    </div>
  </SCard>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import SButton from '~/components/s/SButton.vue'
import SCard from '~/components/s/SCard.vue'
import { useDashboardPaths } from '~/composables/useDashboardPaths'
import { useShopRulesStore } from '~/stores/shop-rules'

/** On a staff member's Overview until they've confirmed every shop rule. ShopRulesReminder loads them. */
const shopRules = useShopRulesStore()
const { dashPath } = useDashboardPaths()
const count = computed(() => shopRules.toConfirm.length)
</script>
