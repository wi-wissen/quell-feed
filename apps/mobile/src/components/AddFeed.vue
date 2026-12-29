<template>
  <form class="mt-4" @submit.prevent="searchFeeds">
    <FormField
      :model-value="url"
      :label="$t('addFeed.label')"
      :placeholder="$t('addFeed.placeholder')"
      name="feed"
      inputmode="url"
      autocomplete="off"
      @update:model-value="onUrlInput"
    />
    <p v-if="errorMsg" class="text-sm text-danger" role="alert">{{ errorMsg }}</p>
    <p v-else class="text-sm text-muted">{{ $t(loading ? 'addFeed.searching' : 'addFeed.hint') }}</p>

    <AppButton
      type="submit"
      look="fill"
      class="mt-6 w-full"
      :disabled="!url.trim() || loading"
      :busy="loading"
    >
      {{ $t('addFeed.add') }}
    </AppButton>

    <SettingsGroup
      v-if="candidates.length && !loading"
      :title="$t('addFeed.multiple', { n: candidates.length })"
    >
      <SettingsRow
        v-for="candidate in candidates"
        :key="candidate.url"
        icon="rss"
        :title="candidate.title"
        :text="candidate.url"
        @click="addFeed(candidate.url)"
      />
    </SettingsGroup>
  </form>
</template>

<script>
import { askForWebAccess } from '../utils/target.js'
import { goBack } from '../router.js'
import { discoverFeeds } from '../utils/feedParser.js'

export default {
  name: 'AddFeed',

  props: {
    // Set when a link shared from another app looked like a feed. The URL is already
    // known, so the search runs straight away — retyping it would be absurd.
    initialUrl: {
      type: String,
      default: '',
    },
  },

  data() {
    return {
      url: this.initialUrl || '',
      loading: false,
      errorMsg: null,
      candidates: [],
    }
  },

  mounted() {
    if (this.initialUrl) this.searchFeeds()
  },

  methods: {
    onUrlInput(url) {
      this.url = url
      this.candidates = []
      this.errorMsg = null
    },

    async searchFeeds() {
      const input = this.url.trim()
      if (!input || this.loading) return
      await askForWebAccess()

      this.loading = true
      this.errorMsg = null
      this.candidates = []

      try {
        const found = await discoverFeeds(input)

        if (found.length === 0) {
          this.errorMsg = this.$t('addFeed.notFound')
          return
        }
        if (found.length === 1) {
          await this.addFeed(found[0].url)
          return
        }

        // A site can advertise many feeds — picking one for the user would be a guess.
        this.candidates = found
      } catch (err) {
        this.reportError(err)
      } finally {
        this.loading = false
      }
    },

    async addFeed(feedUrl) {
      this.loading = true
      this.errorMsg = null

      try {
        await this.$store.addFeed(feedUrl)
        goBack()
      } catch (err) {
        this.candidates = []
        this.reportError(err)
      } finally {
        this.loading = false
      }
    },

    reportError(err) {
      console.error('[AddFeed] Error adding feed:', err)
      if (err.message === 'not_found') {
        this.errorMsg = this.$t('addFeed.notFound')
      } else if (err.message === 'already_added') {
        this.errorMsg = this.$t('addFeed.alreadyAdded')
      } else {
        this.errorMsg = import.meta.env.DEV
          ? `${this.$t('addFeed.error')}: ${err.message}`
          : this.$t('addFeed.error')
      }
    },
  },
}
</script>
