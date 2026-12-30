import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import de from '../src/i18n/de.js'
import en from '../src/i18n/en.js'
import { SHELVES } from '../src/utils/shelves.js'
import { goBack, router } from '../src/router.js'
import { layout } from '../src/utils/layout.js'

const SRC = join(import.meta.dirname, '..', 'src')

function read(...parts) {
  return readFileSync(join(SRC, ...parts), 'utf8')
}

/**
 * Three tabs: the reading list first (it is what the app opens on), the feeds, the
 * settings. Favorites, quotes and archive have a line of their own in a wide window only;
 * on a phone the title of the reading list opens them, see savedPage.test.js.
 */
describe('the tabs', () => {
  it('are three, the reading list first', () => {
    const tabs = [
      ...read('App.vue').matchAll(
        /path: '(\/\w+)', icon: '[\w-]+', activeIcon: '[\w-]+', label: '([\w.]+)'/g,
      ),
    ]
    expect(tabs.map(m => m[1])).toEqual(['/saved', '/feed', '/settings'])
    expect(tabs.map(m => m[2])).toEqual(['nav.saved', 'nav.feed', 'nav.settings'])
  })

  it('make room for every shelf in a wide window, each with an address and a name', () => {
    expect(SHELVES.map(shelf => shelf.path)).toEqual(['/saved', '/favorites', '/quotes', '/archive'])
    for (const { path, label } of SHELVES) {
      expect(router.resolve(path).matched, path).toHaveLength(1)
      for (const locale of [de, en]) expect(locale.nav[label.replace('nav.', '')], label).toBeTruthy()
    }
  })

  it('remember the last list only once it is open again, and before the splash lifts', () => {
    const app = read('App.vue')
    expect(app.indexOf('await this.openLastList()')).toBeLessThan(app.indexOf('this.hideSplashScreen()'))
    const open = app.slice(app.indexOf('async openLastList'))
    expect(open.indexOf('router.replace')).toBeLessThan(open.indexOf('router.afterEach'))
  })
})

describe('the way back', () => {
  beforeEach(async () => {
    layout.wide = false
    await router.replace('/saved')
  })
  const settled = () => new Promise(resolve => setTimeout(resolve, 30))

  it('leads to the page before', async () => {
    await router.push('/feed')
    await router.push('/article/a%2Fb')
    expect(router.currentRoute.value.params.articleId).toBe('a/b')
    goBack()
    await settled()
    expect(router.currentRoute.value.path).toBe('/feed')
  })

  it('leads up when the page was opened by its address', async () => {
    window.history.replaceState({ ...window.history.state, back: null }, '')
    await router.replace('/settings/sync/server')
    router.options.history.state.back = null
    goBack()
    await settled()
    expect(router.currentRoute.value.path).toBe('/settings/sync')
  })

  it('knows a depth and a parent for every page that is not a tab', () => {
    const pages = router.getRoutes().filter(route => route.meta.depth)
    expect(pages.length).toBeGreaterThan(10)
    for (const { path, meta } of pages) expect(router.resolve(meta.parent).matched, path).not.toEqual([])
  })
})

describe('the settings', () => {
  it('open a first topic in a wide window, and the list of topics on a phone', async () => {
    layout.wide = false
    await router.push('/settings')
    expect(router.currentRoute.value.path).toBe('/settings')
    await router.push('/saved')
    layout.wide = true
    await router.push('/settings')
    expect(router.currentRoute.value.path).toBe('/settings/appearance')
    layout.wide = false
  })
})

/**
 * The native toast after a share-intent save used to interpolate the article title —
 * too long for a device toast. The short key carries the verdict, the page keeps the
 * detailed sentence.
 */
describe('the share toast', () => {
  it('the App uses the short key, without a title', () => {
    const app = read('App.vue')
    expect(app).toContain("$t('addLink.addedShort')")
    expect(app).not.toContain("$t('addLink.added',")
  })

  it('adding by hand keeps the detailed sentence', () => {
    const page = read('components', 'AddLinks.vue')
    expect(page).toContain("$t('addLink.added',")
  })

  it('both keys exist in both languages, and the short one really is short', () => {
    for (const locale of [de, en]) {
      expect(locale.addLink.added).toContain('{title}')
      expect(locale.addLink.addedShort).toBeTruthy()
      expect(locale.addLink.addedShort).not.toContain('{title}')
      expect(locale.addLink.addedShort.length).toBeLessThan(30)
    }
  })
})
