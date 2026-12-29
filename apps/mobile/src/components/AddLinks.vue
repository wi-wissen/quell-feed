<template>
  <form class="mt-4" @submit.prevent="save">
    <FormField
      :model-value="text"
      :label="$t('addLink.label')"
      :placeholder="$t('addLink.placeholder')"
      :lines="4"
      name="links"
      inputmode="url"
      autocomplete="off"
      spellcheck="false"
      :disabled="loading"
      @update:model-value="onInput"
      @keydown.enter="onEnter"
    />
    <p v-if="errorMsg" class="text-sm text-danger" role="alert">{{ errorMsg }}</p>
    <p v-else class="text-sm text-muted">{{ $t('addLink.hint') }}</p>

    <div class="mt-6 grid gap-2">
      <AppButton
        type="submit"
        look="fill"
        :disabled="!text.trim() || loading"
        :busy="loading && links.length < 2"
      >
        <template v-if="loading">{{ $t('addLink.progress', { done, total: links.length }) }}</template>
        <template v-else-if="links.length > 1">{{ $t('addLink.addMany', { n: links.length }) }}</template>
        <template v-else>{{ $t('addLink.add') }}</template>
      </AppButton>
      <AppButton v-if="failed.length && !loading" @click="saveAnyway">{{
        $t('addLink.addAnyway')
      }}</AppButton>
    </div>
    <progress
      v-if="loading && links.length > 1"
      class="mt-4 h-1 w-full accent-accent"
      :value="done"
      :max="links.length"
    ></progress>
  </form>
</template>

<script>
import { extractLinks } from '@quell-feed/core/links.js'
import { mapSettledWithLimit } from '@quell-feed/core/concurrency.js'
import { askForWebAccess } from '../utils/target.js'
import { showToast } from '../utils/ui.js'
import { goBack } from '../router.js'

const AT_ONCE = 4

export default {
  name: 'AddLinks',

  data() {
    return {
      text: '',
      loading: false,
      done: 0,
      errorMsg: null,
      // Addresses of the last round that did not answer. They are what is left in the field.
      failed: [],
    }
  },

  computed: {
    links() {
      return extractLinks(this.text)
    },
  },

  methods: {
    onInput(text) {
      this.text = text
      this.errorMsg = null
      this.failed = []
    },
    /** One address and Enter saves it; in a list Enter is a new line. */
    onEnter(event) {
      if (event.shiftKey || this.text.trim().includes('\n') || !this.links.length) return
      event.preventDefault()
      this.save()
    },

    async save() {
      if (this.loading) return
      if (!this.links.length) {
        this.errorMsg = this.$t('addLink.invalidUrl')
        return
      }
      await askForWebAccess()
      this.loading = true
      this.errorMsg = null
      this.done = 0
      try {
        if (this.links.length === 1) await this.saveOne(this.links[0])
        else await this.saveMany(this.links)
      } finally {
        this.loading = false
      }
    },

    async saveOne(url) {
      try {
        const article = await this.$store.addLink(url)
        this.leave(this.$t('addLink.added', { title: article.title }))
      } catch (err) {
        if (err.message === 'already_added') {
          this.errorMsg = this.$t('addLink.alreadyAdded')
          return
        }
        console.error('[AddLink] failed:', err.message)
        this.failed = [url]
        this.errorMsg = this.$t('addLink.unreachable')
      }
    },

    async saveMany(urls) {
      const results = await mapSettledWithLimit(urls, AT_ONCE, async url => {
        try {
          return await this.$store.addLink(url)
        } finally {
          this.done += 1
        }
      })
      const known = results.filter(result => result.reason?.message === 'already_added').length
      const failed = urls.filter(
        (_, i) => results[i].status === 'rejected' && results[i].reason.message !== 'already_added',
      )
      const added = urls.length - known - failed.length
      if (!failed.length) {
        this.leave(this.$t('addLink.addedMany', { n: added, known }))
        return
      }
      this.failed = failed
      this.text = failed.join('\n')
      this.errorMsg = this.$t('addLink.someFailed', { added, n: failed.length })
    },

    /** Dead or closed to us, but the reader wants to keep the address all the same. */
    async saveAnyway() {
      const added = await this.$store.addUnreadLinks(this.failed)
      this.leave(this.$t('addLink.addedMany', { n: added, known: this.failed.length - added }))
    },

    leave(text) {
      showToast(text)
      goBack()
    },
  },
}
</script>
