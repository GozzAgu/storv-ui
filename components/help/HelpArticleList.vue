<template>
  <div class="s-help__articles">
    <article
      v-for="(article, idx) in articles"
      :key="article.title"
      class="s-help__article"
      :data-open="isOpen(categoryId, idx) || undefined"
    >
      <h3 class="s-help__article-heading">
        <button
          :id="`${articleId(idx)}-btn`"
          type="button"
          class="s-help__article-toggle"
          :aria-expanded="isOpen(categoryId, idx)"
          :aria-controls="articleId(idx)"
          @click="emit('toggle', categoryId, idx)"
        >
          <span class="s-help__article-title" v-html="highlight(article.title, search)" />
          <ChevronDown
            class="s-help__article-chevron"
            :size="18"
            :stroke-width="1.75"
            aria-hidden="true"
          />
        </button>
      </h3>
      <div
        v-show="isOpen(categoryId, idx)"
        :id="articleId(idx)"
        class="s-help__article-body"
        role="region"
        :aria-labelledby="`${articleId(idx)}-btn`"
      >
        <p v-for="(para, pIdx) in article.body" :key="pIdx" v-html="highlight(para, search)" />
        <div v-if="article.bullets?.length" class="s-help__note">
          <p class="s-help__note-label">Good to know</p>
          <ul>
            <li
              v-for="(bullet, bIdx) in article.bullets"
              :key="bIdx"
              v-html="highlight(bullet, search)"
            />
          </ul>
        </div>
      </div>
    </article>
  </div>
</template>

<script setup lang="ts">
import { ChevronDown } from '~/icons'
import type { DashboardHelpCategory } from '~/utils/dashboard-help-content'

/** One topic's questions as an accordion. `highlight` escapes text before marking matches. */
const props = defineProps<{
  categoryId: string
  articles: DashboardHelpCategory['articles']
  search: string
  isOpen: (categoryId: string, idx: number) => boolean
  highlight: (text: string, needle: string) => string
}>()

const emit = defineEmits<{ toggle: [categoryId: string, idx: number] }>()

const articleId = (idx: number) => `${props.categoryId}-article-${idx}`
</script>
