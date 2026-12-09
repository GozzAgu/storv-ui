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
      <!-- Plain-words labels on the parts a shop owner checks first. Placed in % of the
           screenshot, so they stay on their cards at any width. -->
      <ul class="mvs__notes" aria-label="What the overview shows">
        <li
          v-for="(note, i) in notes"
          :key="note.text"
          class="mvs__note"
          :class="`is-${note.side}`"
          :style="{ left: `${note.x}%`, top: `${note.y}%`, '--d': `${0.5 + i * 0.15}s` }"
        >
          <span class="mvs__pin" aria-hidden="true" />
          <span class="mvs__label">
            <b>{{ i + 1 }}</b>
            {{ note.text }}
          </span>
        </li>
      </ul>
    </figure>
  </div>
</template>

<script setup lang="ts">
import { appShot } from '~/utils/marketing-shots'

// Where each card sits on the overview screenshot, in % of its width and height
const notes = [
  { text: 'Money in this month', x: 24, y: 20.5, side: 'up' },
  { text: 'What customers still owe you', x: 63, y: 20.5, side: 'up' },
  { text: 'Items running low', x: 92, y: 20.5, side: 'upleft' },
  { text: 'Your sales, month by month', x: 40, y: 56, side: 'up' },
  { text: 'Your busiest day', x: 94, y: 40.5, side: 'upleft' },
]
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

/* ── Labels on the screenshot ───────────────────────────────────────────── */

.mv .mvs__frame {
  position: relative;
}

.mv .mvs__notes {
  position: absolute;
  inset: 38px 0 0;
  margin: 0;
  padding: 0;
  list-style: none;
  pointer-events: none;
}

.mv .mvs__note {
  position: absolute;
  width: 0;
  height: 0;
}

/* A pulsing pin on the card itself */
.mv .mvs__pin {
  position: absolute;
  top: -7px;
  left: -7px;
  width: 14px;
  height: 14px;
  border: 3px solid #ffffff;
  border-radius: 999px;
  background: #3d63f2;
  box-shadow: 0 2px 8px rgb(11 18 32 / 0.3);
}

.mv .mvs__pin::after {
  position: absolute;
  inset: -9px;
  border-radius: inherit;
  background: rgb(61 99 242 / 0.35);
  content: '';
  z-index: -1;
}

/* The label: dark pill above the pin, or to its left near the right edge */
.mv .mvs__label {
  position: absolute;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 7px 12px 7px 7px;
  border-radius: 999px;
  background: #0b1220;
  box-shadow: 0 10px 24px -8px rgb(11 18 32 / 0.5);
  color: #ffffff;
  font: 600 clamp(0.75rem, 1.1vw, 0.875rem) / 1 var(--s-font-sans);
  white-space: nowrap;
}

.mv .mvs__label b {
  display: grid;
  place-items: center;
  width: 20px;
  height: 20px;
  border-radius: 999px;
  background: #f5b941;
  color: #0b1220;
  font-size: 0.75rem;
}

.mv .mvs__note.is-up .mvs__label {
  bottom: 16px;
  left: 50%;
  transform: translateX(-50%);
}

.mv .mvs__note.is-upleft .mvs__label {
  right: -14px;
  bottom: 16px;
}

@media (prefers-reduced-motion: no-preference) {
  .mv .mvs__pin::after {
    animation: mvs-pulse 2.4s ease-out infinite;
  }

  .mv .mvs__note {
    animation: mvs-in 0.5s var(--d) cubic-bezier(0.2, 0.8, 0.2, 1.2) both;
  }
}

@keyframes mvs-pulse {
  0% {
    opacity: 0.9;
    transform: scale(0.5);
  }

  100% {
    opacity: 0;
    transform: scale(1.6);
  }
}

@keyframes mvs-in {
  from {
    opacity: 0;
    translate: 0 8px;
  }
}

/* Too small to read on phones: the screenshot alone */
@media (max-width: 767px) {
  .mv .mvs__notes {
    display: none;
  }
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
