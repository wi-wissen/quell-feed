<template>
  <AppPage is-root is-bare width="max-w-3xl">
    <template #head>
      <ListHead
        v-model:query="query"
        :title="$t('nav.saved')"
        :placeholder="$t('list.searchSaved')"
        add-path="/add/link"
      />
    </template>

    <SegmentedControl
      v-model="segment"
      class="mx-4 mb-2 roomy:w-fit"
      :label="$t('nav.saved')"
      :options="['open', 'favorites', 'archive'].map(id => ({ value: id, label: $t(`list.${id}`) }))"
    />

    <EmptyState v-if="articles.length === 0" :icon="emptyIcon" :text="emptyText" />
    <div v-else class="divide-y">
      <ArticleCard
        v-for="article in articles"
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
import { matchesQuery } from '../utils/listSearch.js'

export default {
  name: 'SavedPage',

  components: { ArticleCard, EmptyState, ListHead },

  data() {
    return {
      // 'open' is the reading list, 'archive' what was filed away from it, 'favorites' the
      // starred ones of both.
      segment: 'open',
      query: '',
    }
  },

  computed: {
    shelf() {
      const { savedArticles, favoriteArticles, archivedArticles } = this.$store
      return { open: savedArticles, favorites: favoriteArticles, archive: archivedArticles }[this.segment]
    },
    articles() {
      return this.shelf.filter(a => matchesQuery(a, this.$store.getSourceLabel(a), this.query))
    },
    emptyIcon() {
      if (this.query) return 'search'
      return { open: 'bookmark', favorites: 'star', archive: 'archive' }[this.segment]
    },
    emptyText() {
      if (this.query) return this.$t('list.noResults')
      return this.$t(
        { open: 'saved.empty', favorites: 'favorites.empty', archive: 'archive.empty' }[this.segment],
      )
    },
  },
}
</script>
