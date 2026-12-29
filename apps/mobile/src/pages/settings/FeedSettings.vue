<template>
  <AppPage beside-list :title="$t('settings.sections.feeds.title')">
    <SettingsGroup>
      <SettingsRow icon="plus" to="/add/feed" :title="$t('add.feed')" />
    </SettingsGroup>
    <SettingsGroup :title="$t('settings.feeds')" :hint="feeds.length ? '' : $t('settings.noFeeds')">
      <SettingsRow
        v-for="feed in feeds"
        :key="feed.id"
        icon="rss"
        :to="`/settings/feeds/${encodeURIComponent(feed.id)}`"
        :title="feed.title"
        :text="`${feed.url} · ${formatLastFetched(feed.lastFetched)}`"
      />
    </SettingsGroup>
  </AppPage>
</template>

<script>
export default {
  name: 'FeedSettings',

  computed: {
    feeds() {
      return this.$store.feeds
    },
  },

  methods: {
    formatLastFetched(iso) {
      if (!iso) return this.$t('settings.never')
      return new Date(iso).toLocaleString(undefined, {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
    },
  },
}
</script>
