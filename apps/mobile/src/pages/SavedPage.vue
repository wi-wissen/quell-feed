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
      class="mx-5 mb-2 roomy:w-fit"
      :label="$t('nav.saved')"
      :options="['open', 'archive'].map(id => ({ value: id, label: $t(`list.${id}`) }))"
    />

    <EmptyState v-if="articles.length === 0" :icon="emptyIcon" :text="emptyText" />
    <div v-else class="divide-y">
      <ArticleCard
        v-for="article in articles"
        :key="article.id"
        :article="article"
        :source-label="$store.getSourceLabel(article)"
        :context="segment === 'archive' ? 'archive' : 'saved'"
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
      // 'open' is the reading list, 'archive' what was filed away from it.
      segment: 'open',
      query: '',
    }
  },

  computed: {
    shelf() {
      return this.segment === 'archive' ? this.$store.archivedArticles : this.$store.savedArticles
    },
    articles() {
      return this.shelf.filter(a => matchesQuery(a, this.$store.getSourceLabel(a), this.query))
    },
    emptyIcon() {
      if (this.query) return 'search'
      return this.segment === 'archive' ? 'archive' : 'bookmark'
    },
    emptyText() {
      if (this.query) return this.$t('list.noResults')
      return this.$t(this.segment === 'archive' ? 'archive.empty' : 'saved.empty')
    },
  },
}
</script>
