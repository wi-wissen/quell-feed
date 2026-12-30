<template>
  <AppPage is-root is-bare width="max-w-3xl" :refresh="refresh">
    <template #head>
      <ListHead
        v-model:query="query"
        :title="$t('nav.feed')"
        :placeholder="$t('list.searchFeeds')"
        add-path="/add/feed"
      >
        <!-- Nobody pulls down with a mouse. -->
        <IconButton
          v-if="layout.wide"
          :label="$t('refresh.now')"
          :disabled="$store.refreshing"
          @click="refresh"
        >
          <AppSpinner v-if="$store.refreshing" />
          <AppIcon v-else name="refresh" :label="$t('refresh.now')" />
        </IconButton>
      </ListHead>
    </template>

    <div
      v-if="$store.feeds.length > 1"
      class="mb-1 flex gap-2 overflow-x-auto px-5 pb-2 [scrollbar-width:none] roomy:flex-wrap"
      role="group"
      :aria-label="$t('nav.feed')"
    >
      <button
        v-for="feed in [{ id: null, title: $t('list.all') }, ...$store.feeds]"
        :key="feed.id"
        type="button"
        :aria-pressed="activeFeedId === feed.id"
        :class="[
          'h-9 flex-none rounded-full px-4 text-[0.9375rem]',
          activeFeedId === feed.id ? 'bg-fill font-semibold text-on-fill' : 'bg-surface text-muted',
        ]"
        @click="feedId = feed.id"
      >
        {{ feed.title }}
      </button>
    </div>

    <EmptyState
      v-if="articles.length === 0 && !$store.refreshing"
      :icon="$store.feeds.length ? 'news' : 'rss'"
      :text="emptyText"
    />
    <div v-else class="divide-y">
      <ArticleCard
        v-for="article in articles"
        :key="article.id"
        :article="article"
        :source-label="$store.getSourceLabel(article)"
        :quelled="Boolean(article.isQuelled)"
      />
    </div>

    <!-- The filter hides articles, so the list says that it did — and lets you look. -->
    <p v-if="$store.quelledCount > 0" class="p-6 text-center text-sm text-muted">
      {{ $t('feed.quelledCount', $store.quelledCount) }}
      <button
        type="button"
        class="px-2 py-3 font-semibold text-accent"
        @click="$store.setShowQuelled(!$store.settings.showQuelled)"
      >
        {{ $t($store.settings.showQuelled ? 'feed.hideQuelled' : 'feed.showQuelled') }}
      </button>
    </p>
  </AppPage>
</template>

<script>
import ArticleCard from '../components/ArticleCard.vue'
import EmptyState from '../components/EmptyState.vue'
import ListHead from '../components/ListHead.vue'
import { layout } from '../utils/layout.js'
import { matchesQuery } from '../utils/listSearch.js'
import { showToast } from '../utils/ui.js'

export default {
  name: 'FeedPage',

  components: { ArticleCard, EmptyState, ListHead },

  data() {
    return {
      layout,
      query: '',
      // The feed the list is narrowed to; null shows all of them.
      feedId: null,
    }
  },

  computed: {
    // A feed can be unsubscribed while it is selected — then the list shows all again.
    activeFeedId() {
      return this.$store.feeds.some(feed => feed.id === this.feedId) ? this.feedId : null
    },
    articles() {
      return this.$store.feedArticles.filter(
        a =>
          (this.activeFeedId === null || a.feedId === this.activeFeedId) &&
          matchesQuery(a, this.$store.getSourceLabel(a), this.query),
      )
    },
    emptyText() {
      if (this.query) return this.$t('list.noResults')
      return this.$t(this.$store.feeds.length ? 'feed.noArticles' : 'feed.empty')
    },
  },

  methods: {
    async refresh() {
      if (!navigator.onLine) {
        showToast(this.$t('refresh.offline'))
        return
      }
      try {
        await this.$store.refreshAll()
      } catch {
        showToast(this.$t('refresh.error'))
      }
    },
  },
}
</script>
