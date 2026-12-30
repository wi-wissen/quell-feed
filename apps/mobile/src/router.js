import { createRouter, createWebHashHistory } from 'vue-router'
import { layout } from './utils/layout.js'
import { SHELVES } from './utils/shelves.js'
import { isWebApp } from './utils/target.js'
import FeedPage from './pages/FeedPage.vue'
import SavedPage from './pages/SavedPage.vue'
import ReadingView from './pages/ReadingView.vue'
import AddPage from './pages/AddPage.vue'
import SettingsLayout from './pages/settings/SettingsLayout.vue'
import SettingsPage from './pages/settings/SettingsPage.vue'
import AppearanceSettings from './pages/settings/AppearanceSettings.vue'
import SpeechSettings from './pages/settings/SpeechSettings.vue'
import FeedSettings from './pages/settings/FeedSettings.vue'
import FeedDetailPage from './pages/settings/FeedDetailPage.vue'
import SyncSettings from './pages/settings/SyncSettings.vue'
import ServerSettings from './pages/settings/ServerSettings.vue'
import WebdavSettings from './pages/settings/WebdavSettings.vue'
import KarakeepSettings from './pages/settings/KarakeepSettings.vue'
import LinkwardenSettings from './pages/settings/LinkwardenSettings.vue'
import InstapaperSettings from './pages/settings/InstapaperSettings.vue'
import PaywallSettings from './pages/settings/PaywallSettings.vue'
import AiSettings from './pages/settings/AiSettings.vue'
import DataSettings from './pages/settings/DataSettings.vue'
import AdvancedSettings from './pages/settings/AdvancedSettings.vue'

// The link in the server's confirmation mail ends here (server.js, `register`). The router
// takes the address it finds as its own, so this comes first.
export const cameFromMail = isWebApp && window.location.pathname === '/confirmed'
if (cameFromMail) window.history.replaceState(null, '', '/')

/**
 * `depth` tells which way a page slides in. `parent` is where the arrow at the top leads when
 * there is nothing to go back to, because the page was opened by its address.
 */
export const routes = [
  // App.vue decides which list the app opens on.
  { path: '/', component: { render: () => null } },
  ...SHELVES.map(({ id, path }) => ({
    path,
    component: SavedPage,
    props: { shelf: id },
    meta: { depth: 0 },
  })),
  { path: '/feed', component: FeedPage, meta: { depth: 0 } },
  { path: '/article/:articleId', component: ReadingView, props: true, meta: { depth: 2, parent: '/saved' } },
  {
    path: '/add/:kind(feed|link)',
    component: AddPage,
    props: route => ({ kind: route.params.kind, initialUrl: route.query.url || '' }),
    meta: { depth: 1, parent: '/saved' },
  },
  {
    path: '/settings',
    component: SettingsLayout,
    children: [
      {
        path: '',
        component: SettingsPage,
        meta: { depth: 0 },
        // Two columns with an empty second one would look broken.
        beforeEnter: () => (layout.wide ? { path: '/settings/appearance', replace: true } : true),
      },
      ...[
        ['appearance', AppearanceSettings],
        ['ai', AiSettings],
        ['speech', SpeechSettings],
        ['feeds', FeedSettings],
        ['sync', SyncSettings],
        ['paywall', PaywallSettings],
        ['data', DataSettings],
        ['advanced', AdvancedSettings],
      ].map(([path, component]) => ({ path, component, meta: { depth: 1, parent: '/settings' } })),
      {
        path: 'feeds/:feedId',
        component: FeedDetailPage,
        props: true,
        meta: { depth: 2, parent: '/settings/feeds' },
      },
      ...[
        ['sync/server', ServerSettings],
        ['sync/webdav', WebdavSettings],
        ['sync/instapaper', InstapaperSettings],
        ['sync/karakeep', KarakeepSettings],
        ['sync/linkwarden', LinkwardenSettings],
      ].map(([path, component]) => ({ path, component, meta: { depth: 2, parent: '/settings/sync' } })),
    ],
  },
  { path: '/:rest(.*)', redirect: '/' },
]

// In the address behind a #, so the app runs from any place: a server, an extension, a phone.
export const router = createRouter({ history: createWebHashHistory(), routes })

/** Back to the page before, or, without one, up to where this page belongs. */
export function goBack() {
  if (router.options.history.state.back) return router.back()
  return router.replace(router.currentRoute.value.meta.parent || '/saved')
}
