import { beforeEach, describe, expect, it, vi } from 'vitest'
import { matchesQuery } from '../src/utils/listSearch.js'
import { readingMinutes } from '@quell-feed/core/readingTime.js'
import { deleteArticle, toggleArchive } from '../src/utils/articleActions.js'
import { ui } from '../src/utils/ui.js'

describe('matchesQuery', () => {
  const article = { title: 'Die Nacht der Falter' }
  it('looks at title and source, ignoring case and stray spaces', () => {
    expect(matchesQuery(article, 'Spektrum', ' falter ')).toBe(true)
    expect(matchesQuery(article, 'Spektrum', 'SPEK')).toBe(true)
    expect(matchesQuery(article, 'Spektrum', 'heise')).toBe(false)
  })
  it('lets everything through without a query, and survives missing fields', () => {
    expect(matchesQuery(article, 'Spektrum', '')).toBe(true)
    expect(matchesQuery({}, null, 'x')).toBe(false)
  })
})

describe('readingMinutes', () => {
  it('counts words, not markup or scripts', () => {
    const words = 'wort '.repeat(720)
    expect(readingMinutes(`<p class="a b c">${words}</p><script>${words}</script>`)).toBe(3)
  })
  it('never claims zero minutes for a short text, and nothing without one', () => {
    expect(readingMinutes('<p>Kurz.</p>')).toBe(1)
    expect(readingMinutes('')).toBe(0)
    expect(readingMinutes(undefined)).toBe(0)
  })
})

describe('archiving and deleting', () => {
  const t = key => key
  const article = { id: '1', isSaved: true, isArchived: false, isFavorite: true, cachedHtml: '<p>x</p>' }
  let store
  beforeEach(() => {
    store = {
      archiveArticle: vi.fn(),
      unarchiveArticle: vi.fn(),
      toggleSave: vi.fn(),
      restoreArticle: vi.fn(),
    }
  })

  it('archives, and restores in the archive', async () => {
    await toggleArchive(store, t, article)
    expect(store.archiveArticle).toHaveBeenCalledWith('1')
    expect(ui.toast.text).toBe('archive.archived')
    await toggleArchive(store, t, { ...article, isArchived: true })
    expect(store.unarchiveArticle).toHaveBeenCalledWith('1')
  })

  it('undo brings the article back as it was, whatever the action did to it', async () => {
    const mine = { ...article }
    store.toggleSave.mockImplementation(() => Object.assign(mine, { isSaved: false, cachedHtml: null }))
    await deleteArticle(store, t, mine)
    expect(ui.toast.text).toBe('article.deleted')
    await ui.toast.action.run()
    expect(store.restoreArticle).toHaveBeenCalledWith(article)
  })
})
