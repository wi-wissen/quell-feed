import { afterEach, describe, expect, it, vi } from 'vitest'
import { h, nextTick } from 'vue'
import SavedPage from '../src/pages/SavedPage.vue'
import { layout } from '../src/utils/layout.js'
import { ui } from '../src/utils/ui.js'
import { mountInApp } from './setup/mount.js'

// The card's own behavior has its own tests — here it only needs to show which
// articles a page hands it, and with which context.
vi.mock('../src/components/ArticleCard.vue', async () => {
  const { h } = await import('vue')
  return {
    default: {
      name: 'ArticleCard',
      props: ['article', 'sourceLabel', 'context', 'quelled'],
      render() {
        return h('div', { class: 'stub-card', 'data-context': this.context }, this.article.title)
      },
    },
  }
})

const ARTICLES = [
  { id: 's-1', title: 'Saved article', isSaved: true, isArchived: false },
  { id: 'a-1', title: 'Archived article', isSaved: true, isArchived: true },
]

/** The two store getters the pages read, with the real disjoint semantics. */
function fakeStore(articles = ARTICLES) {
  return {
    articles,
    settings: { oldestFirst: false },
    get savedArticles() {
      return this.articles.filter(a => a.isSaved && !a.isArchived)
    },
    get archivedArticles() {
      return this.articles.filter(a => Boolean(a.isArchived))
    },
    get favoriteArticles() {
      return this.articles.filter(a => Boolean(a.isFavorite))
    },
    getSourceLabel: () => 'source',
    getArticleById: id => ARTICLES.find(a => a.id === id),
  }
}

const mountPage = (shelf, store = fakeStore()) =>
  mountInApp({ render: () => h(SavedPage, { shelf }) }, { store })

const cardsIn = host => [...host.querySelectorAll('.stub-card')]

afterEach(() => {
  document.body.innerHTML = ''
})

describe('the favorites', () => {
  it('shows the starred ones of both halves, each with the actions of its own', async () => {
    const host = mountPage(
      'favorites',
      fakeStore([ARTICLES[0], ...ARTICLES.map(a => ({ ...a, id: `${a.id}-f`, isFavorite: true }))]),
    )
    expect(cardsIn(host).map(card => card.dataset.context)).toEqual(['saved', 'archive'])
  })
})

describe('the archive half of the reading list', () => {
  it('renders the archived articles, and only those', async () => {
    const host = mountPage('archive')
    expect(cardsIn(host).map(el => el.textContent)).toEqual(['Archived article'])
  })

  it('hands the card the archive context — that is what makes the swipe say "restore"', async () => {
    const host = mountPage('archive')
    expect(host.querySelector('.stub-card').dataset.context).toBe('archive')
  })

  it('shows its own empty state when nothing is archived', async () => {
    const host = mountPage('archive', fakeStore([]))
    expect(host.textContent).toContain('[[archive.empty]]')
    expect(cardsIn(host)).toEqual([])
  })
})

describe('searching the reading list', () => {
  it('narrows the list by title and says so when nothing is left', async () => {
    const host = mountPage('saved')
    host.querySelector('[title="[[list.search]]"]').click()
    await nextTick()
    const input = host.querySelector('input')

    input.value = 'SAVED'
    input.dispatchEvent(new Event('input'))
    await nextTick()
    expect(cardsIn(host)).toHaveLength(1)

    input.value = 'nowhere'
    input.dispatchEvent(new Event('input'))
    await nextTick()
    expect(cardsIn(host)).toEqual([])
    expect(host.textContent).toContain('[[list.noResults]]')
  })

  it('forgets the query when the field is closed — an invisible filter would hide articles', async () => {
    const host = mountPage('saved')
    host.querySelector('[title="[[list.search]]"]').click()
    await nextTick()
    const input = host.querySelector('input')
    input.value = 'nowhere'
    input.dispatchEvent(new Event('input'))
    await nextTick()

    host.querySelector('[title="[[list.clearSearch]]"]').click()
    await nextTick()
    expect(cardsIn(host)).toHaveLength(1)
  })
})

describe('SavedPage', () => {
  it('shows the reading list without the archived articles', () => {
    const host = mountPage('saved')
    const cards = [...host.querySelectorAll('.stub-card')]

    expect(cards.map(el => el.textContent)).toEqual(['Saved article'])
  })

  it('hands the card the saved context', () => {
    const host = mountPage('saved')
    expect(host.querySelector('.stub-card').dataset.context).toBe('saved')
  })
})

describe('the order', () => {
  it('starts with what was added last, or with the oldest', async () => {
    const articles = ['b', 'a'].map(id => ({ id, title: id, isSaved: true }))
    const titles = oldestFirst => {
      const store = Object.assign(fakeStore(articles), { settings: { oldestFirst } })
      return cardsIn(mountPage('saved', store)).map(card => card.textContent)
    }
    expect(titles(false)).toEqual(['b', 'a'])
    expect(titles(true)).toEqual(['a', 'b'])
  })

  it('is chosen from a menu', () => {
    const store = Object.assign(fakeStore(), { setOldestFirst: vi.fn() })
    mountPage('saved', store).querySelector('[title="[[list.sort]]"]').click()
    expect(ui.menu.items.map(item => item.isActive)).toEqual([true, false])
    ui.menu.items[1].run()
    expect(store.setOldestFirst).toHaveBeenCalledWith(true)
    ui.menu = null
  })
})

describe('changing between the lists', () => {
  it('is up to the title on a phone', async () => {
    const host = mountPage('quotes', { ...fakeStore(), quotes: [] })
    host.querySelector('h1 button').click()
    expect(ui.menu.items.map(item => [item.label, item.isActive])).toEqual([
      ['[[nav.saved]]', false],
      ['[[nav.favorites]]', false],
      ['[[nav.quotes]]', true],
      ['[[nav.archive]]', false],
    ])
    ui.menu = null
  })

  it('is up to the sidebar in a wide window', () => {
    layout.wide = true
    expect(mountPage('archive').querySelector('h1 button')).toBeNull()
    layout.wide = false
  })
})

describe('refreshing', () => {
  it('has a button in a wide window, and names the service that did not answer', async () => {
    layout.wide = true
    const refreshSaved = vi.fn(async () => [{ service: 'karakeep', error: 'network_error' }])
    const host = mountPage('saved', { ...fakeStore(), savedArticles: [], refreshSaved })
    host.querySelector('[title="[[refresh.saved]]"]').click()
    await vi.waitFor(() =>
      expect(ui.toast?.text).toBe(
        '[[settings.syncIndex.karakeep.title]]: [[settings.karakeep.errors.networkError]]',
      ),
    )
    expect(refreshSaved).toHaveBeenCalledTimes(1)
    layout.wide = false
  })
})
