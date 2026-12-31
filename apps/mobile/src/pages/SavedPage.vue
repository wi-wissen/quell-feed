<template>
  <AppPage is-root is-bare width="max-w-3xl" :refresh="refresh">
    <template #head>
      <ListHead
        v-model:query="query"
        :title="$t(current.label)"
        :placeholder="$t(shelf === 'saved' ? 'list.searchSaved' : 'list.search')"
        :add-path="shelf === 'saved' ? '/add/link' : ''"
        :menu="layout.wide ? null : openShelves"
      >
        <IconButton
          :icon="oldestFirst ? 'sort-ascending' : 'sort-descending'"
          :label="$t('list.sort')"
          @click="openOrder"
        />
        <!-- Nobody pulls down with a mouse. -->
        <IconButton v-if="layout.wide" :label="$t('refresh.saved')" :disabled="isRefreshing" @click="refresh">
          <AppSpinner v-if="isRefreshing" />
          <AppIcon v-else name="refresh" :label="$t('refresh.saved')" />
        </IconButton>
      </ListHead>
    </template>

    <EmptyState v-if="found.length === 0" :icon="emptyIcon" :text="emptyText" />
    <div v-else-if="shelf === 'quotes'" class="divide-y">
      <QuoteCard
        v-for="{ article, highlight } in found"
        :key="highlight.id"
        :article="article"
        :highlight="highlight"
        :source-label="$store.getSourceLabel(article)"
      />
    </div>
    <div v-else class="divide-y">
      <ArticleCard
        v-for="article in found"
        :key="article.id"
        :article="article"
        :source-label="$store.getSourceLabel(article)"
        :context="article.isArchived ? 'archive' : 'saved'"
      />
    </div>
  </AppPage>
</template>

<script>
import ArticleCard from '../components/ArticleCard.vue'
import EmptyState from '../components/EmptyState.vue'
import ListHead from '../components/ListHead.vue'
import QuoteCard from '../components/QuoteCard.vue'
import { layout } from '../utils/layout.js'
import { matchesQuery } from '../utils/listSearch.js'
import { SHELVES } from '../utils/shelves.js'
import { syncErrorText } from '../utils/syncErrorText.js'
import { openMenu, showToast } from '../utils/ui.js'

export default {
  name: 'SavedPage',

  components: { ArticleCard, EmptyState, ListHead, QuoteCard },

  props: {
    // The id of one of the SHELVES.
    shelf: { type: String, default: 'saved' },
  },

  data() {
    return { layout, query: '', isRefreshing: false }
  },

  computed: {
    current() {
      return SHELVES.find(({ id }) => id === this.shelf)
    },
    articles() {
      const { savedArticles, favoriteArticles, archivedArticles } = this.$store
      return { saved: savedArticles, favorites: favoriteArticles, archive: archivedArticles }[this.shelf]
    },
    oldestFirst() {
      return this.$store.settings.oldestFirst
    },
    found() {
      return this.oldestFirst ? [...this.matching].reverse() : this.matching
    },
    /** Newest first, as the store has them. */
    matching() {
      if (this.shelf === 'quotes') {
        return this.$store.quotes.filter(({ article, highlight: { text, note } }) =>
          matchesQuery(article, `${this.$store.getSourceLabel(article)} ${text} ${note}`, this.query),
        )
      }
      return this.articles.filter(a => matchesQuery(a, this.$store.getSourceLabel(a), this.query))
    },
    emptyIcon() {
      if (this.query) return 'search'
      return this.current.icon
    },
    emptyText() {
      if (this.query) return this.$t('list.noResults')
      return this.$t(
        {
          saved: 'saved.empty',
          favorites: 'favorites.empty',
          quotes: 'highlight.empty',
          archive: 'archive.empty',
        }[this.shelf],
      )
    },
  },

  methods: {
    async refresh() {
      if (this.isRefreshing) return
      if (!navigator.onLine) {
        showToast(this.$t('refresh.offline'))
        return
      }
      this.isRefreshing = true
      try {
        const failed = await this.$store.refreshSaved()
        if (failed.length) {
          showToast(failed.map(failure => syncErrorText(this.$t, failure)).join('\n'), { timeout: 5000 })
        }
      } catch {
        showToast(this.$t('refresh.error'))
      } finally {
        this.isRefreshing = false
      }
    },
    openOrder(event) {
      openMenu({
        title: this.$t('list.sort'),
        anchor: event.currentTarget,
        items: [
          { label: this.$t('list.newestFirst'), icon: 'sort-descending', value: false },
          { label: this.$t('list.oldestFirst'), icon: 'sort-ascending', value: true },
        ].map(({ value, ...item }) => ({
          ...item,
          isActive: value === this.oldestFirst,
          run: () => this.$store.setOldestFirst(value),
        })),
      })
    },
    openShelves(event) {
      openMenu({
        anchor: event.currentTarget,
        items: SHELVES.map(({ id, path, icon, activeIcon, label }) => ({
          label: this.$t(label),
          icon: id === this.shelf ? activeIcon : icon,
          isActive: id === this.shelf,
          run: () => this.$router.replace(path),
        })),
      })
    },
  },
}
</script>
