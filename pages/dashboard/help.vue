<template>
  <div class="ds-root s-c s-page s-help">
    <!-- A calm header: one question and one search box -->
    <header class="s-help__hero">
      <h1 class="s-help__hero-title">How can we help?</h1>
      <p class="s-help__hero-lede">Search a question, or pick a topic below.</p>
      <SSearch
        v-model="searchQuery"
        class="s-help__hero-search"
        placeholder="Try “refund”, “add staff” or “transfer”"
        label="Search help topics"
      />
    </header>

    <!-- Searching: matching articles, grouped by topic -->
    <template v-if="trimmedSearch">
      <SCard v-if="filteredCategories.length === 0">
        <SEmptyState
          title="No answers found"
          :description="`Nothing matches “${trimmedSearch}”. Try another word, or ask us on WhatsApp.`"
        >
          <template #icon><SearchX :size="24" :stroke-width="1.75" aria-hidden="true" /></template>
          <template #actions>
            <SButton variant="secondary" @click="searchQuery = ''">Clear search</SButton>
          </template>
        </SEmptyState>
      </SCard>
      <div v-else class="s-help__sections">
        <p class="s-help__results" role="status">
          {{ resultCount }} {{ resultCount === 1 ? 'answer' : 'answers' }} for “{{ trimmedSearch }}”
        </p>
        <section
          v-for="cat in filteredCategories"
          :id="cat.id"
          :key="cat.id"
          class="s-help__section"
          :aria-labelledby="`${cat.id}-title`"
        >
          <header class="s-help__section-head">
            <span class="s-help__section-icon" aria-hidden="true">
              <component :is="cat.webIcon" :size="18" :stroke-width="1.75" />
            </span>
            <h2 :id="`${cat.id}-title`" class="s-help__section-title">{{ cat.label }}</h2>
          </header>
          <HelpArticleList
            :category-id="cat.id"
            :articles="cat.articles"
            :search="trimmedSearch"
            :is-open="isOpen"
            :highlight="highlightText"
            @toggle="toggleArticle"
          />
        </section>
      </div>
    </template>

    <!-- One topic open: its articles, with a way back -->
    <section
      v-else-if="openCategory"
      class="s-help__topic-view"
      :aria-labelledby="`${openCategory.id}-title`"
    >
      <button type="button" class="s-help__back" @click="openTopic(null)">
        <ArrowLeft :size="16" :stroke-width="2" aria-hidden="true" />
        All topics
      </button>
      <header class="s-help__section-head">
        <span class="s-help__section-icon" aria-hidden="true">
          <component :is="openCategory.webIcon" :size="20" :stroke-width="1.75" />
        </span>
        <div>
          <h2 :id="`${openCategory.id}-title`" class="s-help__section-title">
            {{ openCategory.label }}
          </h2>
          <p class="s-help__section-blurb">{{ openCategory.summary }}</p>
        </div>
      </header>
      <HelpArticleList
        :category-id="openCategory.id"
        :articles="openCategory.articles"
        search=""
        :is-open="isOpen"
        :highlight="highlightText"
        @toggle="toggleArticle"
      />
    </section>

    <!-- Start: every topic as a card -->
    <ul v-else class="s-help__grid" aria-label="Help topics">
      <li v-for="cat in categories" :key="cat.id">
        <button type="button" class="s-help__card" @click="openTopic(cat.id)">
          <span class="s-help__card-icon" aria-hidden="true">
            <component :is="cat.webIcon" :size="20" :stroke-width="1.75" />
          </span>
          <span class="s-help__card-title">{{ cat.label }}</span>
          <span class="s-help__card-text">{{ cat.summary }}</span>
          <span class="s-help__card-count">
            {{ cat.articles.length }} {{ cat.articles.length === 1 ? 'article' : 'articles' }}
            <ArrowRight :size="14" :stroke-width="2" aria-hidden="true" />
          </span>
        </button>
      </li>
    </ul>

    <!-- Always at the foot: a person to ask, and the tour -->
    <aside class="s-help__contact" aria-label="More help">
      <div class="s-help__contact-text">
        <p class="s-help__contact-title">Still need help?</p>
        <p class="s-help__contact-lede">Chat with the Storvv team, or take the tour again.</p>
      </div>
      <div class="s-help__contact-actions">
        <SButton variant="primary" :to="whatsappUrl" target="_blank" rel="noopener">
          <template #leading>
            <MessageCircle :size="16" :stroke-width="2" aria-hidden="true" />
          </template>
          Chat on WhatsApp
        </SButton>
        <SButton variant="secondary" :loading="isReplayingTour" @click="replayDashboardTour">
          Replay tour
        </SButton>
      </div>
    </aside>
  </div>
</template>

<script setup lang="ts">
import type { Component } from 'vue'
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  BarChart3,
  Building2,
  LayoutGrid,
  MessageCircle,
  Megaphone,
  Package,
  Receipt,
  SearchX,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserRound,
} from '~/icons'
import SButton from '~/components/s/SButton.vue'
import SCard from '~/components/s/SCard.vue'
import SEmptyState from '~/components/s/SEmptyState.vue'
import HelpArticleList from '~/components/help/HelpArticleList.vue'
import SSearch from '~/components/s/SSearch.vue'
import { useUser } from '~/composables/useUser'
import { useAuthStore } from '~/stores/auth'
import { useUserStore } from '~/stores/user'
import { useAppToast } from '~/composables/useAppToast'
import { storvvWhatsappLink } from '~/utils/storvv-whatsapp'
import {
  dashboardHelpCategories,
  type DashboardHelpCategory,
  type DashboardHelpCategoryId,
} from '~/utils/dashboard-help-content'
definePageMeta({
  layout: 'dashboard',
})

useHead({
  title: 'Help center - Storvv',
})

const { resetTutorial } = useUser()
const authStore = useAuthStore()
const userStore = useUserStore()
const toast = useAppToast()
const isReplayingTour = ref(false)

async function replayDashboardTour() {
  const uid = authStore.currentUser?.uid
  if (!uid) return

  isReplayingTour.value = true
  try {
    await resetTutorial(uid)
    if (userStore.userData) {
      userStore.userData = {
        ...userStore.userData,
        hasCompletedTutorial: false,
      }
    }
    toast.success('Opening your dashboard tour')
    await router.push('/dashboard?tutorial=replay')
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Could not restart the tour'
    toast.error(message)
  } finally {
    isReplayingTour.value = false
  }
}

type Category = DashboardHelpCategory & { webIcon: Component; label: string; summary: string }

/*
 * How each topic shows on the page: a plain name, one short line and an icon, in the order a
 * shop owner needs them. Getting started first; what's new and the mobile app last.
 */
const TOPICS: Array<{
  id: DashboardHelpCategoryId
  label: string
  summary: string
  icon: Component
}> = [
  {
    id: 'getting-started',
    label: 'Getting started',
    summary: 'Set up your shop and learn who can do what.',
    icon: Sparkles,
  },
  {
    id: 'inventory',
    label: 'Inventory',
    summary: 'Categories, products, serial numbers and stock.',
    icon: Package,
  },
  {
    id: 'sales-receipts-customers',
    label: 'Sales & customers',
    summary: 'Selling, receipts, refunds and customer balances.',
    icon: Receipt,
  },
  {
    id: 'analytics',
    label: 'Reports',
    summary: 'Revenue, best sellers and exports.',
    icon: BarChart3,
  },
  {
    id: 'departments-staff',
    label: 'Staff & roles',
    summary: 'Add staff and choose what they can see and do.',
    icon: Building2,
  },
  {
    id: 'multi-store',
    label: 'Branches & transfers',
    summary: 'Run more than one shop and move stock between them.',
    icon: ArrowLeftRight,
  },
  {
    id: 'settings-subscription',
    label: 'Plans & settings',
    summary: 'Your plan, billing and shop settings.',
    icon: Settings,
  },
  {
    id: 'profile-notifications',
    label: 'Profile & security',
    summary: 'Your details, password and notifications.',
    icon: UserRound,
  },
  {
    id: 'navigation-search',
    label: 'Finding your way',
    summary: 'The menu, search and switching branches.',
    icon: LayoutGrid,
  },
  {
    id: 'activity-logs',
    label: 'Activity log',
    summary: 'See who changed what, and when.',
    icon: ShieldCheck,
  },
  {
    id: 'mobile-app',
    label: 'Mobile app',
    summary: 'Using Storvv on your phone.',
    icon: Smartphone,
  },
  {
    id: 'recent-updates',
    label: 'What’s new',
    summary: 'The latest changes to Storvv.',
    icon: Megaphone,
  },
]

const categories: Category[] = TOPICS.flatMap((topic) => {
  const category = dashboardHelpCategories.find((c) => c.id === topic.id)
  return category
    ? [{ ...category, webIcon: topic.icon, label: topic.label, summary: topic.summary }]
    : []
})

const whatsappUrl = storvvWhatsappLink('Hi Storvv, I need help with my account.')

const router = useRouter()

const searchQuery = ref('')

const trimmedSearch = computed(() => searchQuery.value.trim())

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

const WEB_MARK_CLASS = 's-help__mark'

/** Safe for v-html: escapes source text, wraps case-insensitive query matches in <mark>. */
function highlightText(text: string, needle: string, markClass = WEB_MARK_CLASS): string {
  const escaped = escapeHtml(text)
  const q = needle.trim()
  if (!q) {
    return escaped
  }
  const qEscaped = escapeHtml(q)
  const re = new RegExp(escapeRegExp(qEscaped), 'gi')
  return escaped.replace(re, (m) => `<mark class="${markClass}">${m}</mark>`)
}

function textMatches(haystack: string, needle: string): boolean {
  return haystack.toLowerCase().includes(needle.toLowerCase())
}

const filteredCategories = computed(() => {
  const n = searchQuery.value.trim()
  if (!n) {
    return categories
  }

  return categories
    .map((cat) => {
      const catText = `${cat.label} ${cat.summary} ${cat.title}`
      const articles = cat.articles.filter((a) => {
        const inTitle = textMatches(a.title, n)
        const inBody = a.body.some((p) => textMatches(p, n))
        const inBullets = a.bullets?.some((b) => textMatches(b, n)) ?? false
        return inTitle || inBody || inBullets
      })
      const catMatch = textMatches(catText, n)
      if (articles.length > 0) {
        return { ...cat, articles }
      }
      if (catMatch) {
        return cat
      }
      return null
    })
    .filter((c): c is Category => c !== null)
})

const resultCount = computed(() =>
  filteredCategories.value.reduce((sum, cat) => sum + cat.articles.length, 0)
)

/** Articles the reader expanded. While searching every match starts expanded instead. */
const openArticles = ref(new Set<string>())
const collapsedMatches = ref(new Set<string>())

watch(trimmedSearch, () => {
  collapsedMatches.value = new Set()
})

function articleId(catId: string, idx: number) {
  return `${catId}-article-${idx}`
}

function isOpen(catId: string, idx: number) {
  const id = articleId(catId, idx)
  return trimmedSearch.value ? !collapsedMatches.value.has(id) : openArticles.value.has(id)
}

function toggleArticle(catId: string, idx: number) {
  const id = articleId(catId, idx)
  const target = trimmedSearch.value ? collapsedMatches : openArticles
  const next = new Set(target.value)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  target.value = next
}

/** The topic being read, kept in the address (#inventory) so it can be shared and reloaded. */
const openTopicId = ref<string | null>(null)
const openCategory = computed(() => categories.find((c) => c.id === openTopicId.value) ?? null)

function openTopic(id: string | null) {
  openTopicId.value = id
  router.replace({ hash: id ? `#${id}` : '' })
  if (import.meta.client) window.scrollTo({ top: 0, behavior: 'smooth' })
}

onMounted(() => {
  const id = window.location.hash.slice(1)
  if (id && categories.some((c) => c.id === id)) openTopicId.value = id
})
</script>
