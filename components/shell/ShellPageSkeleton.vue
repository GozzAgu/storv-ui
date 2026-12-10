<template>
  <div class="ds-root s-c s-page" role="status" aria-busy="true" aria-label="Loading">
    <div class="s-shell-skeleton__head">
      <SSkeleton width="220px" height="22px" />
      <SSkeleton width="320px" height="14px" />
    </div>
    <div class="s-shell-skeleton__stats">
      <div v-for="i in 4" :key="i" class="s-card s-shell-skeleton__stat">
        <SSkeleton width="45%" height="12px" />
        <SSkeleton width="65%" height="22px" />
      </div>
    </div>
    <div class="s-card s-shell-skeleton__list">
      <div v-for="i in 6" :key="i" class="s-shell-skeleton__row">
        <SSkeleton circle height="32px" />
        <SSkeleton width="38%" height="14px" />
        <SSkeleton width="18%" height="14px" />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
/** A neutral page skeleton the dashboard shows while the account (and so its permissions) loads. */
import SSkeleton from '~/components/s/SSkeleton.vue'
</script>

<style scoped>
.s-shell-skeleton__head {
  display: flex;
  flex-direction: column;
  gap: var(--s-space-1);
}

.s-shell-skeleton__stats {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: var(--s-space-2);
}

.s-shell-skeleton__stat {
  display: flex;
  flex-direction: column;
  gap: var(--s-space-1-5);
  padding: var(--s-space-2-5, 20px);
}

.s-shell-skeleton__list {
  display: flex;
  flex-direction: column;
  padding: var(--s-space-1) var(--s-space-2-5, 20px);
}

.s-shell-skeleton__row {
  display: flex;
  align-items: center;
  gap: var(--s-space-2);
  padding: var(--s-space-1-5) 0;
}

.s-shell-skeleton__row > :nth-child(3) {
  margin-left: auto;
}
</style>
