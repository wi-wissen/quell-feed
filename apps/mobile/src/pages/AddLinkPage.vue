<template>
  <f7-page name="add-link" @page:beforein="onPageIn" @page:beforeout="onPageOut">
    <f7-navbar>
      <f7-nav-left>
        <BackLink />
      </f7-nav-left>
      <f7-nav-title>{{ $t('addLink.title') }}</f7-nav-title>
    </f7-navbar>

    <f7-list strong inset>
      <f7-list-input
        type="textarea"
        class="link-input"
        resizable
        :label="$t('addLink.label')"
        :placeholder="$t('addLink.placeholder')"
        :value="text"
        inputmode="url"
        autocomplete="off"
        autocorrect="off"
        autocapitalize="off"
        spellcheck="false"
        :disabled="loading"
        @input="onInput"
        @keydown.enter="onEnter"
      ></f7-list-input>
    </f7-list>

    <f7-block-footer v-if="errorMsg" class="form-error" role="alert">{{ errorMsg }}</f7-block-footer>
    <f7-block-footer v-else>{{ $t('addLink.hint') }}</f7-block-footer>

    <f7-block class="form-actions">
      <f7-button fill large :disabled="!text.trim() || loading" @click="save">
        <template v-if="loading && links.length > 1">
          {{ $t('addLink.progress', { done, total: links.length }) }}
        </template>
        <f7-preloader v-else-if="loading" color="white" size="20"></f7-preloader>
        <template v-else>{{
          links.length > 1 ? $t('addLink.addMany', { n: links.length }) : $t('addLink.add')
        }}</template>
      </f7-button>
      <f7-button v-if="failed.length && !loading" tonal large @click="saveAnyway">
        {{ $t('addLink.addAnyway') }}
      </f7-button>
    </f7-block>

    <f7-progressbar v-if="loading && links.length > 1" :progress="(done / links.length) * 100" />
  </f7-page>
</template>

<script>
import { extractLinks } from '@quell-feed/core/links.js'
import { mapSettledWithLimit } from '@quell-feed/core/concurrency.js'
import { askForWebAccess } from '../utils/target.js'
import { hidesTabbar } from '../utils/tabbar.js'

const AT_ONCE = 4

export default {
  name: 'AddLinkPage',

  mixins: [hidesTabbar],

  props: {
    f7router: Object,
    f7route: Object,
  },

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
    onInput(event) {
      this.text = event.target.value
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
      this.$f7.toast.show({ text, closeTimeout: 2500 })
      this.f7router.back()
    },
  },
}
</script>
