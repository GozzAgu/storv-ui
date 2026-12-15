<template>
  <nav
    class="s-tabs s-tabs--block s-auth-segment"
    :class="{ 's-auth-segment--animated': animated }"
    aria-label="Sign in or create an account"
  >
    <span
      class="s-auth-segment__pill"
      :class="{ 's-auth-segment__pill--right': pillMode === 'signup' }"
      aria-hidden="true"
    />
    <NuxtLink
      to="/signin"
      class="s-tabs__tab"
      :aria-current="mode === 'signin' ? 'page' : undefined"
      @click="markSwitch('signin')"
    >
      Sign in
    </NuxtLink>
    <NuxtLink
      to="/signup"
      class="s-tabs__tab"
      :aria-current="mode === 'signup' ? 'page' : undefined"
      @click="markSwitch('signup')"
    >
      Create account
    </NuxtLink>
  </nav>
</template>

<script lang="ts">
type AuthMode = 'signin' | 'signup'

// Each auth page mounts its own toggle, so the previous tab is remembered here
// to slide the pill across from where it was instead of snapping into place.
let switchingFrom: AuthMode | null = null
</script>

<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

const props = defineProps<{
  mode: AuthMode
}>()

const from = switchingFrom && switchingFrom !== props.mode ? switchingFrom : null
switchingFrom = null

const pillMode = ref<AuthMode>(from ?? props.mode)
const animated = ref(false)
let clearTimer: ReturnType<typeof setTimeout> | undefined

function markSwitch(target: AuthMode) {
  if (target !== props.mode) switchingFrom = props.mode
}

onMounted(() => {
  if (!from) return
  const root = document.documentElement
  // Tells the form which way to slide in: towards the tab that was picked
  root.dataset.authSwitch = props.mode === 'signup' ? 'forward' : 'back'
  // Two frames: paint the pill where it was, then let it glide to the new tab
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      animated.value = true
      pillMode.value = props.mode
    })
  )
  clearTimer = setTimeout(() => delete root.dataset.authSwitch, 700)
})

onBeforeUnmount(() => {
  if (clearTimer) clearTimeout(clearTimer)
})
</script>
