<template>
  <AppPage beside-list :title="$t('settings.sections.data.title')">
    <SettingsGroup :title="`OPML · ${$t('settings.feeds')}`">
      <SettingsRow icon="file-import" :title="$t('settings.importOpml')" @click="importOpml" />
      <SettingsRow
        icon="file-export"
        :title="$t('settings.exportOpml')"
        :text="feedCount === 0 ? $t('settings.noFeeds') : $t('settings.feedCount', { n: feedCount })"
        @click="exportOpmlFile"
      />
    </SettingsGroup>

    <SettingsGroup :title="$t('settings.bookmarks')">
      <SettingsRow icon="file-import" :title="$t('settings.importBookmarks')" @click="importBookmarks" />
      <SettingsRow
        icon="file-export"
        :title="$t('settings.exportBookmarks')"
        :text="
          savedCount === 0 ? $t('settings.noBookmarks') : $t('settings.bookmarkCount', { n: savedCount })
        "
        @click="exportBookmarksFile"
      />
    </SettingsGroup>

    <!-- Archive — the same bookmark format, its own file: a round trip restores
         each article onto the shelf it came from. -->
    <SettingsGroup :title="$t('list.archive')" :hint="$t('settings.bookmarksHint')">
      <SettingsRow icon="file-import" :title="$t('settings.importArchive')" @click="importArchive" />
      <SettingsRow
        icon="file-export"
        :title="$t('settings.exportArchive')"
        :text="
          archiveCount === 0 ? $t('settings.noArchive') : $t('settings.archiveCount', { n: archiveCount })
        "
        @click="exportArchiveFile"
      />
    </SettingsGroup>

    <input ref="opmlInput" type="file" accept=".opml,application/xml,text/xml" hidden @change="onOpmlFile" />
    <input ref="bookmarksInput" type="file" accept=".html,.htm,text/html" hidden @change="onBookmarksFile" />
    <input ref="archiveInput" type="file" accept=".html,.htm,text/html" hidden @change="onArchiveFile" />
  </AppPage>
</template>

<script>
import { Share } from '@capacitor/share'
import { showToast } from '../../utils/ui.js'
import { exportOpml, parseOpml } from '@quell-feed/core/opml.js'

export default {
  name: 'DataSettings',

  computed: {
    feedCount() {
      return this.$store.feeds.length
    },
    savedCount() {
      return this.$store.savedArticles.length
    },
    archiveCount() {
      return this.$store.archivedArticles.length
    },
  },

  methods: {
    importOpml() {
      this.$refs.opmlInput.click()
    },
    async onOpmlFile(event) {
      const file = event.target.files[0]
      event.target.value = ''
      if (!file) return

      const items = parseOpml(await file.text())
      let added = 0
      for (const item of items) {
        try {
          await this.$store.addFeed(item.url)
          added++
        } catch {
          // already subscribed, or the feed no longer resolves — skip it
        }
      }
      this.toast(this.$t('settings.opmlImported', { n: added }))
    },
    async exportOpmlFile() {
      await this.shareFile(exportOpml(this.$store.feeds), 'quellfeed-feeds.opml', 'application/xml')
    },

    importBookmarks() {
      this.$refs.bookmarksInput.click()
    },
    async onBookmarksFile(event) {
      const file = event.target.files[0]
      event.target.value = ''
      if (!file) return

      const { imported, skipped } = await this.$store.importBookmarks(await file.text())
      this.toast(this.$t('settings.bookmarksImported', { imported, skipped }))
    },
    async exportBookmarksFile() {
      await this.shareFile(this.$store.exportReadingList(), 'quellfeed-reading-list.html', 'text/html')
    },

    importArchive() {
      this.$refs.archiveInput.click()
    },
    async onArchiveFile(event) {
      const file = event.target.files[0]
      event.target.value = ''
      if (!file) return

      const { imported, skipped } = await this.$store.importBookmarks(await file.text(), { archive: true })
      this.toast(this.$t('settings.bookmarksImported', { imported, skipped }))
    },
    async exportArchiveFile() {
      await this.shareFile(this.$store.exportArchive(), 'quellfeed-archive.html', 'text/html')
    },

    /**
     * Hands a generated file to the share sheet, falling back to a browser download.
     *
     * KNOWN GAP: on native Android a blob: URL is not a shareable file — that needs
     * @capacitor/filesystem to write a real file and share its URI. Works in the web
     * build (download fallback); revisit when the Android build lands.
     */
    async shareFile(content, filename, mimeType) {
      const blob = new Blob([content], { type: mimeType })
      const url = URL.createObjectURL(blob)
      try {
        const { value } = await Share.canShare()
        if (!value) throw new Error('unavailable')
        await Share.share({ title: filename, url, dialogTitle: filename })
      } catch {
        const a = document.createElement('a')
        a.href = url
        a.download = filename
        a.click()
      } finally {
        URL.revokeObjectURL(url)
      }
    },
    toast(text) {
      showToast(text, { timeout: 2500 })
    },
  },
}
</script>
