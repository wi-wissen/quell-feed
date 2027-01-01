import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CapacitorHttp } from '@capacitor/core'
import {
  addNote,
  carryOut,
  compare,
  createEmptyKnown,
  fetchChanges,
  getAccount,
  parseCallback,
  sendStep,
  sinceOf,
} from '../src/utils/instapaper.js'

vi.mock('@capacitor/core', () => ({ CapacitorHttp: { request: vi.fn() } }))

const TOKEN = 'secret-token'

/** Instapaper, as far as the app uses it. Its clock counts seconds. */
function createInstapaper() {
  const state = { bookmarks: new Map(), deleted: [], clock: 1_800_000_000, nextId: 1, calls: [] }
  const add = bookmark => {
    const id = state.nextId++
    const defaults = { liked: false, archived: false, folder_id: null, time: ++state.clock }
    state.bookmarks.set(id, { id, title: `Title ${id}`, ...defaults, ...bookmark })
    return id
  }
  const answer = ({ method, url, data }) => {
    const { pathname, searchParams } = new URL(url)
    const body = data && JSON.parse(data)
    state.calls.push(`${method} ${pathname.replace('/api/2', '')}`)
    const [, id, verb] = pathname.match(/\/bookmarks\/(\d+)(?:\/(\w+))?$/) || []
    if (!id && method === 'GET') {
      const all = [
        ...[...state.bookmarks.values()].map(bookmark => ({ bookmark })),
        ...state.deleted.map(deleted => ({ deleted })),
      ]
      const offset = Number(searchParams.get('offset'))
      const page = all.slice(offset, offset + Number(searchParams.get('limit')))
      return {
        bookmarks: page.flatMap(({ bookmark }) => (bookmark ? [bookmark] : [])),
        deleted_ids: page.flatMap(({ deleted }) => (deleted ? [deleted] : [])),
      }
    }
    if (!id) return state.bookmarks.get(add(body))
    const bookmark = state.bookmarks.get(Number(id))
    if (!bookmark) return null
    if (verb === 'like') bookmark.liked = method === 'POST'
    else if (verb === 'move') bookmark.archived = body.section === 'archive'
    else if (method === 'DELETE') {
      state.bookmarks.delete(Number(id))
      state.deleted.push(Number(id))
    }
    return bookmark
  }
  CapacitorHttp.request.mockImplementation(async options => {
    const data = answer(options)
    return data ? { status: 200, data } : { status: 404, data: '' }
  })
  return { ...state, state, add }
}

/** One device: its articles, its graves and what it knows of Instapaper. */
function createDevice(articles = []) {
  return { articles, tombstones: { feeds: {}, articles: {} }, known: createEmptyKnown() }
}

async function sync(device) {
  const changes = await fetchChanges(TOKEN, sinceOf(device.known))
  const { todo, bookmarks, ...result } = compare(device, device.known, changes)
  for (const step of todo) await carryOut(TOKEN, step, bookmarks)
  Object.assign(device, { articles: result.articles, tombstones: result.tombstones })
  device.known = { since: new Date().toISOString(), bookmarks }
  return { pushed: todo.length, pulled: result.pulled }
}

const link = (name, overrides = {}) => ({
  id: name,
  feedId: null,
  url: `https://example.com/${name}`,
  title: name,
  isSaved: true,
  isArchived: false,
  isFavorite: false,
  publishedAt: '2026-07-01T10:00:00.000Z',
  updatedAt: '2026-07-01T10:00:00.000Z',
  ...overrides,
})
const NOTHING = { pushed: 0, pulled: 0 }

let instapaper
beforeEach(() => {
  instapaper = createInstapaper()
})
const remote = () => [...instapaper.bookmarks.values()]

describe('the first sync', () => {
  it('brings both sides together, and then there is nothing left to do', async () => {
    instapaper.add({ url: 'https://example.org/there', archived: true, liked: true })
    const device = createDevice([link('here', { isFavorite: true })])

    expect(await sync(device)).toEqual({ pushed: 1, pulled: 1 })
    expect(device.articles.map(a => a.url).sort()).toEqual([
      'https://example.com/here',
      'https://example.org/there',
    ])
    expect(device.articles.find(a => a.url.endsWith('there'))).toMatchObject({
      isArchived: true,
      isFavorite: true,
      isRead: true,
    })
    expect(remote().find(b => b.url.endsWith('/here'))).toMatchObject({ liked: true, archived: false })
    expect(await sync(device)).toEqual(NOTHING)
  })

  it('recognizes the same page, and keeps the star and the archive of either side', async () => {
    instapaper.add({ url: 'https://www.example.com/a/', liked: true })
    const device = createDevice([link('a', { isArchived: true })])
    await sync(device)
    expect(device.articles).toHaveLength(1)
    expect(device.articles[0]).toMatchObject({ isArchived: true, isFavorite: true })
    expect(remote()).toHaveLength(1)
    expect(remote()[0]).toMatchObject({ archived: true, liked: true })
    expect(await sync(device)).toEqual(NOTHING)
  })

  it('takes over when it was saved there', async () => {
    instapaper.add({ url: 'https://example.org/there', time: 1_600_000_000, pubtime: 1_500_000_000 })
    instapaper.add({ url: 'https://example.com/both', time: 1_600_000_100 })
    const device = createDevice([link('both', { savedAt: '2026-07-01T10:00:00.000Z' })])

    expect(await sync(device)).toEqual({ pushed: 0, pulled: 1 })
    const savedAt = name => device.articles.find(a => a.url.endsWith(name)).savedAt
    expect(savedAt('there')).toBe(new Date(1_600_000_000_000).toISOString())
    expect(savedAt('both')).toBe(new Date(1_600_000_100_000).toISOString())
  })

  it('leaves folders and private notes where they are', async () => {
    instapaper.add({ url: 'https://example.com/filed', folder_id: 7 })
    instapaper.add({ url: null })
    const device = createDevice()
    expect(await sync(device)).toEqual(NOTHING)
    expect(device.articles).toEqual([])
    expect(remote()).toHaveLength(2)
  })
})

describe('later changes', () => {
  let device
  beforeEach(async () => {
    device = createDevice([link('a')])
    await sync(device)
    instapaper.calls.length = 0
  })

  it('go there without saving the page anew, which would move it to the top', async () => {
    Object.assign(device.articles[0], { isArchived: true, isFavorite: true })
    await sync(device)
    expect(remote()[0]).toMatchObject({ archived: true, liked: true })
    expect(instapaper.calls).not.toContain('POST /bookmarks')
    Object.assign(device.articles[0], { isArchived: false, isFavorite: false })
    await sync(device)
    expect(remote()[0]).toMatchObject({ archived: false, liked: false })
  })

  it('come from there', async () => {
    Object.assign(remote()[0], { archived: true, liked: true })
    expect(await sync(device)).toEqual({ pushed: 0, pulled: 1 })
    expect(device.articles[0]).toMatchObject({ isArchived: true, isFavorite: true })
  })

  it('meet, if each side changed something else', async () => {
    device.articles[0].isFavorite = true
    remote()[0].archived = true
    await sync(device)
    expect(device.articles[0]).toMatchObject({ isArchived: true, isFavorite: true })
    expect(remote()[0]).toMatchObject({ archived: true, liked: true })
  })
})

describe('deletions', () => {
  const bury = device => {
    const [{ url }] = device.articles.splice(0, 1)
    device.tombstones.articles[url] = new Date().toISOString()
  }

  it('go there', async () => {
    const device = createDevice([link('a')])
    await sync(device)
    bury(device)
    await sync(device)
    expect(remote()).toEqual([])
    expect(await sync(device)).toEqual(NOTHING)
  })

  it('come from there, and leave a feed article in its feed', async () => {
    const device = createDevice([link('a'), link('b', { feedId: 'f-1' })])
    await sync(device)
    instapaper.state.deleted.push(...instapaper.bookmarks.keys())
    instapaper.bookmarks.clear()
    await sync(device)
    expect(device.articles).toHaveLength(1)
    expect(device.articles[0]).toMatchObject({ id: 'b', isSaved: false })
    expect(device.tombstones.articles).toHaveProperty(['https://example.com/a'])
    expect(await sync(device)).toEqual(NOTHING)
  })

  it('takes a feed article off the list there, too', async () => {
    const device = createDevice([link('b', { feedId: 'f-1' })])
    await sync(device)
    device.articles[0].isSaved = false
    await sync(device)
    expect(remote()).toEqual([])
  })

  it('do not hold against a page that was saved there once more', async () => {
    const device = createDevice([link('a')])
    await sync(device)
    bury(device)
    remote()[0].time += 100
    await sync(device)
    expect(remote()).toHaveLength(1)
    expect(device.articles).toHaveLength(1)
  })

  it('never follow from something merely being missing', async () => {
    const device = createDevice([link('a')])
    await sync(device)
    // The app was reinstalled, or its storage is gone.
    const empty = createDevice()
    await sync(empty)
    expect(remote()).toHaveLength(1)
    expect(empty.articles).toHaveLength(1)
  })
})

describe('requests', () => {
  it('fetches page after page, counting deleted ones as well', async () => {
    for (let n = 0; n < 700; n++) instapaper.add({ url: `https://example.com/${n}` })
    instapaper.state.deleted.push(9001, 9002)
    const { bookmarks, deletedIds } = await fetchChanges(TOKEN, 1)
    expect(bookmarks).toHaveLength(700)
    expect(deletedIds).toHaveLength(2)
  })

  it('sends the token only to Instapaper and follows no redirect', async () => {
    CapacitorHttp.request.mockResolvedValue({ status: 200, data: '{"id":1,"username":"someone"}' })
    expect(await getAccount(TOKEN)).toEqual({ username: 'someone' })
    const [options] = CapacitorHttp.request.mock.lastCall
    expect(options.url).toMatch(/^https:\/\/www\.instapaper\.com\//)
    expect(options.disableRedirects).toBe(true)
    expect(options.headers.Authorization).toBe(`Bearer ${TOKEN}`)
  })

  it('says what went wrong without the token', async () => {
    for (const [status, message] of [
      [302, 'request_failed'],
      [401, 'unauthorized'],
      [429, 'rate_limited'],
      [503, 'server_error'],
    ]) {
      CapacitorHttp.request.mockResolvedValue({ status, data: '' })
      await expect(getAccount(TOKEN)).rejects.toThrow(new Error(message))
    }
    CapacitorHttp.request.mockRejectedValue(new Error(`failed with ${TOKEN}`))
    await expect(getAccount(TOKEN)).rejects.toThrow(new Error('network_error'))
  })

  it('does not mind deleting what is gone already, and stops at a real error', async () => {
    await expect(carryOut(TOKEN, { what: 'delete', id: '5' }, {})).resolves.toBeUndefined()
    CapacitorHttp.request.mockResolvedValue({ status: 500, data: '' })
    const bookmarks = { 5: { url: 'https://example.com/a', isArchived: false } }
    const step = { what: 'move', id: '5', article: { isArchived: true } }
    await expect(carryOut(TOKEN, step, bookmarks)).rejects.toThrow('server_error')
    expect(bookmarks[5].isArchived).toBe(false)
  })
})

describe('the way back from signing in', () => {
  it('knows the address on the website and the one of the app, and no other', () => {
    const answer = { code: 'c', state: 's' }
    expect(parseCallback('https://quellfeed.de/instapaper.html?code=c&state=s')).toEqual(answer)
    expect(parseCallback('de.quellfeed://instapaper?code=c&state=s')).toEqual(answer)
    expect(parseCallback('https://quellfeed.de/instapaper.html.evil?code=c')).toBeNull()
    expect(parseCallback('de.quellfeed://setup#abc')).toBeNull()
    expect(parseCallback(undefined)).toBeNull()
  })
})

describe('what the browser extension sends while the app is closed', () => {
  const page = { url: 'https://example.com/a', title: 'A', html: '<p>A</p>' }

  /** The app opens: it hears of the step, and has the article on its list. */
  function open(device, note, article) {
    device.known = addNote(device.known, note)
    if (article) device.articles = [...device.articles, article]
  }

  it('is there at once, and the app has nothing left to do', async () => {
    const device = createDevice()
    await sync(device)
    const note = await sendStep(TOKEN, { page })
    expect(remote()).toMatchObject([{ url: page.url, archived: false }])
    expect(JSON.stringify(remote())).not.toContain('<p>')
    open(device, note, link('a'))
    expect(await sync(device)).toMatchObject({ pushed: 0 })
    expect(device.articles).toHaveLength(1)
  })

  it('does not bring back what was deleted on the phone since', async () => {
    const device = createDevice()
    await sync(device)
    const note = await sendStep(TOKEN, { page })
    const [id] = instapaper.bookmarks.keys()
    await carryOut(TOKEN, { what: 'delete', id }, {})
    open(device, note, link('a'))
    await sync(device)
    expect(device.articles).toEqual([])
    expect(remote()).toEqual([])
  })

  it('does not undo what was archived on the phone since', async () => {
    const device = createDevice()
    const note = await sendStep(TOKEN, { page })
    const [id] = instapaper.bookmarks.keys()
    await carryOut(TOKEN, { what: 'move', id, article: { isArchived: true } }, {})
    open(device, note, link('a'))
    await sync(device)
    expect(device.articles).toMatchObject([{ isArchived: true }])
    expect(remote()).toMatchObject([{ archived: true }])
  })

  it('archives and deletes what it finds by its address', async () => {
    const id = instapaper.add({ url: 'https://www.example.com/a/', liked: true })
    const note = await sendStep(TOKEN, { url: page.url, changes: { isArchived: true } })
    expect(remote()).toMatchObject([{ archived: true }])
    expect(note.bookmarks[id]).toMatchObject({ isArchived: true, isFavorite: true })
    expect(await sendStep(TOKEN, { url: page.url, removed: true })).toMatchObject({ isDeleted: true })
    expect(remote()).toEqual([])
    // Nothing there: nothing to do.
    expect((await sendStep(TOKEN, { url: page.url, removed: true })).isDeleted).toBeUndefined()
  })

  it('asks for nothing when only a summary was added', async () => {
    await sendStep(TOKEN, { url: page.url, changes: { summary: 'Short' } })
    expect(instapaper.calls).toEqual([])
  })

  it('looks back to the moment of the step', () => {
    const at = '2026-07-01T10:00:00.000Z'
    const known = { since: '2026-07-05T10:00:00.000Z', bookmarks: { 1: {} } }
    expect(addNote(known, { at, bookmarks: { 2: {} } })).toEqual({ since: at, bookmarks: { 1: {}, 2: {} } })
    expect(addNote(createEmptyKnown(), { at, bookmarks: {} }).since).toBeNull()
  })
})
