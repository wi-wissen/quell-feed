<template>
  <AppPage ref="page" hides-head :refresh="isOffline ? null : refresh" is-bare width="">
    <!-- What belongs to the page sits up here, what you do with the article sits at the
         bottom, in reach of the thumb. With a mouse there is no thumb to reach for: in a wide
         window everything is up here, and nothing floats over the text. -->
    <template #start>
      <IconButton
        v-if="layout.split"
        :icon="layout.listHidden ? 'arrows-diagonal-minimize-2' : 'arrows-diagonal'"
        :label="$t(layout.listHidden ? 'article.showList' : 'article.hideList')"
        @click="layout.listHidden = !layout.listHidden"
      />
    </template>
    <template #actions>
      <template v-if="layout.wide && isShown">
        <AppButton class="mr-1 min-h-10" @click="onPrimaryAction">
          <AppIcon :name="primaryActionIcon" class="text-xl" />
          {{ primaryActionLabel }}
        </AppButton>
        <AppButton v-if="speechAvailable" class="mr-1 min-h-10" @click="openSpeech">
          <AppIcon name="headphones" class="text-xl" />
          {{ $t('article.speak') }}
        </AppButton>
        <IconButton v-if="translateInToolbar" :label="translateLabel" @click="toggleTranslation">
          <AppSpinner v-if="translating" />
          <AppIcon v-else name="language" :class="showTranslation && 'text-accent'" :label="translateLabel" />
        </IconButton>
      </template>
      <template v-if="article">
        <IconButton
          :icon="article.isFavorite ? 'star-filled' : 'star'"
          :label="$t(article.isFavorite ? 'article.unfavorite' : 'article.favorite')"
          :aria-pressed="Boolean(article.isFavorite)"
          :class="article.isFavorite && 'text-star'"
          @click="$store.toggleFavorite(article.id)"
        />
        <IconButton icon="letter-case" :label="$t('settings.appearance')" @click="openDisplay" />
        <IconButton icon="share-2" :label="$t('article.share')" @click="shareArticle" />
        <IconButton icon="external-link" :label="$t('article.openInBrowser')" @click="openInBrowser" />
        <IconButton icon="dots" :label="$t('article.more')" @click="openMoreMenu" />
      </template>
    </template>

    <EmptyState v-if="loading" :text="loadingLabel" :hint="loadingHint">
      <AppSpinner class="size-8 text-muted" />
    </EmptyState>

    <EmptyState
      v-else-if="error"
      icon="alert-circle"
      :text="$t(needsConsent ? 'article.consentNeeded' : 'article.loadError')"
      :hint="needsConsent && canAnswerConsent ? $t('article.consentHint') : ''"
    >
      <button
        v-if="needsConsent && canAnswerConsent"
        type="button"
        class="mt-2 rounded-xl bg-surface px-5 py-3 font-semibold"
        @click="answerConsent"
      >
        {{ $t('article.openPage') }}
      </button>
      <button
        v-if="needsConsent && canAlwaysAccept && !$store.settings.acceptCookies"
        type="button"
        class="mt-2 px-5 py-3 font-semibold text-accent"
        @click="alwaysAccept"
      >
        {{ $t('article.alwaysAccept') }}
      </button>
      <a
        v-else-if="article"
        :href="article.url"
        target="_blank"
        rel="noopener"
        class="mt-2 rounded-xl bg-surface px-5 py-3 font-semibold"
        >{{ $t('article.openInBrowser') }}</a
      >
    </EmptyState>

    <article v-else-if="iframeDoc && article" class="pb-16">
      <!-- The width is that of the line, as in the frame below: one left edge for both. -->
      <header class="is-readable mx-auto box-content px-5 pt-3 pb-4 wide:pt-8" :style="readingHeaderStyle">
        <p class="mb-2.5 font-sans text-sm text-muted">
          {{ $store.getSourceLabel(article)
          }}<template v-if="minutes"> · {{ $t('article.minutes', { n: minutes }) }}</template>
        </p>
        <h1
          class="mb-5 text-[clamp(1.7em,1.5em+1vw,2.4em)] leading-[1.16] font-bold tracking-tight text-pretty wrap-break-word"
        >
          {{ displayedTitle }}
        </h1>

        <!-- Before the article, because it is what you read to decide whether to read at
             all. Nothing runs until asked for — nobody's key gets spent by accident. -->
        <ArticleSummary
          v-if="aiReady || summary"
          :text="summary || ''"
          :busy="summarizing"
          :text-style="summaryTextStyle"
          @start="summarize"
          @stop="stopSummary"
          @copy="copySummary"
        />
      </header>

      <p v-if="translationNote" class="px-5 py-2 text-center text-sm text-muted">{{ translationNote }}</p>

      <!-- A new frame for every document: loading a second one into the same frame would put
           a step into the browser's history that leads nowhere. -->
      <div class="relative">
        <iframe
          :key="iframeDoc"
          class="block w-full"
          sandbox="allow-same-origin"
          :title="displayedTitle"
          :srcdoc="iframeDoc"
          :style="{ height: iframeHeight }"
          @load="onIframeLoad"
        ></iframe>
        <!-- With a mouse right above the words. On a phone the system has its own menu there,
             so ours takes the place of the bar at the bottom. -->
        <SelectionBar
          v-if="selection && hasMouse"
          class="absolute -translate-x-1/2 -translate-y-full"
          :style="selectionPlace"
          :can-translate="aiReady"
          @highlight="addHighlight"
          @note="addNote"
          @translate="translateSelection"
          @copy="copySelection"
        />
      </div>
    </article>

    <template #fixed>
      <div
        v-if="speechActive || (isShown && !layout.wide) || (selection && !hasMouse)"
        class="pointer-events-none fixed right-0 bottom-0 left-0 z-10 flex justify-center px-4 wide:left-(--page-left,13rem) pb-[calc(1rem+env(safe-area-inset-bottom))]"
      >
        <SelectionBar
          v-if="selection && !hasMouse"
          :can-translate="aiReady"
          @highlight="addHighlight"
          @note="addNote"
          @translate="translateSelection"
          @copy="copySelection"
        />
        <!-- A player, not a status line: play/pause, stop, paragraph back/forward and where
             we are. It takes the place of the action bar while something is being read. -->
        <div
          v-else-if="speechActive"
          class="pointer-events-auto flex h-14 w-full max-w-md items-center gap-1 rounded-full border bg-raised px-1.5 shadow-lg"
          role="group"
          :aria-label="$t('article.speak')"
        >
          <IconButton
            icon="player-skip-back-filled"
            :label="$t('article.player.previous')"
            :disabled="speechIndex <= 0"
            @click="speechPrevious"
          />
          <IconButton filled :label="playLabel" @click="togglePlayback">
            <AppSpinner v-if="speechWaiting" />
            <AppIcon v-else :name="speaking ? 'player-pause-filled' : 'player-play-filled'" />
          </IconButton>
          <IconButton
            icon="player-skip-forward-filled"
            :label="$t('article.player.next')"
            @click="speechNext"
          />
          <div class="min-w-0 flex-1 px-2 text-xs text-muted">
            {{ $t('article.player.position', { index: speechIndex + 1, total: speechTotal }) }}
            <div class="mt-1.5 h-1 overflow-hidden rounded-full bg-ink/12">
              <div
                class="h-full rounded-full bg-accent transition-[width]"
                :style="{ width: speechPercent }"
              ></div>
            </div>
          </div>
          <IconButton icon="x" :label="$t('article.player.stop')" @click="closeSpeech" />
        </div>

        <div
          v-else
          class="pointer-events-auto flex h-13 max-w-full items-center rounded-full border bg-raised px-1 shadow-lg"
        >
          <!-- Two actions stand side by side as equals, both with their name. A third one
               needs the room, so then listening is a sign again. -->
          <template v-if="speechAvailable">
            <IconButton
              v-if="translateInToolbar"
              icon="headphones"
              :label="$t('article.speak')"
              @click="openSpeech"
            />
            <button
              v-else
              type="button"
              class="flex h-11 items-center gap-2 rounded-full px-4 font-semibold active:bg-ink/10 max-[22rem]:px-2.5"
              @click="openSpeech"
            >
              <AppIcon name="headphones" />
              {{ $t('article.speak') }}
            </button>
          </template>
          <!-- Only when the article does not (verifiably) speak the app language. A German
               article in a German app has this in the menu. -->
          <IconButton
            v-if="translateInToolbar"
            :label="translateLabel"
            :aria-pressed="showTranslation"
            @click="toggleTranslation"
          >
            <AppSpinner v-if="translating" />
            <AppIcon
              v-else
              name="language"
              :class="showTranslation && 'text-accent'"
              :label="translateLabel"
            />
          </IconButton>
          <span
            v-if="speechAvailable || translateInToolbar"
            class="mx-0.5 h-5 w-px flex-none bg-line"
            aria-hidden="true"
          ></span>
          <!-- save -> archive -> restore, one verb per stage (articleLifecycle.js). -->
          <button
            type="button"
            class="flex h-11 min-w-0 items-center gap-2 rounded-full px-4 font-semibold active:bg-ink/10 max-[22rem]:px-2.5"
            @click="onPrimaryAction"
          >
            <AppIcon :name="primaryActionIcon" />
            <span class="truncate">{{ primaryActionLabel }}</span>
          </button>
        </div>
      </div>

      <PassageTranslation :passage="passage" :anchor="passageAnchor" @close="passage = null" />
      <ReadingDisplaySheet :open="displayOpened" :anchor="displayAnchor" @close="displayOpened = false" />
    </template>
  </AppPage>
</template>

<script>
import { debug } from '@quell-feed/core/log.js'
import { Clipboard } from '@capacitor/clipboard'
import { shareArticle as shareArticleTo } from '../utils/share.js'
import {
  extractArticleText,
  extractArticleMarkdown,
  collectSpeechBlocks,
} from '@quell-feed/core/articleText.js'
import { getHighlights } from '@quell-feed/core/highlights.js'
import PassageTranslation from '../components/PassageTranslation.vue'
import SelectionBar from '../components/SelectionBar.vue'
import { askForNote, copyQuote, openHighlightMenu } from '../utils/highlightActions.js'
import { HIGHLIGHT_CSS, findMark, paintHighlights, readSelection } from '../utils/highlighter.js'
import { createCloudPlayer } from '../utils/cloudPlayer.js'
import { createSpeechController, isSpeechAvailable } from '../utils/speech.js'
import { speechErrorKey } from '../utils/speechErrors.js'
import { getCloudVoice } from '../utils/voices.js'
import { createMediaSession } from '../utils/mediaSession.js'
import { canAcceptConsent } from '../utils/acceptConsent.js'
import { buildIframeDoc, CONSENT_REQUIRED } from '../utils/articleParser.js'
import { isPaywallSupported, openLoginBrowser } from '../utils/paywall.js'
import { liftHeadline } from '../utils/headline.js'
import { getDomainConfig } from '../utils/domainConfig.js'
import { getHttpTransport } from '../utils/http.js'
import {
  summarizeArticle,
  translateText,
  translateArticleBlocks,
  TRANSLATION_CHUNK_CHARS,
} from '@quell-feed/core/ai.js'
import { splitHtmlBlocks, planTranslationChunks } from '@quell-feed/core/htmlBlocks.js'
import { resolveFontStack, injectReadingFonts } from '../utils/fonts.js'
import { sanitizeArticleHtml } from '@quell-feed/core/sanitize.js'
import { primaryLifecycleAction } from '@quell-feed/core/articleLifecycle.js'
import { deleteArticle, toggleArchive } from '../utils/articleActions.js'
import { readingMinutes } from '@quell-feed/core/readingTime.js'
import { aiErrorKey } from '../utils/aiErrors.js'
import { anchorOf, openMenu, showToast } from '../utils/ui.js'
import { goBack } from '../router.js'
import { layout } from '../utils/layout.js'
import ArticleSummary from '../components/ArticleSummary.vue'
import EmptyState from '../components/EmptyState.vue'
import ReadingDisplaySheet from '../components/ReadingDisplaySheet.vue'

function htmlToText(html) {
  const doc = new DOMParser().parseFromString(`<body>${html || ''}</body>`, 'text/html')
  return (doc.body.textContent || '').replace(/\s+/g, ' ').trim()
}

/**
 * The container's top-level content nodes, in the same order splitHtmlBlocks counts
 * them: elements plus non-blank text nodes. `children` alone would silently skip a
 * bare text block and shift every index after it.
 */
function topLevelNodes(container) {
  return Array.from(container.childNodes).filter(
    node => node.nodeType === 1 || (node.nodeType === 3 && node.textContent.trim()),
  )
}

const SPEECH_STYLE_ID = 'q-speech-style'

// Lives here and not in READING_CSS (articleParser.js) because it only exists while
// the player is open. `color-mix` is the real rule; the flat grey in front of it is
// what an older WebView keeps when it drops the line it cannot parse.
const SPEECH_CSS = `
  [data-q-speech] {
    border-radius: 6px;
    transition: background-color 160ms ease, box-shadow 160ms ease;
  }
  body.q-speech-on [data-q-speech] { cursor: pointer; }
  .q-speech-current {
    background: rgba(128, 128, 128, 0.18);
    background: color-mix(in srgb, var(--q-accent, #1f4f8f) 15%, transparent);
    box-shadow: 0 0 0 0.3em rgba(128, 128, 128, 0.18);
    box-shadow: 0 0 0 0.3em color-mix(in srgb, var(--q-accent, #1f4f8f) 15%, transparent);
  }
`

/** Where the highlighted paragraph should come to rest, in px from the top. */
const SCROLL_ANCHOR = 120

function resolveLoadingState(article, forceRefresh = false) {
  if (!forceRefresh && article?.isSaved && article?.cachedHtml) return 'cache'
  return getHttpTransport()
}

function buildArticleDebugMeta(article) {
  return {
    articleId: article?.id,
    title: article?.title,
    url: article?.url,
    isSaved: Boolean(article?.isSaved),
    hasCachedHtml: Boolean(article?.cachedHtml),
  }
}

export default {
  name: 'ReadingView',

  components: { ArticleSummary, EmptyState, ReadingDisplaySheet, PassageTranslation, SelectionBar },

  props: {
    articleId: {
      type: String,
      default: null,
    },
  },

  data() {
    return {
      layout,
      displayOpened: false,
      displayAnchor: null,
      loading: true,
      loadingState: 'network',
      error: false,
      needsConsent: false,
      canAnswerConsent: isPaywallSupported(),
      canAlwaysAccept: canAcceptConsent(),
      isOffline: !navigator.onLine,
      articleHtml: null,
      articleConfig: null,
      iframeDoc: null,
      iframeHeight: '100vh',

      summary: null,
      summarizing: false,

      translatedHtml: null,
      // The article's own headline; '' if it does not open with one.
      ownHeadline: '',
      translatedTitle: null,
      showTranslation: false,
      translating: false,
      translationNote: null,
      // What the article's page (or its feed) declared as its language — '' / null
      // means "unknown", which keeps the translate button prominent.
      articleLanguage: null,

      speechAvailable: false,
      speechActive: false,
      speaking: false,
      speechPaused: false,
      // The recording of a voice from the cloud is still on its way.
      speechWaiting: false,
      // The words selected in the article: `{ text, position, rect }`.
      selection: null,
      // What is being translated, and where that opens.
      passage: null,
      passageAnchor: null,
      hasMouse: window.matchMedia('(hover: hover) and (pointer: fine)').matches,
      speechIndex: 0,
      speechTotal: 0,
    }
  },

  computed: {
    article() {
      return this.articleId ? this.$store.getArticleById(this.articleId) : null
    },
    isShown() {
      return Boolean(this.iframeDoc) && !this.loading && !this.error
    },
    isLink() {
      return Boolean(this.article) && !this.article.feedId
    },
    translateLabel() {
      return this.$t(this.showTranslation ? 'article.showOriginal' : 'article.translate')
    },
    primaryAction() {
      return primaryLifecycleAction(this.article)
    },
    primaryActionIcon() {
      return {
        save: 'bookmark',
        archive: 'archive',
        restore: 'arrow-back-up',
      }[this.primaryAction]
    },
    primaryActionLabel() {
      return {
        save: this.$t('article.save'),
        archive: this.$t('article.archive'),
        restore: this.$t('article.unarchive'),
      }[this.primaryAction]
    },
    playLabel() {
      if (this.speaking) return this.$t('article.player.pause')
      return this.$t(this.speechPaused ? 'article.player.resume' : 'article.player.play')
    },
    loadingLabel() {
      return this.$t(`article.loadingStates.${this.loadingState}`)
    },
    loadingHint() {
      return this.$t(`article.loadingHints.${this.loadingState}`)
    },
    themeChoice() {
      return this.$store.settings.theme
    },
    aiReady() {
      return this.$store.aiReady
    },
    uiLanguage() {
      return this.$store.settings.language
    },
    feedLanguage() {
      const feed = this.article?.feedId ? this.$store.getFeedById(this.article.feedId) : null
      return feed?.language || ''
    },
    /**
     * Whether translate deserves its own navbar slot. Yes while anything
     * translation-related is active or cached; yes when the article's language is
     * unknown or foreign. Only an article that verifiably speaks the app language
     * sends the action into the More menu.
     */
    translateInToolbar() {
      if (this.translating || this.translatedHtml || this.showTranslation) return true
      const lang = this.articleLanguage || this.feedLanguage
      return !lang || lang !== this.uiLanguage
    },
    // What the iframe actually shows — the translation once it exists and is toggled on.
    headline() {
      return this.ownHeadline || this.article?.title
    },
    displayedHtml() {
      return this.showTranslation && this.translatedHtml ? this.translatedHtml : this.articleHtml
    },
    displayedTitle() {
      return this.showTranslation && this.translatedTitle ? this.translatedTitle : this.headline
    },
    readingPrefs() {
      return this.$store.readingPrefs
    },
    readingFontStack() {
      return resolveFontStack(this.readingPrefs.font)
    },
    // Font and size of the iframe's body, because its column is measured in `ch` of that
    // font: only then do headline and text share one left edge on a wide screen.
    readingHeaderStyle() {
      return {
        fontFamily: this.readingFontStack,
        // rem: the frame below starts from the browser's own size, too.
        fontSize: `${this.readingPrefs.fontSizeEm}rem`,
        maxWidth: this.readingPrefs.widthValue,
      }
    },
    minutes() {
      return readingMinutes(this.articleHtml)
    },
    // The summary card lives in the app document (outside the iframe), so the
    // reading font has to be applied — and its @font-face injected — here.
    // Font size stays the app's: the card is a compact digest, not body text.
    summaryTextStyle() {
      return {
        fontFamily: resolveFontStack(this.readingPrefs.font),
        fontSize: `calc(1rem * ${this.readingPrefs.sizeFactor || 1})`,
      }
    },
    highlights() {
      return getHighlights(this.article)
    },
    selectionPlace() {
      const { left, width, top, bottom } = this.selection.rect
      // Above the words, or below if there is no room; never over the edge.
      return {
        left: `clamp(15rem, ${left + width / 2}px, 100% - 15rem)`,
        top: `${top > 60 ? top - 8 : bottom + 56}px`,
      }
    },
    speechPercent() {
      if (this.speechTotal <= 0) return '0%'
      return `${Math.round(((this.speechIndex + 1) / this.speechTotal) * 100)}%`
    },
  },

  watch: {
    highlights() {
      this.paintHighlights()
    },
    '$route.query.highlight'() {
      this.showHighlight()
    },
    themeChoice() {
      this.rerenderIfLoaded()
    },
    // Font and size are baked into the iframe's srcdoc — reactivity alone
    // does not reach inside, the document has to be rebuilt.
    'readingPrefs.font'() {
      this.rerenderIfLoaded()
    },
    'readingPrefs.fontSize'() {
      this.rerenderIfLoaded()
    },
    'layout.wide'() {
      this.rerenderIfLoaded()
    },
    'readingPrefs.width'() {
      this.rerenderIfLoaded()
    },
  },

  async mounted() {
    window.addEventListener('online', this.updateOnlineStatus)
    window.addEventListener('offline', this.updateOnlineStatus)

    // The summary card renders in the chosen reading font, and that font's
    // @font-face lives inside the iframe — the app document needs its own copy.
    injectReadingFonts()

    // Not reactive on purpose — they hold a queue and a DOM node list, not state to render.
    this.speechBlocks = []
    this.speechLoaded = false
    this.iframeEl = null
    this.media = null
    // The running (or interrupted) translation: original blocks, the chunk plan and
    // every chunk finished so far. Interruption keeps it; tapping translate resumes
    // at the first missing chunk instead of paying for the done ones again.
    this.translationJob = null
    this.previewedBlocks = 0

    this.speech = null
    this.speechAvailable = Boolean(getCloudVoice(this.$store.settings)) || (await isSpeechAvailable())

    if (!this.article) {
      this.error = true
      this.loading = false
      return
    }

    await this.loadArticle()
  },

  beforeUnmount() {
    clearTimeout(this.selectionTimer)
    this.widthObserver?.disconnect()
    window.removeEventListener('online', this.updateOnlineStatus)
    window.removeEventListener('offline', this.updateOnlineStatus)
    // Leaving the article must silence it — otherwise the app keeps reading a page
    // that is no longer on screen, and the notification outlives its article.
    this.media?.release()
    this.speech?.stop()
    this.stopSummary()
  },

  methods: {
    openDisplay(event) {
      this.displayAnchor = anchorOf(event.currentTarget)
      this.displayOpened = true
    },
    rerenderIfLoaded() {
      if (!this.articleHtml) return
      this.renderIframe()
    },
    renderIframe() {
      // The document the spoken blocks point at is about to be replaced, so whatever
      // is being read belongs to a DOM that will not exist in a moment.
      this.closeSpeech()

      const html = this.displayedHtml

      this.iframeDoc = buildIframeDoc(html, this.article?.image, this.themeChoice, {
        showFeedImage: this.articleConfig?.presentation?.showFeedImage,
        reading: {
          font: this.readingPrefs.font,
          fontSize: this.readingPrefs.fontSize,
          width: this.readingPrefs.width,
          wide: layout.wide,
        },
      })
    },
    /**
     * The headline stands above the summary, in the app document and not in the iframe.
     * An article that opens with its own gives it away here; otherwise the stored title does.
     */
    showArticle(html) {
      const article = liftHeadline(html, [this.article?.title])
      this.ownHeadline = article.headline
      this.articleHtml = article.html
    },
    async loadArticle(options = {}) {
      const forceRefresh = Boolean(options.forceRefresh)

      // A reload means the article text changed, so any translation of the old text
      // is stale. The summary survives — it belongs to the article, not the fetch.
      this.summary = this.article.summary || null
      this.translatedHtml = null
      this.translatedTitle = null
      this.showTranslation = false
      this.translationNote = null
      this.translationJob = null
      this.articleLanguage = this.article.language || null

      // A translation costs the user's own credit, so a finished one is kept with
      // the article and comes straight back — in the language it was made for.
      const savedTranslation = this.article.translation
      if (!forceRefresh && savedTranslation?.html && savedTranslation.language === this.uiLanguage) {
        this.translatedHtml = savedTranslation.html
        this.translatedTitle = savedTranslation.title || null
        this.showTranslation = true
      }

      await this.$store.markRead(this.article.id)

      this.loading = true
      this.loadingState = resolveLoadingState(this.article, forceRefresh)
      this.error = false
      this.needsConsent = false

      const startedAt = performance.now()
      const articleMeta = buildArticleDebugMeta(this.article)

      debug('[ReadingView] loadArticle:start', {
        ...articleMeta,
        forceRefresh,
        loadingState: this.loadingState,
        isOffline: this.isOffline,
      })

      if (!forceRefresh && this.article.isSaved && this.article.cachedHtml) {
        this.showArticle(this.article.cachedHtml)
        const domain = new URL(this.article.url).hostname.replace(/^www\./, '')
        this.articleConfig = await getDomainConfig(domain, this.$store.settings.domainConfigBaseUrl)
        this.renderIframe()
        debug('[ReadingView] loadArticle:cache-hit', {
          ...articleMeta,
          domain,
          durationMs: Math.round(performance.now() - startedAt),
        })
        this.loading = false
        return
      }

      if (this.isOffline) {
        console.warn('[ReadingView] loadArticle:offline', {
          ...articleMeta,
          forceRefresh,
          loadingState: this.loadingState,
        })
        this.error = true
        this.loading = false
        return
      }

      try {
        debug('[ReadingView] loadArticle:fetching', {
          ...articleMeta,
          forceRefresh,
          loadingState: this.loadingState,
        })
        const { html, config, language } = await this.$store.fetchArticle(this.article, {
          forceConfigRefresh: forceRefresh,
        })
        if (forceRefresh && this.article.translation) {
          // The text has changed under it — a stale translation must not come back.
          await this.$store.setTranslation(this.article.id, null)
        }
        this.showArticle(html)
        this.articleConfig = config
        if (language) {
          // The page said what it speaks — remember it, so the next visit (and the
          // cache-hit path) can place the translate button without a fetch.
          this.articleLanguage = language
          this.$store.setArticleLanguage(this.article.id, language)
        }
        this.renderIframe()
        if (this.article.isSaved) {
          await this.$store.cacheHtml(this.article.id, html)
          debug('[ReadingView] loadArticle:cached', {
            ...articleMeta,
            htmlLength: html.length,
          })
        }
        debug('[ReadingView] loadArticle:success', {
          ...articleMeta,
          loadingState: this.loadingState,
          htmlLength: html.length,
          hasDomainConfig: Boolean(config),
          durationMs: Math.round(performance.now() - startedAt),
        })
      } catch (error) {
        console.error('[ReadingView] loadArticle:error', {
          ...articleMeta,
          loadingState: this.loadingState,
          durationMs: Math.round(performance.now() - startedAt),
          error: error instanceof Error ? error.message : error,
        })
        this.error = true
        this.needsConsent = error?.message === CONSENT_REQUIRED
      } finally {
        this.loading = false
      }
    },
    async alwaysAccept() {
      await this.$store.setAcceptCookies(true)
      await this.loadArticle({ forceRefresh: true })
    },
    /** The page opens in the app, so that the reader's answer also counts for the app. */
    answerConsent() {
      const { article } = this
      return openLoginBrowser({
        url: article.url,
        title: this.$store.getSourceLabel(article),
        // Answered as soon as the app itself gets to read the article.
        isDone: () => this.$store.fetchArticle(article, { byHand: true }).then(() => true),
        onClose: () => this.loadArticle({ forceRefresh: true }),
      })
    },
    async reloadArticle() {
      if (this.isOffline) {
        showToast(this.$t('refresh.offline'), { timeout: 2000 })
        return
      }

      await this.loadArticle({ forceRefresh: true })

      if (!this.error) {
        showToast(this.$t('article.updated'), { timeout: 2000 })
      } else if (this.article?.isSaved && this.article.cachedHtml && !this.needsConsent) {
        // The page is gone or does not answer. What we have is better than an error.
        await this.loadArticle()
        showToast(this.$t('refresh.error'), { timeout: 3000 })
      }
    },
    /** Pulled down: this article anew, not its feed. */
    refresh() {
      return this.reloadArticle()
    },
    async remove() {
      const { isLink } = this
      await deleteArticle(this.$store, this.$t.bind(this), this.article)
      if (isLink) goBack()
    },
    async save() {
      // The loaded HTML travels along — it becomes the offline copy right away, and
      // the store then has no reason to re-download what is already on screen.
      await this.$store.toggleSave(this.article.id, { html: this.articleHtml || undefined })
    },
    openInBrowser() {
      window.open(this.article.url, '_blank')
    },
    openMoreMenu(event) {
      const anchor = event.currentTarget
      const items = [
        { label: this.$t('article.copy'), icon: 'copy', run: () => this.openCopyMenu(anchor) },
        { label: this.$t('article.reload'), icon: 'refresh', run: () => this.reloadArticle() },
        { label: this.$t('article.markUnread'), icon: 'circle-dot', run: () => this.markUnread() },
      ]
      // An article that speaks the app's language has no translate button in the bar.
      if (!this.translateInToolbar) {
        items.push({ label: this.translateLabel, icon: 'language', run: () => this.toggleTranslation() })
      }
      // Called what it does, and red. An unsaved article has nothing to remove yet.
      if (this.isLink || this.article.isSaved) {
        const label = this.$t(this.isLink ? 'article.delete' : 'article.removeFromList')
        items.push(null, { label, icon: 'trash', danger: true, run: () => this.remove() })
      }
      openMenu({ items, anchor })
    },

    /**
     * Archive from the reading view. Archiving is "done with this, keep it forever", so
     * the loaded HTML is cached first — the article must stay readable offline — and the
     * view closes, like it does for the other "I am done here" action (markUnread).
     * Restoring stays: the reader asked the article back onto the saved shelf.
     */
    async toggleArchive() {
      const articleId = this.article.id

      if (this.article.isArchived) {
        await this.$store.unarchiveArticle(articleId)
        return
      }

      await toggleArchive(this.$store, this.$t.bind(this), this.article)
      if (this.articleHtml && !this.article.cachedHtml) {
        await this.$store.cacheHtml(articleId, this.articleHtml)
      }
      goBack()
    },

    /** The lifecycle button: which verb depends on the stage the article is in. */
    async onPrimaryAction() {
      if (this.primaryAction === 'save') {
        await this.save()
        return
      }
      await this.toggleArchive()
    },

    openCopyMenu(anchor) {
      openMenu({
        title: this.$t('article.copyTitle'),
        anchor,
        items: [
          { label: this.$t('article.copyPlain'), icon: 'copy', run: () => this.copy('plain') },
          { label: this.$t('article.copyRich'), icon: 'letter-case', run: () => this.copy('rich') },
          { label: this.$t('article.copyLink'), icon: 'link', run: () => this.copy('link') },
        ],
      })
    },

    async copy(variant) {
      const html = this.displayedHtml
      const text =
        variant === 'link'
          ? this.article.url
          : variant === 'rich'
            ? extractArticleMarkdown(html, { skipCaptions: false, skipImages: false })
            : extractArticleText(html, { skipCaptions: true })

      try {
        await Clipboard.write({ string: text })
        showToast(this.$t('article.copied'), { timeout: 2000 })
      } catch (err) {
        console.error('[ReadingView] copy failed:', err?.message)
        showToast(this.$t('article.copyFailed'), { timeout: 2500 })
      }
    },

    // ── Read aloud ──────────────────────────────────────────────────────────
    // The units come from the *live* iframe DOM, not from a re-parse of the HTML:
    // only then does every spoken paragraph know its node, which is what the
    // highlight, the auto-scroll and "tap a paragraph" all hang off.

    /** With the voice chosen in the settings, which may have changed since the last time. */
    createPlayer() {
      const handlers = {
        onStart: total => {
          this.speechTotal = total
          this.speechIndex = 0
        },
        onProgress: index => {
          this.speechIndex = index
          this.highlightBlock(index)
        },
        onStateChange: ({ speaking, paused, waiting = false }) => {
          this.speaking = speaking
          this.speechPaused = paused
          this.speechWaiting = waiting && speaking
          this.media?.setPlaybackState(speaking ? 'playing' : paused ? 'paused' : 'none')
        },
        onEnd: () => {
          // The player stays: the article is read, but the reader may well want it again.
          this.speechIndex = 0
          this.clearHighlight()
          this.media?.release()
        },
        onError: err => this.showSpeechError(err),
      }
      const voice = getCloudVoice(this.$store.settings)
      return voice ? createCloudPlayer(handlers, voice) : createSpeechController(handlers)
    },

    // ── Highlights ────────────────────────────────────────────

    onSelectionChange() {
      clearTimeout(this.selectionTimer)
      // Once it has come to rest, not for every letter the finger passes.
      this.selectionTimer = setTimeout(() => {
        const doc = this.iframeEl?.contentDocument
        this.selection = doc ? readSelection(doc) : null
      }, 200)
    },
    endSelection() {
      this.iframeEl?.contentDocument?.getSelection()?.removeAllRanges()
      this.selection = null
    },
    async addHighlight() {
      const { text, position } = this.selection
      this.endSelection()
      await this.$store.addHighlight(this.article.id, { text, position })
    },
    async addNote() {
      const { text, position } = this.selection
      this.endSelection()
      const note = await askForNote(this.$t, { text })
      if (note !== null) await this.$store.addHighlight(this.article.id, { text, position, note })
    },
    translateSelection() {
      const { text, sentence, rect } = this.selection
      const frame = this.iframeEl.getBoundingClientRect()
      this.passageAnchor = {
        left: frame.left + rect.left,
        right: frame.left + rect.right,
        top: frame.top + rect.top,
        bottom: frame.top + rect.bottom,
      }
      this.passage = { text, sentence }
      this.endSelection()
    },
    copySelection() {
      const { text } = this.selection
      this.endSelection()
      return copyQuote(this.$t, text)
    },
    paintHighlights() {
      const doc = this.iframeEl?.contentDocument
      if (doc?.body) paintHighlights(doc, this.highlights)
    },
    /** Someone came from the list of quotes: to that place. */
    showHighlight() {
      const id = this.$route.query.highlight
      const doc = this.iframeEl?.contentDocument
      const mark = id && doc && findMark(doc, id)
      if (mark) this.scrollBlockIntoView(mark)
    },

    async openSpeech() {
      // The blocks first, the bar second: the player opens knowing how many
      // paragraphs it has, so it never shows "paragraph 1 of 0".
      if (this.buildSpeechBlocks().length === 0) {
        this.showSpeechError(new Error('no_content'))
        return
      }

      this.speechIndex = 0
      this.speechTotal = this.speechBlocks.length
      this.speechActive = true
      this.speech = this.createPlayer()

      await this.speakFrom(0)
    },

    async closeSpeech() {
      this.speechActive = false
      this.speechLoaded = false
      this.speechIndex = 0
      this.speechTotal = 0
      this.speechBlocks = []
      this.clearHighlight()
      this.setSpeechMode(false)
      this.media?.release()
      await this.speech?.stop()
    },

    async togglePlayback() {
      if (this.speaking) {
        await this.speech.pause()
        return
      }
      if (this.speechPaused) {
        // enable() only works from a gesture, and this click is one — the carrier may
        // have been dropped while we were paused.
        await this.enableMediaSession()
        await this.speech.resume()
        return
      }
      await this.speakFrom(this.speechIndex)
    },

    speechNext() {
      this.speech?.next()
    },

    speechPrevious() {
      this.speech?.previous()
    },

    /** Starts, or jumps to, a paragraph — the play button, the tap, the notification. */
    async speakFrom(index) {
      if (!this.speechAvailable) return

      // Must run inside the click that got us here: the silent carrier of the media
      // notification may only be started from a user gesture.
      await this.enableMediaSession()

      // The controller already holds the article — a seek keeps its queue and saves a
      // whole language round trip to the engine.
      if (this.speechLoaded) {
        await this.speech.seekTo(index)
        return
      }

      const units = this.speechBlocks.length > 0 ? this.speechBlocks : this.buildSpeechBlocks()
      if (units.length === 0) {
        this.showSpeechError(new Error('no_content'))
        await this.closeSpeech()
        return
      }

      this.speechLoaded = true
      try {
        // Resolves only when the whole article has been read.
        await this.speech.speak(
          { units: units.map(block => block.text) },
          { language: this.$store.settings.language, startAt: index },
        )
      } catch {
        this.speechLoaded = false // onError has already told the reader
      }
    },

    /**
     * Captions and images stay out — a reader that says "figure 3, a fossil fish,
     * photographed from above" between paragraphs is unlistenable.
     */
    buildSpeechBlocks() {
      const doc = this.iframeEl?.contentDocument
      if (!doc?.body) return []

      const blocks = collectSpeechBlocks(doc.body, { skipCaptions: true })

      // The headline stands outside the iframe — but it should always be read.
      const title = String(this.displayedTitle || '').trim()
      if (title) blocks.unshift({ element: null, text: title })

      blocks.forEach((block, index) => block.element?.setAttribute('data-q-speech', String(index)))

      this.speechBlocks = blocks
      this.setSpeechMode(blocks.length > 0)
      return blocks
    },

    setSpeechMode(on) {
      const body = this.iframeEl?.contentDocument?.body
      body?.classList.toggle('q-speech-on', Boolean(on))
    },

    highlightBlock(index) {
      this.clearHighlight()

      const element = this.speechBlocks?.[index]?.element
      if (!element) return

      element.classList.add('q-speech-current')
      this.scrollBlockIntoView(element)
    },

    clearHighlight() {
      const doc = this.iframeEl?.contentDocument
      doc?.querySelectorAll('.q-speech-current').forEach(el => el.classList.remove('q-speech-current'))
    },

    /**
     * The iframe is sized to its own content, so its document never scrolls, the
     * page does. An element's rect inside the iframe is therefore already in the outer
     * viewport once the iframe's own offset is added.
     */
    scrollBlockIntoView(element) {
      const { page } = this.$refs
      if (!page || !this.iframeEl) return

      const top = element.getBoundingClientRect().top + this.iframeEl.getBoundingClientRect().top
      const comfortable = top >= 72 && top <= window.innerHeight * 0.6
      if (comfortable) return // already in sight — do not yank the page around

      page.scrollTo(Math.max(0, page.$el.scrollTop + top - SCROLL_ANCHOR))
    },

    /**
     * Tapping a paragraph reads on from there — but only while the player is open.
     * Outside it the article is an article: taps select text and follow links, and a
     * stray touch must not start talking.
     */
    onIframeClick(event) {
      const target = event.target
      if (!target?.closest) return

      const mark = !this.speechActive && !target.closest('a') && target.closest('mark[data-highlight]')
      const highlight = mark && this.highlights.find(({ id }) => id === mark.dataset.highlight)
      if (highlight) {
        const frame = this.iframeEl.getBoundingClientRect()
        const at = { clientX: frame.left + event.clientX, clientY: frame.top + event.clientY }
        openHighlightMenu(this.$store, this.$t, this.article.id, highlight, at)
        return
      }
      if (!this.speechActive) return
      if (target.closest('a')) return // a link stays a link
      if (this.iframeEl?.contentDocument?.getSelection?.()?.toString()) return

      const block = target.closest('[data-q-speech]')
      if (!block) return

      const index = Number(block.getAttribute('data-q-speech'))
      if (!Number.isInteger(index)) return

      this.speakFrom(index)
    },

    async enableMediaSession() {
      if (!this.media) {
        this.media = createMediaSession({
          onPlay: () => this.togglePlayback(),
          onPause: () => this.speech?.pause(),
          onStop: () => this.closeSpeech(),
          onNext: () => this.speechNext(),
          onPrevious: () => this.speechPrevious(),
        })
      }

      await this.media.enable({
        title: this.displayedTitle || '',
        artist: this.$store.getSourceLabel(this.article),
        artwork: this.article?.image || '',
        // The native notification renders its own buttons — hand it the app's words.
        labels: {
          play: this.$t('article.player.play'),
          pause: this.$t('article.player.pause'),
          stop: this.$t('article.player.stop'),
          next: this.$t('article.player.next'),
          previous: this.$t('article.player.previous'),
          channel: this.$t('article.player.channel'),
        },
      })
    },

    showSpeechError(err) {
      console.error('[ReadingView] speech failed:', err?.message)

      showToast(this.$t(speechErrorKey(err)), { timeout: 4000 })
    },

    async summarize() {
      if (this.summarizing) return

      const previous = this.summary
      this.summary = null
      this.summarizing = true
      this.summaryAbort = new AbortController()
      try {
        this.summary = await summarizeArticle(
          { title: this.headline, text: htmlToText(this.articleHtml) },
          this.$store.aiSettings,
          // The app language — the summary is FOR the reader, whatever the article speaks.
          {
            language: this.uiLanguage,
            signal: this.summaryAbort.signal,
            onText: text => {
              this.summary = text
            },
          },
        )
        await this.$store.setSummary(this.article.id, this.summary)
      } catch (err) {
        // Half a summary is not a summary, and it was never stored.
        this.summary = previous
        if (err.message !== 'aborted') this.showAiError(err)
      } finally {
        this.summarizing = false
      }
    },

    stopSummary() {
      this.summaryAbort?.abort()
    },

    async copySummary() {
      try {
        await Clipboard.write({ string: this.summary })
        showToast(this.$t('article.copied'), { timeout: 2000 })
      } catch {
        showToast(this.$t('article.copyFailed'), { timeout: 2500 })
      }
    },

    async toggleTranslation() {
      if (this.translating) return

      // Already translated once — just flip back and forth, don't spend the key again.
      if (this.translatedHtml) {
        this.showTranslation = !this.showTranslation
        this.translationNote = this.showTranslation ? this.$t('article.translated') : null
        this.renderIframe()
        return
      }

      if (!this.aiReady) {
        showToast(this.$t('settings.ai.errors.notConfigured'), { timeout: 3000 })
        return
      }

      await this.runTranslation()
    },

    /**
     * The streaming translation. The article stays on screen the whole time:
     * untranslated paragraphs are dimmed, and every paragraph swaps to its
     * translation the moment its closing tag arrives from the stream — the reader
     * starts reading while the rest is still being paid for. An interruption
     * (backgrounded app, dead network, empty credit) keeps everything already
     * translated; the next tap resumes at the first missing chunk.
     */
    async runTranslation() {
      const target = this.uiLanguage

      if (!this.translationJob || this.translationJob.target !== target) {
        const blocks = splitHtmlBlocks(this.articleHtml)
        if (blocks.length === 0) {
          this.showAiError(new Error('no_content'))
          return
        }
        this.translationJob = {
          target,
          blocks,
          plan: planTranslationChunks(blocks, TRANSLATION_CHUNK_CHARS),
          done: [],
          title: null,
        }
      }
      const job = this.translationJob
      this.previewedBlocks = job.plan.slice(0, job.done.length).reduce((n, chunk) => n + chunk.count, 0)

      // The paragraphs the speech controller points at are about to be replaced.
      await this.closeSpeech()

      this.translating = true
      // Safe even though nothing is translated yet: displayedHtml/-Title only
      // switch once translatedHtml/-Title actually exist. Flipping it now is what
      // shows the translated headline in the navbar the moment it arrives.
      this.showTranslation = true
      this.updateTranslationNote()
      this.applyTranslationDom()

      try {
        // Title first — it is one small request, and the reader sees the article
        // change language immediately instead of after the first 6k characters.
        if (job.title === null) {
          job.title = await translateText(this.headline, this.$store.aiSettings, {
            targetLanguage: target,
          })
          this.translatedTitle = job.title || null
        }

        await translateArticleBlocks(job.blocks, this.$store.aiSettings, {
          targetLanguage: target,
          fromChunk: job.done.length,
          onBlockPreview: (index, html) => {
            this.applyBlockPreviewDom(index, html)
            this.previewedBlocks = index + 1
            this.updateTranslationNote()
          },
          onChunkDone: (index, html) => {
            job.done[index] = html
            this.updateTranslationNote()
            // Authoritative per chunk — corrects whatever the previews got wrong.
            this.applyTranslationDom()
          },
        })

        // Model output is untrusted input, exactly like the publisher's HTML.
        this.translatedHtml = sanitizeArticleHtml(job.done.join(''))
        this.showTranslation = true
        this.translationNote = this.$t('article.translated')
        this.applyTranslationDom()
        await this.$store.setTranslation(this.article.id, {
          html: this.translatedHtml,
          title: this.translatedTitle || '',
          language: target,
        })
      } catch (err) {
        // Whatever is already translated stays on screen; the note says how to go on.
        this.translationNote = job.done.length > 0 ? this.$t('article.translationInterrupted') : null
        this.showAiError(err)
      } finally {
        this.translating = false
      }
    },

    /**
     * Rebuilds the iframe's article container from the job state: finished chunks
     * first (full strength), untranslated original blocks after (dimmed via CSS).
     * In-place DOM work instead of a new srcdoc, so the reader's scroll position
     * survives every update.
     */
    applyTranslationDom() {
      const doc = this.iframeEl?.contentDocument
      const container = doc?.querySelector('.article-body')
      const job = this.translationJob
      if (!container || !job) return

      if (this.translatedHtml) {
        container.innerHTML = this.translatedHtml
      } else {
        const doneHtml = sanitizeArticleHtml(job.done.join(''))
        const doneBlocks = job.plan.slice(0, job.done.length).reduce((n, c) => n + c.count, 0)
        const restHtml = sanitizeArticleHtml(job.blocks.slice(doneBlocks).join(''))
        container.innerHTML = `<div class="q-tx-done">${doneHtml}</div><div class="q-tx-rest">${restHtml}</div>`
      }
      this.measureIframe()
    },

    /** One streamed paragraph, swapped in while its chunk is still arriving. */
    applyBlockPreviewDom(blockIndex, html) {
      const doc = this.iframeEl?.contentDocument
      const rest = doc?.querySelector('.article-body .q-tx-rest')
      const job = this.translationJob
      if (!rest || !job) return

      const doneBlocks = job.plan.slice(0, job.done.length).reduce((n, c) => n + c.count, 0)
      const target = topLevelNodes(rest)[blockIndex - doneBlocks]
      if (!target) return

      // Exactly one sanitized node must replace exactly one original node — anything
      // else would shift the sibling indices the next preview relies on. When the
      // sanitizer disagrees, skip: the chunk's authoritative rebuild follows anyway.
      const parsed = doc.createElement('template')
      parsed.innerHTML = sanitizeArticleHtml(html)
      const replacement = topLevelNodes(parsed.content)
      if (replacement.length !== 1) return

      const node = replacement[0]
      // Full strength inside the dimmed rest — this paragraph is done.
      if (node.nodeType === 1) node.classList.add('q-tx-fresh')
      target.replaceWith(node)
      this.measureIframe()
    },

    /**
     * Progress in PARAGRAPHS, because that is what the reader watches changing —
     * "1/2" for two six-thousand-character chunks reads like a stall. Streamed
     * previews already count; a finished chunk is authoritative.
     */
    updateTranslationNote() {
      const job = this.translationJob
      if (!job) return

      const doneBlocks = job.plan.slice(0, job.done.length).reduce((n, chunk) => n + chunk.count, 0)
      const done = Math.min(job.blocks.length, Math.max(doneBlocks, this.previewedBlocks || 0))
      this.translationNote = this.$t('article.translatingProgress', { done, total: job.blocks.length })
    },

    /** Another width, for example without the list beside it, makes the text longer or shorter. */
    watchIframeWidth() {
      this.widthObserver?.disconnect()
      if (!globalThis.ResizeObserver) return
      let width = this.iframeEl.clientWidth
      this.widthObserver = new ResizeObserver(() => {
        if (!this.iframeEl || this.iframeEl.clientWidth === width) return
        width = this.iframeEl.clientWidth
        this.measureIframe()
      })
      this.widthObserver.observe(this.iframeEl)
    },
    measureIframe() {
      const height = this.iframeEl?.contentDocument?.body?.scrollHeight
      if (height) this.iframeHeight = `${height + 32}px`
    },

    showAiError(err) {
      if (err.message === 'aborted') return
      console.error('[ReadingView] AI request failed:', err.message)

      const key = aiErrorKey(err)
      showToast(this.$t(key), { timeout: 3500 })
    },

    async shareArticle() {
      await shareArticleTo(this.article)
    },
    async markUnread() {
      await this.$store.markUnread(this.article.id)
      goBack()
    },
    onIframeLoad(event) {
      this.iframeEl = event.target
      this.watchIframeWidth()

      try {
        const doc = event.target.contentDocument
        if (!doc) return

        this.measureIframe()

        // sandbox="allow-same-origin": the article document is ours to reach into.
        // A fresh srcdoc means a fresh document, so both of these are per load.
        if (!doc.getElementById(SPEECH_STYLE_ID)) {
          const style = doc.createElement('style')
          style.id = SPEECH_STYLE_ID
          style.textContent = SPEECH_CSS + HIGHLIGHT_CSS
          doc.head.appendChild(style)
        }
        doc.addEventListener('click', this.onIframeClick)
        doc.addEventListener('selectionchange', this.onSelectionChange)
        this.selection = null
        this.paintHighlights()
        // After the frame has its height, or there would be nowhere to scroll to.
        requestAnimationFrame(() => this.showHighlight())

        // A theme or font change rebuilds the srcdoc from the ORIGINAL html while a
        // translation is running or paused — put the translated part back on top.
        if (
          this.translationJob &&
          !this.showTranslation &&
          (this.translating || this.translationJob.done.length > 0)
        ) {
          this.applyTranslationDom()
        }
      } catch {}
    },
    updateOnlineStatus() {
      this.isOffline = !navigator.onLine
    },
  },
}
</script>
