<template>
  <AppPage :title="feed ? feed.title : $t('settings.feedDetail.title')">
    <!-- The guard matters: deleting the feed below removes it from the store while
         this page is still open — everything after that renders against nothing. -->
    <template v-if="feed">
      <SettingsGroup>
        <SettingsRow class="is-readable" icon="rss" :title="$t('settings.feedDetail.url')" :text="feed.url" />
      </SettingsGroup>

      <SettingsGroup :title="$t('settings.feedDetail.filterTitle')">
        <FormField
          v-model="filterPrompt"
          :lines="4"
          :label="$t('settings.feedDetail.filterLabel')"
          :placeholder="$t('settings.feedDetail.filterPlaceholder')"
          @change="persistFilter"
        />
        <template #hint>
          <p>{{ $t('settings.feedDetail.filterHint') }}</p>
          <!-- Without a key the prompt is written but dead — say so, and point at the fix. -->
          <p v-if="!$store.aiReady">
            {{ $t('settings.feedDetail.needsAiKey') }}
            <RouterLink to="/settings/ai" class="font-semibold text-accent">{{
              $t('settings.feedDetail.openAiSettings')
            }}</RouterLink>
          </p>
          <p>{{ $t('settings.feedDetail.quelledCount', { n: quelledCount }) }}</p>
        </template>
      </SettingsGroup>

      <SettingsGroup>
        <SettingsRow icon="trash" danger :title="$t('settings.deleteFeed')" @click="confirmRemoveFeed" />
      </SettingsGroup>
    </template>
  </AppPage>
</template>

<script>
import { goBack } from '../../router.js'
import { askUser, showToast } from '../../utils/ui.js'

export default {
  name: 'FeedDetailPage',

  props: {
    feedId: { type: String, required: true },
  },

  data() {
    return {
      // Local while typing; persisted on change/leave. Persisting per keystroke would
      // stamp the feed's updatedAt over and over and spam the WebDAV merge.
      filterPrompt: '',
    }
  },

  computed: {
    feed() {
      return this.$store.getFeedById(this.feedId)
    },
    quelledCount() {
      return this.$store.getQuelledCount(this.feedId)
    },
  },

  created() {
    this.filterPrompt = this.feed?.filterPrompt || ''
  },

  // Leaving while the field still has the focus is not a `change`.
  beforeUnmount() {
    this.persistFilter()
  },

  methods: {
    async persistFilter() {
      if (!this.feed) return
      await this.$store.setFeedFilterPrompt(this.feed.id, this.filterPrompt)
    },
    async confirmRemoveFeed() {
      const feed = this.feed
      if (!feed) return

      const confirmed = await askUser({
        title: this.$t('settings.deleteFeed'),
        text: this.$t('settings.deleteFeedConfirm', { title: feed.title }),
        danger: true,
      })
      if (!confirmed) return

      await this.$store.removeFeed(feed.id)
      showToast(this.$t('settings.feedDeleted', { title: feed.title }))
      goBack()
    },
  },
}
</script>
