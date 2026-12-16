<template>
  <div class="ds-root s-c mk mv" :class="{ 'mk--pill': pillShown && !menuOpen }">
    <!-- Hidden while the menu is open: the menu sheet is padded for the header alone -->
    <MkTopBar v-show="!menuOpen" />
    <header
      class="mk-header"
      :class="{
        'mk-header--scrolled': headerScrolled,
        'mk-header--open': menuOpen,
        'mk-header--overlay': headerOverlay,
        'mk-header--quiet': primaryInView && !menuOpen,
      }"
    >
      <div class="mk-container">
        <div class="mk-header__bar">
          <NuxtLink
            to="/"
            class="mk-header__brand"
            aria-label="Storvv home"
            @click="menuOpen = false"
          >
            <img :src="headerLogo" alt="" class="mk-header__logo" width="80" height="22" />
          </NuxtLink>

          <nav class="mk-header__nav" aria-label="Primary">
            <MkProductMenu />
            <MkFeatureMenu />
            <NuxtLink
              v-for="link in pageLinks.filter((l) => l.to !== '/features')"
              :key="link.to"
              :to="link.to"
              class="mk-nav-link"
            >
              {{ link.label }}
            </NuxtLink>
          </nav>

          <div class="mk-header__actions">
            <span class="mk-header__country" role="img" aria-label="Nigeria, prices in naira">
              <svg
                class="mk-flag"
                viewBox="0 0 3 2"
                width="21"
                height="14"
                aria-hidden="true"
                focusable="false"
              >
                <rect width="3" height="2" fill="#fff" />
                <rect width="1" height="2" fill="#008751" />
                <rect x="2" width="1" height="2" fill="#008751" />
              </svg>
            </span>
            <SButton
              variant="ghost"
              class="mk-btn mk-btn--compact mk-header__signin"
              :to="signinUrl"
            >
              Sign in
            </SButton>
            <SButton
              variant="primary"
              class="mk-btn mk-btn--compact mk-header__cta"
              :to="signupUrl"
            >
              Start free
              <span class="mk-header__cta-arrow" aria-hidden="true">
                <ArrowRight :size="15" :stroke-width="2.25" />
              </span>
            </SButton>
            <button
              ref="burgerEl"
              type="button"
              class="mk-burger"
              :class="{ 'mk-burger--open': menuOpen }"
              :aria-label="menuOpen ? 'Close menu' : 'Open menu'"
              :aria-expanded="menuOpen"
              aria-controls="mk-menu"
              @click="menuOpen = !menuOpen"
              @keydown="onBurgerKeydown"
            >
              <span class="mk-burger__line" aria-hidden="true" />
              <span class="mk-burger__line" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </header>

    <!-- Wide screens: once you scroll past the top, the nav gathers into a floating pill -->
    <div
      class="mk-pillnav"
      :class="{ 'is-shown': pillShown && !menuOpen }"
      :inert="!(pillShown && !menuOpen) || undefined"
    >
      <nav class="mk-pillnav__bar" aria-label="Primary">
        <NuxtLink to="/" class="mk-pillnav__mark" aria-label="Storvv home">
          <img src="/brand/storvv-symbol-small.svg" alt="" width="22" height="22" />
        </NuxtLink>
        <MkProductMenu />
        <MkFeatureMenu />
        <NuxtLink
          v-for="link in pageLinks.filter((l) => l.to !== '/features')"
          :key="`pill-${link.to}`"
          :to="link.to"
          class="mk-nav-link"
        >
          {{ link.label }}
        </NuxtLink>
        <SButton variant="primary" class="mk-btn mk-btn--compact mk-pillnav__cta" :to="signupUrl">
          Start free
        </SButton>
      </nav>
    </div>

    <Transition name="mk-menu" @after-enter="focusFirstMenuItem">
      <div
        v-if="menuOpen"
        id="mk-menu"
        ref="menuEl"
        class="mk-menu"
        role="dialog"
        aria-modal="true"
        aria-label="Site menu"
        @keydown="onMenuKeydown"
      >
        <div class="mk-menu__body">
          <nav aria-label="Site menu">
            <ul class="mk-menu__list" role="list">
              <li class="mk-menu__item mk-menu__stagger" style="--i: 0">
                <a
                  href="/#product"
                  class="mk-menu__link"
                  style="--c: #3d63f2"
                  @click.prevent="openSection('product')"
                >
                  <span class="mk-menu__icon" aria-hidden="true">
                    <Store :size="19" :stroke-width="2" />
                  </span>
                  <span class="mk-menu__label">
                    Product
                    <small class="mk-menu__hint">How Storvv runs your shop</small>
                  </span>
                  <ChevronRight class="mk-menu__chevron" :size="18" aria-hidden="true" />
                </a>
              </li>
              <li
                v-for="(link, index) in pageLinks"
                :key="link.to"
                class="mk-menu__item mk-menu__stagger"
                :style="{ '--i': index + 1 }"
              >
                <NuxtLink
                  :to="link.to"
                  class="mk-menu__link"
                  :aria-current="route.path === link.to ? 'page' : undefined"
                  :style="{ '--c': link.color }"
                  @click="menuOpen = false"
                >
                  <span class="mk-menu__icon" aria-hidden="true">
                    <component :is="link.icon" :size="19" :stroke-width="2" />
                  </span>
                  <span class="mk-menu__label">
                    {{ link.label }}
                    <small class="mk-menu__hint">{{ link.hint }}</small>
                  </span>
                  <ChevronRight class="mk-menu__chevron" :size="18" aria-hidden="true" />
                </NuxtLink>
              </li>
            </ul>
          </nav>

          <button
            type="button"
            class="mk-menu__demo mk-menu__stagger"
            :style="{ '--i': pageLinks.length + 1 }"
            @click="bookFromMenu"
          >
            <span class="mk-menu__demo-icon" aria-hidden="true">
              <CalendarDays :size="20" :stroke-width="1.75" />
            </span>
            <span class="mk-menu__demo-text">
              <span class="mk-menu__demo-title">Book a walkthrough</span>
              <span class="mk-menu__demo-sub"
                >A free tour of Storvv with our team, about 20 minutes.</span
              >
            </span>
            <ArrowRight class="mk-menu__demo-arrow" :size="18" aria-hidden="true" />
          </button>

          <div class="mk-menu__foot mk-menu__stagger" :style="{ '--i': pageLinks.length + 2 }">
            <div class="mk-menu__actions">
              <SButton
                variant="primary"
                class="mk-btn mk-menu__cta mk-menu__cta--main"
                :to="signupUrl"
              >
                Start free
                <span class="mk-menu__cta-arrow" aria-hidden="true">
                  <ArrowRight :size="16" :stroke-width="2.25" />
                </span>
              </SButton>
              <SButton variant="secondary" class="mk-btn mk-menu__cta" :to="signinUrl"
                >Sign in</SButton
              >
            </div>
            <p class="mk-menu__note">Free forever for one store. No card needed.</p>
          </div>
        </div>
      </div>
    </Transition>

    <main>
      <slot />
    </main>

    <MkFooter />

    <ClientOnly>
      <BookWalkthroughDialog />
    </ClientOnly>

    <div
      v-if="!cookiesAccepted && !menuOpen"
      class="mk-cookie"
      role="region"
      aria-label="Cookie notice"
    >
      <p>
        We use essential cookies to keep you signed in, and analytics cookies to improve Storvv.
        <NuxtLink to="/privacy" class="mk-link mk-cookie__more">Learn more</NuxtLink>
      </p>
      <div class="mk-cookie__actions">
        <SButton variant="ghost" class="mk-cookie__btn" @click="chooseCookies('essential')">
          Essential only
        </SButton>
        <SButton variant="secondary" class="mk-cookie__btn" @click="chooseCookies('all')">
          Accept all
        </SButton>
      </div>
    </div>

    <!-- Chat on WhatsApp; waits for the cookie choice so the two never overlap -->
    <MkWhatsappChat v-if="cookiesAccepted && !menuOpen" />

    <Transition name="mk-fade">
      <div v-if="showBackToTop && cookiesAccepted" class="mk-to-top">
        <SIconButton label="Back to top" variant="secondary" @click="scrollToTop">
          <ArrowUp :size="18" aria-hidden="true" />
        </SIconButton>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import '~/assets/css/marketing.css'
import '~/assets/css/marketing-home.css'
import '~/assets/css/marketing-future.css'
// The current design system (tokens and shared parts), scoped under .mv on the root below
import '~/assets/css/marketing-v2.css'
import { computed, nextTick, onBeforeMount, onMounted, onUnmounted, ref, watch } from 'vue'
import {
  ArrowRight,
  ArrowUp,
  CalendarDays,
  ChevronRight,
  LifeBuoy,
  ShieldCheck,
  Sparkles,
  Store,
  Tag,
} from '~/icons'
import SButton from '~/components/s/SButton.vue'
import SIconButton from '~/components/s/SIconButton.vue'
import MkFeatureMenu from '~/components/marketing/MkFeatureMenu.vue'
import MkFooter from '~/components/marketing/MkFooter.vue'
import MkProductMenu from '~/components/marketing/MkProductMenu.vue'
import MkTopBar from '~/components/marketing/MkTopBar.vue'
import { TOP_BAR_DISMISS_KEY } from '~/utils/marketing-top-bar'
import BookWalkthroughDialog from '~/components/demo/BookWalkthroughDialog.vue'
import { useWalkthrough } from '~/composables/useWalkthrough'
import { useTheme } from '~/composables/useTheme'
import { useSectionScroll } from '~/composables/useSectionScroll'
import { useSmoothScroll } from '~/composables/useSmoothScroll'
import { useCardSpotlight } from '~/composables/useCardSpotlight'
import {
  useMarketingLogo,
  useMarketingReveal,
  usePagePrimaryInView,
  useMarketingSigninUrl,
  useMarketingSignupUrl,
} from '~/composables/useMarketingSite'
import { readCookieChoice, saveCookieChoice, type CookieChoice } from '~/utils/cookie-consent'
import MkWhatsappChat from '~/components/marketing/MkWhatsappChat.vue'

const route = useRoute()
const signupUrl = useMarketingSignupUrl()
const walkthrough = useWalkthrough()

function bookFromMenu() {
  menuOpen.value = false
  walkthrough.open('landing_menu')
}

// "?walkthrough=1" on any page opens the walkthrough form, so plain links can offer it.
// "?walkthrough=demo" is where the closed demo sends visitors.
const router = useRouter()
watch(
  () => route.query.walkthrough,
  (value) => {
    if (!import.meta.client || (value !== '1' && value !== 'demo')) return
    walkthrough.open(value === 'demo' ? 'demo_closed' : 'landing_cta')
    const { walkthrough: _drop, ...rest } = route.query
    void router.replace({ query: rest, hash: route.hash })
  },
  { immediate: true }
)
const signinUrl = useMarketingSigninUrl()
const logoSrc = useMarketingLogo()
/** Over the home hero photo the header uses the white logo, in either theme. */
// Stays on while the header is over the photo, so scrolling never flips its colours mid-photo
const headerOverPhoto = ref(true)
/** Pages that open on a dark hero, where the header goes white. */
const PHOTO_HERO_PATHS = [
  // Only the home page opens on a dark photo; the other pages have light heroes
  '/',
]
const headerOverlay = computed(
  () => PHOTO_HERO_PATHS.includes(route.path) && headerOverPhoto.value && !menuOpen.value
)
const headerLogo = computed(() =>
  headerOverlay.value ? '/brand/storvv-logo-reversed.svg' : logoSrc.value
)
const { scrollToSection, scrollToTop, goToSection } = useSectionScroll()
const { actualTheme, initTheme, applyTheme } = useTheme()
useMarketingReveal()

/*
 * Before first paint: apply the saved theme and hide a dismissed top bar, so server-rendered
 * pages never flash light-then-dark or show a bar the visitor already closed.
 */
useHead({
  // "only light" stops Chrome and Samsung Internet from forcing dark. Brave's Night Mode on
  // iOS (built on Dark Reader) ignores that and recolours the page (dark logo text, empty
  // cards), so opt out of Dark Reader too.
  meta: [
    { name: 'color-scheme', content: 'only light' },
    { name: 'darkreader-lock', content: 'true' },
  ],
  script: [
    {
      key: 'mk-prepaint',
      tagPosition: 'head',
      innerHTML: `(function(){try{var h=document.documentElement;h.dataset.lightOnly='1';h.classList.remove('dark');h.style.colorScheme='only light';var m=document.getElementById('theme-color-meta');if(m)m.setAttribute('content','#ffffff');if(localStorage.getItem('${TOP_BAR_DISMISS_KEY}'))h.classList.add('mk-topbar-off')}catch(e){}})();`,
    },
  ],
})

const smoothScroll = useSmoothScroll()
useCardSpotlight()
const primaryInView = usePagePrimaryInView()

/* The icon, colour and hint show only in the phone menu */
const pageLinks = [
  {
    label: 'Features',
    to: '/features',
    icon: Sparkles,
    color: '#16a34a',
    hint: 'Every tool, area by area',
  },
  {
    label: 'Pricing',
    to: '/pricing',
    icon: Tag,
    color: '#ea580c',
    hint: 'Free for your first store',
  },
  {
    label: 'Security',
    to: '/security',
    icon: ShieldCheck,
    color: '#7c3aed',
    hint: 'Roles, sign-in and your data',
  },
  { label: 'Help', to: '/help', icon: LifeBuoy, color: '#e11d48', hint: 'Guides and answers' },
]

/** The marketing site is light only (see stores/theme.ts); the app keeps the visitor's choice. */
function setLightOnly(on: boolean) {
  const html = document.documentElement
  if (on) html.dataset.lightOnly = '1'
  else delete html.dataset.lightOnly
  applyTheme()
}

function syncThemeColor() {
  const meta = document.getElementById('theme-color-meta')
  // The body is see-through, so its colour would read as black: the site is light only
  if (meta) meta.setAttribute('content', '#ffffff')
}

const menuOpen = ref(false)
const menuEl = ref<HTMLElement | null>(null)
const burgerEl = ref<HTMLButtonElement | null>(null)
const headerScrolled = ref(false)
/** Past the top of the page on wide screens: the floating pill nav takes over */
const pillShown = ref(false)

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])'

function focusFirstMenuItem() {
  menuEl.value?.querySelector<HTMLElement>('.mk-menu__link')?.focus({ preventScroll: true })
}

/* The burger stays above the sheet, so it is part of the focus loop and Tab never leaves the menu */
function onMenuKeydown(event: KeyboardEvent) {
  if (event.key !== 'Tab' || !menuEl.value || !burgerEl.value) return
  const items = [burgerEl.value, ...menuEl.value.querySelectorAll<HTMLElement>(FOCUSABLE)]
  const first = items[0]!
  const last = items[items.length - 1]!
  if (event.shiftKey && document.activeElement === menuEl.value.querySelector(FOCUSABLE)) {
    event.preventDefault()
    first.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first.focus()
  }
}

function onBurgerKeydown(event: KeyboardEvent) {
  if (!menuOpen.value || event.key !== 'Tab') return
  const items = menuEl.value ? [...menuEl.value.querySelectorAll<HTMLElement>(FOCUSABLE)] : []
  if (!items.length) return
  event.preventDefault()
  ;(event.shiftKey ? items[items.length - 1]! : items[0]!).focus()
}

function onDocumentKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && menuOpen.value) menuOpen.value = false
}
const showBackToTop = ref(false)
const cookiesAccepted = ref(true)

function openSection(id: string) {
  menuOpen.value = false
  goToSection(id)
}

/** Visitor's cookie choice; analytics stays off unless they accept all (see 01.firebase.client). */
function chooseCookies(choice: CookieChoice) {
  cookiesAccepted.value = true
  saveCookieChoice(choice)
}

function onScroll() {
  headerScrolled.value = window.scrollY > 8
  const stage = document.querySelector('.mkh__stage, .mk-hero--page')
  headerOverPhoto.value = !!stage && stage.getBoundingClientRect().bottom > 80
  pillShown.value = window.scrollY > 240
  showBackToTop.value = window.scrollY > 800
}

let desktopQuery: MediaQueryList | null = null
function closeMenuOnDesktop() {
  if (desktopQuery?.matches) menuOpen.value = false
}

watch(actualTheme, () => requestAnimationFrame(syncThemeColor))

watch(
  () => route.path,
  () => {
    menuOpen.value = false
    nextTick(onScroll)
  }
)

// The layout stays mounted across client-side navigation, so hash links from other pages
// (e.g. `/#faq`) scroll here once the new page has rendered.
watch(
  () => route.fullPath,
  () => {
    if (!route.hash) return
    setTimeout(() => scrollToSection(route.hash.slice(1)), 150)
  }
)

watch(menuOpen, (open, wasOpen) => {
  document.body.style.overflow = open ? 'hidden' : ''
  if (open) smoothScroll.lock()
  else smoothScroll.unlock()
  if (!open && wasOpen && menuEl.value?.contains(document.activeElement)) {
    void nextTick(() => burgerEl.value?.focus({ preventScroll: true }))
  }
})

onBeforeMount(() => setLightOnly(true))

onMounted(() => {
  initTheme()
  setLightOnly(true)
  syncThemeColor()
  desktopQuery = window.matchMedia('(min-width: 900px)')
  desktopQuery.addEventListener('change', closeMenuOnDesktop)
  cookiesAccepted.value = readCookieChoice() !== null
  if (window.location.hash) {
    const id = window.location.hash.slice(1)
    setTimeout(() => scrollToSection(id), 100)
  }
  window.addEventListener('scroll', onScroll, { passive: true })
  document.addEventListener('keydown', onDocumentKeydown)
  onScroll()
})

onUnmounted(() => {
  // Leaving for the app: its own light or dark theme comes back.
  setLightOnly(false)
  document.body.style.overflow = ''
  desktopQuery?.removeEventListener('change', closeMenuOnDesktop)
  window.removeEventListener('scroll', onScroll)
  document.removeEventListener('keydown', onDocumentKeydown)
})
</script>
