import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import ArticleCard from '../src/components/ArticleCard.vue'
import { shareArticle } from '../src/utils/share.js'
import { ui } from '../src/utils/ui.js'
import { mountInApp } from './setup/mount.js'

vi.mock('../src/utils/share.js', () => ({ shareArticle: vi.fn(), copyLink: vi.fn() }))

function article(overrides = {}) {
  return {
    id: 'a-1',
    feedId: 'f-1',
    title: 'An article',
    description: 'Its teaser',
    url: 'https://example.com/article',
    publishedAt: new Date().toISOString(),
    isRead: false,
    isSaved: false,
    isArchived: false,
    ...overrides,
  }
}

const store = {
  toggleSave: vi.fn(),
  archiveArticle: vi.fn(),
  unarchiveArticle: vi.fn(),
  removeArticle: vi.fn(),
}
const mount = props => mountInApp(ArticleCard, { props, store })

/** A finger moves over the card by `distance` pixels and lets go. */
async function swipe(host, distance, pointerType = 'touch') {
  const row = host.firstElementChild
  for (const [type, x] of [
    ['pointerdown', 200],
    ['pointermove', 200 + distance / 2],
    ['pointermove', 200 + distance],
    ['pointerup', 200 + distance],
  ]) {
    const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: 50 })
    Object.defineProperty(event, 'pointerType', { value: pointerType })
    row.dispatchEvent(event)
    await nextTick()
  }
}

const menuLabels = () => ui.menu.items.filter(Boolean).map(item => item.label)
const openMenu = host => host.querySelector('[title="[[article.more]]"]').click()

beforeEach(() => {
  vi.clearAllMocks()
  document.body.innerHTML = ''
})

// One verb, every list: a gesture whose meaning depends on the tab cannot be learned.
describe('swiping right shares everywhere', () => {
  for (const [context, props] of [
    ['feed', article()],
    ['saved', article({ isSaved: true })],
    ['archive', article({ isSaved: true, isArchived: true, isRead: true })],
  ]) {
    it(`shares in the ${context}`, async () => {
      await swipe(mount({ article: props, context }), 120)
      expect(shareArticle).toHaveBeenCalledTimes(1)
    })
  }
})

describe('swiping left does what the list is for', () => {
  it('saves in the feed', async () => {
    await swipe(mount({ article: article(), context: 'feed' }), -120)
    expect(store.toggleSave).toHaveBeenCalledWith('a-1')
  })

  it('archives in the saved list', async () => {
    await swipe(mount({ article: article({ isSaved: true }), context: 'saved' }), -120)
    expect(store.archiveArticle).toHaveBeenCalledWith('a-1')
  })

  it('restores in the archive', async () => {
    await swipe(mount({ article: article({ isSaved: true, isArchived: true }), context: 'archive' }), -120)
    expect(store.unarchiveArticle).toHaveBeenCalledWith('a-1')
  })

  it('does nothing when the finger lets go early, or is a mouse', async () => {
    const host = mount({ article: article(), context: 'feed' })
    await swipe(host, -60)
    await swipe(host, -200, 'mouse')
    expect(store.toggleSave).not.toHaveBeenCalled()
  })
})

describe('the menu of a card', () => {
  it('never deletes a link without saying so, and offers no second name for it', () => {
    openMenu(mount({ article: article({ feedId: null, isSaved: true }), context: 'saved' }))
    expect(menuLabels()).toContain('[[article.delete]]')
    expect(menuLabels()).not.toContain('[[article.removeFromList]]')
    expect(ui.menu.items.at(-1).danger).toBe(true)
  })

  it('offers to save what is not saved, and to remove what is', () => {
    openMenu(mount({ article: article() }))
    expect(menuLabels()).toContain('[[article.save]]')
    openMenu(mount({ article: article({ isSaved: true }) }))
    expect(menuLabels()).toContain('[[article.removeFromList]]')
  })
})

describe('the card itself', () => {
  it('is a link to the article', () => {
    const link = mount({ article: article({ id: 'https://a.b/c' }) }).querySelector('a')
    expect(link.getAttribute('href')).toBe(`#/article/${encodeURIComponent('https://a.b/c')}`)
  })

  it('marks what has not been read', () => {
    const isUnread = props => Boolean(mount({ article: article(props) }).querySelector('.is-unread'))
    expect(isUnread({})).toBe(true)
    expect(isUnread({ isRead: true })).toBe(false)
  })
})
