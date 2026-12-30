<template>
  <main class="panel">
    <p class="panel__status" role="status">
      <AppIcon :name="state === 'saved' || state === 'archived' ? 'bookmark-filled' : 'bookmark'" />
      {{ $t(`popup.${state}`) }}
    </p>

    <component
      :is="isKept ? 'button' : 'div'"
      class="panel__article"
      :title="isKept ? $t('popup.read') : undefined"
      @click="isKept && open(true)"
    >
      <img v-if="image" class="panel__image" :src="image" alt="" @error="image = ''" />
      <span class="panel__words">
        <strong>{{ title }}</strong>
        <small>{{ meta }}</small>
      </span>
    </component>

    <div v-if="isKept" class="panel__actions">
      <button type="button" @click="archive">
        <AppIcon :name="state === 'archived' ? 'arrow-back-up' : 'archive'" />
        {{ $t(state === 'archived' ? 'popup.restore' : 'popup.archive') }}
      </button>
      <button type="button" @click="remove">
        <AppIcon name="trash" />
        {{ $t('popup.remove') }}
      </button>
    </div>
    <button v-else-if="state !== 'saving'" type="button" class="panel__save" @click="save">
      {{ $t('popup.save') }}
    </button>

    <!-- Last, because it grows: the buttons stay where they are. -->
    <template v-if="canSummarize">
      <ArticleSummary
        :text="summary"
        :busy="summarizing"
        @start="summarize"
        @stop="abort?.abort()"
        @copy="copySummary"
      />
      <p v-if="error" class="panel__error" role="alert">{{ error }}</p>
    </template>

    <button type="button" class="panel__open" @click="open(false)">
      <img src="/favicon.svg" alt="" />
      {{ $t('popup.openApp') }}
    </button>
  </main>
</template>

<script>
/* global chrome */
import { summarizeArticle } from '@quell-feed/core/ai.js'
import { extractArticleText } from '@quell-feed/core/articleText.js'
import { readingMinutes } from '@quell-feed/core/readingTime.js'
import { ServerSession } from '@quell-feed/core/server.js'
import ArticleSummary from '../components/ArticleSummary.vue'
import { fetchArticleContent } from '../utils/articleParser.js'
import { aiErrorKey } from '../utils/aiErrors.js'

/**
 * The panel under the bookmark in the address bar (Firefox) or the extension's button (Chrome).
 * Opening it saves the page, like the bookmark star of the browser. The work is done by the
 * background script, so it goes on if the panel is closed at once.
 */
export default {
  name: 'PopupPanel',

  components: { ArticleSummary },

  data() {
    return {
      tabId: null,
      state: 'saving',
      url: '',
      title: '',
      source: '',
      image: '',
      // The readable part of the page, once it is found.
      html: '',
      ai: null,
      summary: '',
      summarizing: false,
      abort: null,
      error: '',
    }
  },

  computed: {
    isKept() {
      return this.state === 'saved' || this.state === 'archived'
    },
    canSummarize() {
      return Boolean(this.ai && this.html)
    },
    meta() {
      const minutes = readingMinutes(this.html)
      return [this.source, minutes && this.$t('article.minutes', { n: minutes })].filter(Boolean).join(' · ')
    },
  },

  async mounted() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
    // Settings of the browser, an empty tab: nothing to save there, so this is just the way in.
    if (!/^https?:/.test(tab?.url || '')) {
      await this.open(false)
      return
    }
    this.tabId = tab.id
    this.title = tab.title
    this.source = new URL(tab.url).hostname.replace(/^www\./, '')
    this.ai = await this.loadAi()
    await this.save()
  },

  methods: {
    async ask(what, more) {
      const answer = await chrome.runtime.sendMessage({ what, tabId: this.tabId, ...more })
      if (answer?.state) this.state = answer.state
      return answer
    },

    async save() {
      this.state = 'saving'
      const { page } = (await this.ask('save')) || {}
      if (!page || this.html) return
      Object.assign(this, { url: page.url, title: page.title, source: page.source, image: page.image || '' })
      if (!page.html) return
      const configs = import.meta.env.VITE_CONFIG_BASE_URL
      const article = await fetchArticleContent(page.url, configs, { page: page.html })
      this.html = article.html || ''
    },
    archive() {
      return this.ask('change', { url: this.url, changes: { isArchived: this.state !== 'archived' } })
    },
    remove() {
      return this.ask('remove', { url: this.url })
    },
    async open(showsArticle) {
      await this.ask('open', { url: showsArticle ? this.url : null })
      window.close()
    },

    async loadAi() {
      const { ai, server } = await chrome.storage.local.get(['ai', 'server'])
      if (ai?.provider !== 'server') return ai
      if (!server) return null
      const session = new ServerSession(server)
      return {
        provider: 'server',
        baseUrl: `${server.baseUrl}/quell/ai`,
        model: 'server',
        getApiKey: () => session.getToken(),
      }
    },
    async summarize() {
      const previous = this.summary
      this.summary = ''
      this.error = ''
      this.summarizing = true
      this.abort = new AbortController()
      try {
        this.summary = await summarizeArticle(
          { title: this.title, text: extractArticleText(this.html) },
          this.ai,
          {
            language: this.$i18n.locale,
            signal: this.abort.signal,
            onText: text => {
              this.summary = text
            },
          },
        )
        // Paid for once: the app shows the same one.
        if (this.isKept) await this.ask('change', { url: this.url, changes: { summary: this.summary } })
      } catch (err) {
        this.summary = previous
        if (err.message !== 'aborted') this.error = this.$t(aiErrorKey(err))
      } finally {
        this.summarizing = false
      }
    },
    copySummary() {
      return navigator.clipboard.writeText(this.summary)
    },
  },
}
</script>
