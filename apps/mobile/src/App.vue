<template>
  <div class="flex h-dvh overflow-hidden bg-page text-ink">
    <nav
      v-if="layout.wide"
      class="flex w-52 flex-none flex-col gap-0.5 border-r px-2.5 py-3"
      :aria-label="$t('nav.label')"
    >
      <div class="mb-3 flex h-10 items-center gap-2.5 px-2.5 text-[1.0625rem] font-semibold">
        <img src="/favicon.svg" alt="" class="size-6" />
        Quell Feed
      </div>
      <RouterLink
        v-for="tab in menu"
        :key="tab.path"
        :to="tab.path"
        :class="[
          tab.path === '/feed' && 'mt-4',
          'flex h-10 items-center gap-3 rounded-xl px-2.5 text-[0.9375rem] hover:bg-ink/6',
          isActive(tab) ? 'bg-surface font-semibold' : 'text-muted',
        ]"
        :aria-current="isActive(tab) ? 'page' : undefined"
      >
        <AppIcon :name="isActive(tab) ? tab.activeIcon : tab.icon" />
        {{ $t(tab.label) }}
      </RouterLink>
      <AppVersion class="mt-auto px-2.5" />
    </nav>

    <main class="relative min-w-0 flex-1 overflow-hidden">
      <!-- With enough room the list is a column of its own, and articles open beside it. -->
      <div v-if="isReady && layout.split" class="flex h-full [--list-width:clamp(20rem,20vw,25rem)]">
        <div v-show="showsList" class="relative w-(--list-width) flex-none border-r" data-beside>
          <KeepAlive
            ><component :is="list === '/feed' ? FeedPage : SavedPage" :key="list" v-bind="shelfOf(list)"
          /></KeepAlive>
        </div>
        <div
          class="relative min-w-0 flex-1"
          :style="{ '--page-left': showsList ? 'calc(13rem + var(--list-width))' : '13rem' }"
        >
          <PageStack v-if="!isList" :key-of="keyOf" />
          <div v-else-if="hasArticles" class="grid h-full place-items-center">
            <EmptyState icon="news" :text="$t('list.pickOne')" class="text-muted" />
          </div>
        </div>
      </div>
      <PageStack v-else-if="isReady" :keep="['SavedPage', 'FeedPage']" :key-of="keyOf" />
      <!-- Under the pages that slide in, above the lists it belongs to. -->
      <nav
        v-if="!layout.wide"
        class="absolute inset-x-0 bottom-0 z-10 grid grid-cols-3 border-t bg-page pb-safe"
        :aria-label="$t('nav.label')"
      >
        <RouterLink
          v-for="tab in tabs"
          :key="tab.path"
          :to="tab.path"
          :replace="isNative"
          :class="[
            'flex h-15 flex-col items-center justify-center gap-0.5 text-xs',
            isActive(tab) ? 'font-semibold text-accent' : 'text-muted',
          ]"
          :aria-current="isActive(tab) ? 'page' : undefined"
        >
          <AppIcon :name="isActive(tab) ? tab.activeIcon : tab.icon" class="text-2xl" />
          {{ $t(tab.label) }}
        </RouterLink>
      </nav>
    </main>

    <AppOverlays />
    <AppDialog :open="ui.isScanning" :label="$t('scanner.title')" @close="ui.isScanning = false">
      <QrScanner @found="onScanned" @close="ui.isScanning = false" />
    </AppDialog>
  </div>
</template>

<script>
import { App as CapacitorApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import { markRaw } from 'vue'
import AppVersion from './components/AppVersion.vue'
import EmptyState from './components/EmptyState.vue'
import QrScanner from './components/QrScanner.vue'
import AppDialog from './components/ui/AppDialog.vue'
import AppOverlays from './components/ui/AppOverlays.vue'
import PageStack from './components/ui/PageStack.vue'
import FeedPage from './pages/FeedPage.vue'
import SavedPage from './pages/SavedPage.vue'
import { cameFromMail, goBack, router } from './router.js'
import { consumePendingShares, listenForSharedLinks } from './utils/shareTarget.js'
import { parseSetupLink, describeSetupConfig } from '@quell-feed/core/setupLink.js'
import { SETUP_SERVICES, applySetup } from './utils/setup.js'
import { syncErrorText } from './utils/syncErrorText.js'
import { storageGet, storageSet } from './utils/storage.js'
import { layout } from './utils/layout.js'
import { SHELVES } from './utils/shelves.js'
import { askUser, closeTopmost, hideToast, showToast, ui } from './utils/ui.js'
import { isExtension, isWebApp } from './utils/target.js'
import { finishSignIn } from './utils/instapaperSignIn.js'
import { SYNC_ERROR_KEYS } from '@quell-feed/core/syncErrors.js'

// Which tab was open when the app was last used — per device, hence plain storage and
// not a synced setting: the tablet on the sofa and the phone on the train are in
// different places of the same library.
const LAST_TAB_KEY = 'quell:lastTab'
// Settings is a tab too, but nobody wants the app to open there.
const HOMES = ['/saved', '/feed']
const LISTS = [...SHELVES.map(({ path }) => path), '/feed']
// Also per device: whether articles have the window to themselves.
const LIST_HIDDEN_KEY = 'quell:listHidden'
// Coming back to the app asks the server what is new, but not at every glance.
const CATCH_UP_AFTER_MS = 60 * 1000

export default {
  name: 'App',

  components: { AppDialog, AppOverlays, AppVersion, EmptyState, PageStack, QrScanner },

  data() {
    return {
      layout,
      ui,
      isNative: Capacitor.isNativePlatform(),
      // No page before the stored articles are there: each one may expect them.
      isReady: false,
      // The list that was open last. An article stands beside it.
      list: LISTS[0],
      tabs: [
        { path: '/saved', icon: 'bookmark', activeIcon: 'bookmark-filled', label: 'nav.saved' },
        { path: '/feed', icon: 'rss', activeIcon: 'rss', label: 'nav.feed' },
        { path: '/settings', icon: 'settings', activeIcon: 'settings-filled', label: 'nav.settings' },
      ],
      colorSchemeQuery: null,
      stopShareListener: null,
      backButtonListener: null,
      appStateListener: null,
      appUrlListener: null,
      stopRemembering: null,
      stopExtensionBridge: null,
    }
  },

  computed: {
    /** The sidebar has room for every list, the bar of a phone only for three. */
    menu() {
      return [...SHELVES, ...this.tabs.slice(1)]
    },
    isList() {
      return LISTS.includes(this.$route.path)
    },
    isArticle() {
      return Boolean(this.$route.params.articleId)
    },
    hasArticles() {
      const { savedArticles, favoriteArticles, quotes, archivedArticles, feedArticles } = this.$store
      const lists = {
        '/saved': savedArticles,
        '/favorites': favoriteArticles,
        '/quotes': quotes,
        '/archive': archivedArticles,
        '/feed': feedArticles,
      }
      return lists[this.list].length > 0
    },
    showsList() {
      return this.isList || (this.isArticle && !this.layout.listHidden)
    },
  },

  watch: {
    '$route.path'(path) {
      if (LISTS.includes(path)) this.list = path
    },
    'layout.listHidden'(isHidden) {
      storageSet(LIST_HIDDEN_KEY, isHidden ? '1' : '')
    },
  },

  created() {
    this.SavedPage = markRaw(SavedPage)
    this.FeedPage = markRaw(FeedPage)
    // Before anything is drawn, or the list would first appear in the wrong size.
    this.$watch(
      () => this.layout.split && this.showsList,
      isBeside => (this.layout.listBeside = isBeside),
      { immediate: true, flush: 'sync' },
    )
  },

  async mounted() {
    // The splash must outlive the LOCAL init: with auto-hide it vanished onto a white,
    // still empty WebView for the half second the storage read takes, and the list then
    // "popped in" dark. Only the local part, though — holding the splash through the
    // WebDAV sync and the feed refresh would punish every start with the network's
    // mood. try/finally, because a failed init must reveal the app, not leave the
    // splash up forever.
    try {
      await this.$store.initLocal()
      // Before the splash lifts, so the user never sees the feed flash by on the way
      // to where they actually were.
      await this.openLastList()
    } finally {
      this.isReady = true
      this.hideSplashScreen()
    }
    if (isWebApp) this.welcomeToWebApp()
    if (isExtension) {
      const { startExtensionBridge } = await import('./utils/extensionBridge.js')
      this.stopExtensionBridge = await startExtensionBridge(this.$store, this.showArticle)
    }
    await this.$store.initRemote()
    document.addEventListener('visibilitychange', this.onVisibilityChange)

    this.colorSchemeQuery = window.matchMedia('(prefers-color-scheme: dark)')
    this.colorSchemeQuery.addEventListener('change', this.onSystemThemeChange)

    this.stopShareListener = await listenForSharedLinks(this.onSharedLink)
    this.backButtonListener = await this.listenForBackButton()

    if (this.isNative) {
      // Articles shared while the app was away sit in ShareActivity's queue.
      await this.importPendingShares()
      this.appStateListener = await CapacitorApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) this.importPendingShares()
      })

      // Setup deep links — both a warm open and the cold start that launched us.
      this.appUrlListener = await CapacitorApp.addListener('appUrlOpen', ({ url }) => {
        this.onAppUrl(url)
      })
      const launch = await CapacitorApp.getLaunchUrl()
      if (launch?.url) this.onAppUrl(launch.url)
    }
  },

  beforeUnmount() {
    this.colorSchemeQuery?.removeEventListener('change', this.onSystemThemeChange)
    this.stopShareListener?.()
    this.backButtonListener?.remove()
    this.appStateListener?.remove()
    this.appUrlListener?.remove()
    this.stopExtensionBridge?.()
    document.removeEventListener('visibilitychange', this.onVisibilityChange)
    this.stopRemembering?.()
  },

  methods: {
    isActive(tab) {
      const path = this.isArticle && this.layout.wide ? this.list : this.$route.path
      if (path.startsWith(tab.path)) return true
      // On a phone all four lie behind the first tab.
      return !this.layout.wide && tab.path === '/saved' && Boolean(this.shelfOf(path))
    },
    /** The props of SavedPage, or null for any other page. */
    shelfOf(path) {
      const shelf = SHELVES.find(shelf => shelf.path === path)
      return shelf ? { shelf: shelf.id } : null
    },
    /** One page per article; the settings are one page, which changes its own inside. */
    keyOf(route) {
      return route.params.articleId ? route.path : route.matched[0]?.path
    },

    /** Opens an article from the extension's panel in the reading view. */
    showArticle(article) {
      router.push(`/article/${encodeURIComponent(article.id)}`)
    },

    /**
     * Opens the list that was open last: the feeds for feed people, the reading list for
     * reading-list people. Remembering starts afterwards. A page called by its address
     * (a reload in the browser) stays.
     */
    async openLastList() {
      const last = await storageGet(LAST_TAB_KEY)
      this.layout.listHidden = Boolean(await storageGet(LIST_HIDDEN_KEY))
      if (HOMES.includes(last)) this.list = last
      await router.isReady()
      if (router.currentRoute.value.path === '/') await router.replace(HOMES.includes(last) ? last : HOMES[0])
      this.stopRemembering = router.afterEach(({ path }) => {
        // The other shelves are for a visit; the app does not open on the archive.
        if (HOMES.includes(path)) storageSet(LAST_TAB_KEY, path)
      })
    },

    /**
     * Hides the launch splash — but only once the first THEMED frame is actually on
     * screen. Two animation frames: the first schedules the render with the loaded
     * articles and the applied theme, the second fires after that frame was painted.
     * Hiding any earlier shows exactly the white flash this exists to prevent.
     */
    hideSplashScreen() {
      if (!this.isNative) return
      requestAnimationFrame(() => {
        requestAnimationFrame(async () => {
          try {
            const { SplashScreen } = await import('@capacitor/splash-screen')
            await SplashScreen.hide()
          } catch {
            // Never fatal — worst case the splash fades on its own terms.
          }
        })
      })
    },

    /**
     * On a Quell Feed server the app is of no use without an account, so it opens on the
     * login. The link in the confirmation mail ends here as well (server.js, `register`).
     */
    welcomeToWebApp() {
      if (cameFromMail) showToast(this.$t('settings.server.confirmed'), { timeout: 5000 })
      if (!this.$store.serverConnected) router.replace('/settings/sync/server')
    },

    onVisibilityChange() {
      if (document.visibilityState !== 'visible') return
      const { server, instapaper } = this.$store.settings
      const lastSync = this.$store.serverConnected ? server.lastSync : instapaper.lastSync
      if (Date.now() - new Date(lastSync || 0).getTime() > CATCH_UP_AFTER_MS) this.$store.catchUp()
    },

    onSystemThemeChange() {
      if (this.$store.settings.theme === 'system') {
        this.$store.applyTheme()
      }
    },

    /**
     * Android's back gesture and back button: first what lies on top, then the page before,
     * and from one of the tabs out of the app. Out, but not off: coming back should land
     * where you left.
     */
    async listenForBackButton() {
      if (!this.isNative) return null
      return CapacitorApp.addListener('backButton', () => {
        if (closeTopmost()) return
        if (this.$route.meta.depth) goBack()
        else CapacitorApp.minimizeApp()
      })
    },

    /**
     * A link shared into the app from Android's share sheet.
     *
     * A feed is a decision — it needs the app, and the subscribe screen. An article is
     * not: saving it IS the whole intent of the share, so it saves silently, says so in a
     * native toast (which outlives the app going away) and hands you back to where you
     * were. You never wanted to be here.
     */
    async onSharedLink(url, kind) {
      if (kind === 'feed') {
        router.push({ path: '/add/feed', query: { url } })
        return
      }

      try {
        // Deliberately without the article title: an Android toast truncates long
        // titles into noise, and the verdict — saved, or not — must come first.
        await this.$store.addLink(url)
        await this.leaveWithToast(this.$t('addLink.addedShort'))
      } catch (err) {
        const key = err.message === 'already_added' ? 'addLink.alreadyAdded' : 'addLink.error'
        await this.leaveWithToast(this.$t(key))
      }
    },

    /**
     * Our own message lives in the WebView and dies with it, so minimizing the app
     * would hide the very confirmation the user is waiting for. The native toast is drawn
     * by Android and survives.
     */
    async leaveWithToast(text) {
      const { Toast } = await import('@capacitor/toast')
      await Toast.show({ text, duration: 'short' })
      await CapacitorApp.minimizeApp()
    },

    /**
     * Imports what ShareActivity queued while the app was in the background or closed.
     * ShareActivity already toasted "saved" at share time, so this stays quiet unless
     * something actually arrives — and it never minimizes the app: the user opened it.
     */
    async importPendingShares() {
      const urls = await consumePendingShares()
      let imported = 0

      for (const url of urls) {
        try {
          await this.$store.addLink(url)
          imported += 1
        } catch (err) {
          // `already_added` is a re-share of something we have — silently fine.
          if (err.message !== 'already_added') {
            console.warn('[shares] import failed:', err.message)
            showToast(this.$t('addLink.error'), { timeout: 3000 })
          }
        }
      }

      if (imported > 0) {
        showToast(this.$t('addLink.imported', imported))
      }
    },

    /** Back from signing in to Instapaper. True if the address was that. */
    async onInstapaperUrl(url) {
      try {
        const code = await finishSignIn(url)
        if (code === null) return false
        router.push('/settings/sync/instapaper')
        await this.$store.signInToInstapaper(code)
        showToast(this.$t('settings.instapaper.connected'))
      } catch (err) {
        const key = SYNC_ERROR_KEYS[err.message] || 'signInFailed'
        showToast(this.$t(`settings.instapaper.errors.${key}`), { timeout: 5000 })
      }
      return true
    },

    /**
     * A setup deep link (de.quellfeed://setup#…) from quellfeed.de/setup carries the AI key
     * and logins of sync services. NEVER applied silently: any QR code or web page can fire
     * one, and a crafted link could otherwise quietly send every summarized article, or the
     * whole library, to somebody else's server. The dialog shows where things would go; keys
     * stay masked and passwords are not shown.
     */
    async onAppUrl(url) {
      if (await this.onInstapaperUrl(url)) return
      let setup
      try {
        setup = parseSetupLink(url)
      } catch {
        showToast(this.$t('setupLink.invalid'), { timeout: 3000 })
        return
      }
      if (!setup) return // some other deep link — nothing we handle yet

      const isWanted = await askUser({
        title: this.$t('setupLink.title'),
        text: this.describeSetup(setup),
        confirmLabel: this.$t('setupLink.apply'),
      })
      if (!isWanted) return

      showToast(this.$t('setupLink.connecting'), { timeout: 60000 })
      const failed = await applySetup(this.$store, setup)
      if (!failed.length) {
        showToast(this.$t('setupLink.applied'))
        return
      }
      const reasons = failed.map(failure => syncErrorText(this.$t, failure))
      const isPartial = failed.length < Object.keys(setup).length
      const rest = isPartial ? [this.$t('setupLink.failedHint')] : []
      hideToast()
      const isOpening = await askUser({
        title: this.$t('setupLink.failed'),
        text: [...reasons, ...rest].join('\n\n'),
        confirmLabel: this.$t('setupLink.openSettings'),
      })
      if (isOpening) this.$router.push('/settings/sync')
    },

    onScanned(text) {
      ui.isScanning = false
      return this.onAppUrl(text)
    },

    describeSetup(setup) {
      const parts = SETUP_SERVICES.filter(service => setup[service]).map(service => {
        const { baseUrl, email, username } = setup[service]
        return [this.$t(`settings.syncIndex.${service}.title`), baseUrl, email || username]
          .filter(Boolean)
          .join('\n')
      })
      if (setup.ai) parts.unshift(this.$t('setupLink.ai', describeSetupConfig(setup.ai)))
      return [...parts, this.$t('setupLink.warning')].join('\n\n')
    },
  },
}
</script>
