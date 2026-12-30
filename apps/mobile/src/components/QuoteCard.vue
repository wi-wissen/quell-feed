<!-- A passage somebody marked. Leads to its place in the article. -->
<template>
  <article class="group relative px-4 py-3.5 hover:bg-ink/3 active:bg-ink/5 roomy:px-5">
    <RouterLink
      :to="`/article/${encodeURIComponent(article.id)}?highlight=${encodeURIComponent(highlight.id)}`"
      :replace="layout.listBeside && Boolean($route.params.articleId)"
      class="line-clamp-6 border-l-3 border-star pl-3 leading-snug wrap-break-word after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-accent"
      >{{ highlight.text }}</RouterLink
    >
    <p v-if="highlight.note" class="mt-2 flex gap-2 text-[0.9375rem] whitespace-pre-line">
      <AppIcon name="note" class="mt-0.5 text-lg text-muted" />{{ highlight.note }}
    </p>
    <div class="mt-1 flex items-center gap-2">
      <p class="min-w-0 flex-1 truncate text-[0.8125rem] text-muted">
        {{ sourceLabel }} · {{ article.title }}
      </p>
      <IconButton
        icon="dots"
        class="relative z-1 -mr-2 text-muted mouse:size-9!"
        :label="$t('article.more')"
        @click="openHighlightMenu($store, $t, article.id, highlight, $event.currentTarget)"
      />
    </div>
  </article>
</template>

<script>
import { openHighlightMenu } from '../utils/highlightActions.js'
import { layout } from '../utils/layout.js'

export default {
  name: 'QuoteCard',

  props: {
    article: { type: Object, required: true },
    highlight: { type: Object, required: true },
    sourceLabel: { type: String, default: '' },
  },

  data() {
    return { layout }
  },

  methods: { openHighlightMenu },
}
</script>
