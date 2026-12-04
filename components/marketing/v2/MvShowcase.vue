<template>
  <div class="mk-container mvs">
    <figure class="mvs__frame">
      <figcaption class="mvs__bar">
        <span class="mvs__dots" aria-hidden="true"><i /><i /><i /></span>
        <span class="mvs__url">app.storvv.com/dashboard</span>
        <span class="mvs__tag">Sample data</span>
      </figcaption>
      <img
        class="mvs__shot"
        :src="appShot('overview')"
        alt="Storvv overview for a sample shop: revenue, sales today, money still owed, low stock, a 12-month revenue chart and the busiest day"
        width="1440"
        height="900"
        fetchpriority="high"
        decoding="async"
      />
    </figure>
  </div>
</template>

<script setup lang="ts">
import { appShot } from '~/utils/marketing-shots'
</script>

<style>
/* The real overview screen, shown whole, rising from the foot of the hero photo */
.mv .mkh__stage {
  min-height: 0;
  margin-bottom: 0;
  padding-bottom: 0;
}

/* No white band under the hero photo: the proof strip floats straight up into it */
.mv .mkh {
  padding-bottom: 0;
}

.mv .mvs {
  position: relative;
  margin-top: clamp(40px, 6vw, 72px);
}

.mv .mvs__frame {
  max-width: 1040px;
  /* Room below the screen for the proof strip to float up into */
  margin: 0 auto clamp(64px, 9vw, 120px);
  overflow: hidden;
  border-radius: 14px;
  background: #ffffff;
  box-shadow: 0 0 0 1px rgb(255 255 255 / 0.18), 0 -24px 60px -20px rgb(0 0 0 / 0.45);
}

.mv .mvs__bar {
  display: flex;
  align-items: center;
  gap: 14px;
  height: 38px;
  padding: 0 14px;
  border-bottom: 1px solid #e3e7ef;
  background: #f7f8fb;
}

.mv .mvs__dots {
  display: inline-flex;
  gap: 6px;
}

.mv .mvs__dots i {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: #d5dae4;
}

.mv .mvs__url {
  flex: 1;
  overflow: hidden;
  color: #636c82;
  font: 500 0.75rem / 1 var(--s-font-sans);
  text-overflow: ellipsis;
  white-space: nowrap;
}

.mv .mvs__tag {
  flex: none;
  padding: 4px 8px;
  border-radius: 4px;
  background: #eaeefb;
  color: #143f8d;
  font: 600 0.6875rem / 1 var(--s-font-sans);
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.mv .mvs__shot {
  display: block;
  width: 100%;
  height: auto;
}

@media (max-width: 639px) {
  .mv .mvs__frame {
    border-radius: 10px;
  }

  /* Room for the "Sample data" label: the address goes on phones */
  .mv .mvs__dots,
  .mv .mvs__url {
    display: none;
  }

  .mv .mvs__bar {
    justify-content: flex-end;
  }
}
</style>
