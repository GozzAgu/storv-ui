<template>
  <div data-auth-shell class="ds-root s-c s-auth">
    <!-- The same photo, blurred, behind everything: the frosted panel shows its colour -->
    <div class="s-auth__backdrop" aria-hidden="true">
      <img src="/marketing/people/gadget-store.webp" alt="" width="864" height="1152" />
    </div>
    <div class="s-auth__frame">
      <aside class="s-auth__brand">
        <img
          class="s-auth__brand-photo"
          src="/marketing/people/gadget-store.webp"
          alt=""
          width="864"
          height="1152"
          decoding="async"
          fetchpriority="high"
        />
        <a href="https://www.storvv.com" class="s-auth__brand-logo" aria-label="Storvv home">
          <img src="/brand/storvv-logo-reversed.svg" alt="" width="88" height="24" />
        </a>

        <div class="s-auth__brand-body">
          <h2 class="s-auth__brand-title">{{ panelTitle }}</h2>
          <p class="s-auth__brand-copy">{{ panelDescription }}</p>

          <ol class="s-auth__steps" :aria-label="stepsLabel">
            <li
              v-for="(step, i) in stepItems"
              :key="step.label"
              class="s-auth__step"
              :class="{ 's-auth__step--active': i === activeStep }"
              :aria-current="i === activeStep ? 'step' : undefined"
            >
              <span class="s-auth__step-index">
                <Check v-if="i < activeStep" :size="12" :stroke-width="3" aria-hidden="true" />
                <template v-else>{{ i + 1 }}</template>
              </span>
              <span class="s-auth__step-label">{{ step.label }}</span>
            </li>
          </ol>
        </div>
      </aside>

      <main class="s-auth__main" @click="dismissKeyboardFromBackgroundTap">
        <div class="s-auth__topbar">
          <a href="https://www.storvv.com" class="s-auth__mobile-logo" aria-label="Storvv home">
            <img src="/brand/storvv-logo.svg" alt="" width="80" height="22" />
          </a>
          <a href="https://www.storvv.com" class="s-auth__back">
            <ArrowLeft :size="15" :stroke-width="2" aria-hidden="true" />
            Back to site
          </a>
        </div>

        <div class="s-auth__content" :class="{ 's-auth__content--wide': wide }">
          <!-- Desktop: sits on the same row as the characters instead of its own bar -->
          <a href="https://www.storvv.com" class="s-auth__back s-auth__back--inline">
            <ArrowLeft :size="14" :stroke-width="2" aria-hidden="true" />
            Back to site
          </a>
          <slot />
        </div>

        <footer class="s-auth__legal">
          <span>© {{ year }} Storvv</span>
          <NuxtLink to="/privacy">Privacy</NuxtLink>
          <NuxtLink to="/terms">Terms</NuxtLink>
          <NuxtLink to="/help">Help</NuxtLink>
        </footer>
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import { ArrowLeft, Check } from '~/icons'
import { markCapacitorDocument } from '~/utils/capacitor-env'
import { useLightOnlyPage } from '~/composables/useLightOnlyPage'
import { dismissKeyboardFromBackgroundTap } from '~/utils/native-focus'

interface AuthShellStep {
  label: string
}

const defaultSteps: AuthShellStep[] = [
  { label: 'Create your account' },
  { label: 'Set up your store and branches' },
  { label: 'Invite your team and start selling' },
]

const props = withDefaults(
  defineProps<{
    panelEyebrow?: string
    panelTitle: string
    panelDescription: string
    steps?: AuthShellStep[]
    /** Index of the highlighted step; -1 highlights none. */
    activeStep?: number
    stepsLabel?: string
    /** Wider form column for longer forms. */
    wide?: boolean
  }>(),
  { activeStep: -1, stepsLabel: 'Getting started with Storvv', wide: false }
)

// Every auth-style screen (sign in, onboarding, password) is light, like the site
useLightOnlyPage()

const year = new Date().getFullYear()

const stepItems = computed(() => (props.steps?.length ? props.steps : defaultSteps))

onMounted(() => {
  markCapacitorDocument()
})
</script>
