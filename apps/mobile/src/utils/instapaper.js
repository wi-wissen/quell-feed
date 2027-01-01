// Instapaper, in both directions: what is saved, archived and liked, and what was deleted.
//
// Instapaper stamps no time on a change, so times cannot tell who was last. Instead we keep
// what Instapaper looked like after the last sync (`known`). Compared with that, both sides
// show what they have changed since:
//
//   changed here   goes there
//   changed there  comes here
//   met for the first time: whoever has it archived or liked is right, nothing gets lost
//
// Deletions work the same way, and only on evidence: Instapaper names what was deleted there,
// and here there is a grave (or a feed article nobody saves any more). An article that is
// merely missing is never deleted anywhere.
//
// Folders have no counterpart here. What is in one stays there and is not brought over.
//
// The API: https://www.instapaper.com/developers

import { CapacitorHttp } from '@capacitor/core'
import { newId } from '@quell-feed/core/id.js'
import { urlKey } from '@quell-feed/core/links.js'
import { addTombstone } from '@quell-feed/core/syncState.js'

const SITE = 'https://www.instapaper.com'
const DEV_PROXY_PATH = '/__dav'
const TIMEOUTS = { connectTimeout: 15000, readTimeout: 30000 }

/** Instapaper's maximum. */
const PAGE_SIZE = 500
/** Asked for again each time: harmless, and it forgives a clock that is wrong by hours. */
const OVERLAP_MS = 24 * 60 * 60 * 1000

export const INSTAPAPER_LINKS = {
  createApp: `${SITE}/developers/applications/create`,
  help: `${SITE}/developers/overview/authentication#accessing-your-own-account`,
}

export const DEFAULT_INSTAPAPER_SETTINGS = { accessToken: '', username: '', lastSync: null }

// ── Signing in ──────────────────────────────────────────────────────────────

/** Our own application at Instapaper. Only there if the build was given one, see README. */
const APPLICATION = {
  id: import.meta.env.VITE_INSTAPAPER_CLIENT_ID || '',
  secret: import.meta.env.VITE_INSTAPAPER_CLIENT_SECRET || '',
}
/** Registered with the application, so it is the same for phone and browser (docs/instapaper.html). */
export const CALLBACK_URL = 'https://quellfeed.de/instapaper.html'
const APP_CALLBACK = 'de.quellfeed://instapaper'

export const canSignIn = Boolean(APPLICATION.id && APPLICATION.secret)

/** Where to send someone who wants to sign in. The callback page reads `state`, too. */
export function getSignInUrl(state) {
  const query = new URLSearchParams({
    client_id: APPLICATION.id,
    redirect_uri: CALLBACK_URL,
    response_type: 'code',
    state,
  })
  return `${SITE}/oauth2/authorize?${query}`
}

/** What Instapaper sent back, or null if this address is something else. */
export function parseCallback(url) {
  if (![CALLBACK_URL, APP_CALLBACK].some(start => url === start || url?.startsWith(`${start}?`))) return null
  const query = new URLSearchParams(url.split('?')[1])
  return { code: query.get('code') || '', state: query.get('state') || '' }
}

export async function exchangeCode(code) {
  const { data } = await send({
    method: 'POST',
    url: `${SITE}/oauth2/token`,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    data: {
      client_id: APPLICATION.id,
      client_secret: APPLICATION.secret,
      redirect_uri: CALLBACK_URL,
      code,
    },
  })
  if (!data?.access_token) throw new Error('invalid_payload')
  return data.access_token
}

// ── Requests ────────────────────────────────────────────────────────────────

const ERRORS = {
  400: 'request_failed',
  401: 'unauthorized',
  403: 'forbidden',
  404: 'not_found',
  429: 'rate_limited',
}

/** Throws the error codes of syncErrors.js. Never logs anything: there is a secret in every request. */
async function send(options) {
  let response
  try {
    if (import.meta.env.DEV && import.meta.env.MODE !== 'test') {
      const { method, url, headers, data } = options
      const body = data && typeof data !== 'string' ? new URLSearchParams(data).toString() : data
      const answer = await fetch(`${DEV_PROXY_PATH}?url=${encodeURIComponent(url)}`, {
        method,
        headers,
        body,
      })
      response = { status: answer.status, data: await answer.text() }
    } else {
      // Following a redirect would carry the token to another place.
      response = await CapacitorHttp.request({ ...TIMEOUTS, disableRedirects: true, ...options })
    }
  } catch {
    throw new Error('network_error')
  }

  const { status } = response
  if (status < 200 || status > 299) {
    throw new Error(ERRORS[status] || (status >= 500 ? 'server_error' : 'request_failed'))
  }
  let { data } = response
  if (typeof data === 'string' && data) {
    try {
      data = JSON.parse(data)
    } catch {
      data = null
    }
  }
  return { data }
}

async function call(token, method, path, body) {
  const headers = { Authorization: `Bearer ${token}`, Accept: 'application/json' }
  if (body) headers['Content-Type'] = 'application/json'
  const { data } = await send({
    method,
    url: `${SITE}/api/2${path}`,
    headers,
    data: body && JSON.stringify(body),
  })
  return data
}

/** Whose token this is. Fails if it is none. */
export async function getAccount(token) {
  const account = await call(token, 'GET', '/me')
  if (!account?.id) throw new Error('invalid_payload')
  return { username: account.username || '' }
}

/** Everything that changed since a time, in all lists, and the ids of what was deleted. */
export async function fetchChanges(token, since) {
  const bookmarks = []
  const deletedIds = []
  for (let offset = 0; ;) {
    const page = await call(token, 'GET', `/bookmarks?since=${since}&limit=${PAGE_SIZE}&offset=${offset}`)
    if (!Array.isArray(page?.bookmarks)) throw new Error('invalid_payload')
    const deleted = page.deleted_ids || []
    bookmarks.push(...page.bookmarks)
    deletedIds.push(...deleted)
    const received = page.bookmarks.length + deleted.length
    offset += received
    if (received < PAGE_SIZE) return { bookmarks, deletedIds }
  }
}

// ── The comparison ──────────────────────────────────────────────────────────

/** What we remember between two syncs: when, and each bookmark by its id. */
export const createEmptyKnown = () => ({ since: null, bookmarks: {} })

export const sinceOf = known => {
  const time = Date.parse(known.since || '')
  return Number.isNaN(time) ? 1 : Math.floor((time - OVERLAP_MS) / 1000)
}

const toIso = seconds => (seconds > 0 ? new Date(seconds * 1000).toISOString() : null)
const timeOf = iso => Date.parse(iso || '') || 0

function toArticle(bookmark, now) {
  const { hostname } = new URL(bookmark.url)
  return {
    id: newId(),
    feedId: null,
    source: hostname.replace(/^www\./, ''),
    url: bookmark.url,
    title: bookmark.title || bookmark.url,
    description: bookmark.description || '',
    image: bookmark.image || null,
    // Filed away over there means done with it.
    isRead: Boolean(bookmark.archived),
    isSaved: true,
    isArchived: Boolean(bookmark.archived),
    isFavorite: Boolean(bookmark.liked),
    savedAt: toIso(bookmark.time) || now,
    publishedAt: toIso(bookmark.pubtime) || toIso(bookmark.time) || now,
    cachedHtml: null,
    updatedAt: now,
  }
}

const isWebUrl = url => /^https?:\/\//i.test(url || '')

/** The bookmarks here and there that have the same address. */
function byAddress(bookmarks) {
  const map = new Map()
  for (const [id, bookmark] of Object.entries(bookmarks)) {
    const key = urlKey(bookmark.url)
    if (!map.has(key)) map.set(key, { id, ...bookmark })
  }
  return map
}

/**
 * Compares and says what to do. Asks nobody and changes nothing itself.
 *
 * @param {{articles: Array, tombstones: object}} local
 * @param {{since: string|null, bookmarks: object}} known the state after the last sync
 * @param {{bookmarks: Array, deletedIds: Array}} changes from fetchChanges()
 * @returns {{articles: Array, tombstones: object, bookmarks: object, pulled: number,
 *   dated: number, todo: Array<{what: string, id?: string, article?: object}>}} `bookmarks` is Instapaper as
 *   it is now, `dated` how many only got their `savedAt` from there, `todo` what has to be done there
 */
export function compare(local, known, changes, now = new Date().toISOString()) {
  const before = known.bookmarks
  const bookmarks = { ...before }
  const fresh = new Map()
  for (const bookmark of changes.bookmarks) {
    if (!isWebUrl(bookmark.url)) continue
    fresh.set(String(bookmark.id), bookmark)
    bookmarks[bookmark.id] = {
      url: bookmark.url,
      isArchived: Boolean(bookmark.archived),
      isFavorite: Boolean(bookmark.liked),
      time: bookmark.time || 0,
    }
  }
  for (const id of changes.deletedIds) delete bookmarks[id]

  // Deleted here, but saved over there once more since? Then it is wanted again. What we know
  // is compared by Instapaper's own time, everything else by the time it was deleted here.
  const isSavedAgain = (id, deletedAt) =>
    before[id] ? bookmarks[id].time > (before[id].time || 0) : bookmarks[id].time * 1000 > timeOf(deletedAt)

  const there = byAddress(bookmarks)
  const wasThere = byAddress(before)
  const graves = new Map(Object.entries(local.tombstones.articles).map(([url, at]) => [urlKey(url), at]))
  const articles = []
  const todo = []
  const here = new Set()
  let { tombstones } = local
  let pulled = 0
  let dated = 0

  for (const article of local.articles) {
    const key = urlKey(article.url)
    const bookmark = there.get(key)
    if (here.has(key) || !isWebUrl(article.url)) {
      articles.push(article)
      continue
    }
    here.add(key)

    if (!article.isSaved) {
      if (!bookmark) articles.push(article)
      else if (before[bookmark.id] && !isSavedAgain(bookmark.id)) {
        // Was saved, and was taken off the list here.
        articles.push(article)
        todo.push({ what: 'delete', id: bookmark.id })
      } else {
        const { isArchived, isFavorite, time } = bookmark
        const savedAt = toIso(time) || now
        articles.push({ ...article, isSaved: true, savedAt, isArchived, isFavorite, updatedAt: now })
        pulled++
      }
      continue
    }

    if (!bookmark) {
      if (!wasThere.has(key)) {
        articles.push(article)
        todo.push({ what: 'create', article })
        continue
      }
      // Deleted there. Out of the reading list, but not out of its feed.
      pulled++
      if (article.feedId) {
        const gone = { isSaved: false, isArchived: false, isFavorite: false, savedAt: null, cachedHtml: null }
        articles.push({ ...article, ...gone, updatedAt: now })
      } else tombstones = addTombstone(tombstones, 'articles', article.url, now)
      continue
    }

    const next = { ...article }
    for (const [flag, what] of [
      ['isArchived', 'move'],
      ['isFavorite', 'like'],
    ]) {
      const mine = Boolean(article[flag])
      const theirs = bookmark[flag]
      if (mine === theirs) continue
      const last = before[bookmark.id]?.[flag]
      // Two sides, one switch: if they differ, only one of them can have changed it.
      const isMineNew = last === undefined ? mine : mine !== last
      if (isMineNew) todo.push({ what, id: bookmark.id, article })
      else next[flag] = theirs
    }
    const hasChanged = next.isArchived !== article.isArchived || next.isFavorite !== article.isFavorite
    if (hasChanged) {
      next.updatedAt = now
      pulled++
    }
    // It was on the list there before it was here, or before we kept the time.
    const isOlder = bookmark.time > 0 && !(Date.parse(article.savedAt || '') <= bookmark.time * 1000)
    if (isOlder) {
      next.savedAt = toIso(bookmark.time)
      dated++
    }
    articles.push(hasChanged || isOlder ? next : article)
  }

  for (const [key, { id }] of there) {
    if (here.has(key)) continue
    const bookmark = fresh.get(id)
    if (graves.has(key) && !isSavedAgain(id, graves.get(key))) {
      todo.push({ what: 'delete', id })
    } else if (bookmark && bookmark.folder_id == null) {
      articles.push(toArticle(bookmark, now))
      pulled++
    }
  }

  articles.sort((a, b) => timeOf(b.publishedAt) - timeOf(a.publishedAt))
  return { articles, tombstones, bookmarks, pulled, dated, todo }
}

/**
 * Does one thing from the list and notes it in `bookmarks`. What fails is not noted, so the
 * next sync finds the difference again.
 */
export async function carryOut(token, { what, id, article }, bookmarks) {
  const at = `/bookmarks/${id}`
  if (what === 'delete') {
    await call(token, 'DELETE', at).catch(err => {
      if (err.message !== 'not_found') throw err
    })
    delete bookmarks[id]
  } else if (what === 'move') {
    const isArchived = Boolean(article.isArchived)
    await call(token, 'POST', `${at}/move`, { section: isArchived ? 'archive' : 'home' })
    bookmarks[id] = { ...bookmarks[id], isArchived }
  } else if (what === 'like') {
    const isFavorite = Boolean(article.isFavorite)
    await call(token, isFavorite ? 'POST' : 'DELETE', `${at}/like`)
    bookmarks[id] = { ...bookmarks[id], isFavorite }
  } else {
    const isArchived = Boolean(article.isArchived)
    const saved = await call(token, 'POST', '/bookmarks', {
      url: article.url,
      title: article.title || undefined,
      description: article.description || undefined,
      archived: isArchived,
      // The address is how we find it again, so it has to stay the one we know.
      canonicalize: false,
    })
    if (!saved?.id) throw new Error('invalid_payload')
    bookmarks[saved.id] = {
      url: article.url,
      isArchived,
      isFavorite: Boolean(saved.liked),
      time: saved.time || 0,
    }
    if (article.isFavorite && !saved.liked) {
      await carryOut(token, { what: 'like', id: saved.id, article }, bookmarks)
    }
  }
}

// ── One page at a time ──────────────────────────────────────────────────────
// The background of the browser extension has neither the list nor `known`. It sends what was
// just done and leaves a note of it, so that the app knows later what was there already. Without
// the note, an article deleted on the phone in the meantime would look new and come back.

/**
 * Takes one step of the extension to Instapaper.
 *
 * @param {{page?: object, url?: string, removed?: boolean, changes?: object}} step see extensionBridge.js
 * @returns {Promise<{at: string, bookmarks: object, isDeleted?: boolean}>} the note for addNote()
 */
export async function sendStep(token, { page, url, removed, changes }) {
  const at = new Date().toISOString()
  const bookmarks = {}
  if (page) {
    await carryOut(token, { what: 'create', article: page }, bookmarks)
  } else if (removed || 'isArchived' in changes) {
    const all = await fetchChanges(token, 1)
    const bookmark = all.bookmarks.find(candidate => urlKey(candidate.url) === urlKey(url))
    if (!bookmark) return { at, bookmarks }
    const { id } = bookmark
    if (removed) {
      await carryOut(token, { what: 'delete', id }, bookmarks)
      return { at, bookmarks, isDeleted: true }
    }
    bookmarks[id] = { url: bookmark.url, isFavorite: Boolean(bookmark.liked), time: bookmark.time || 0 }
    await carryOut(token, { what: 'move', id, article: changes }, bookmarks)
  }
  return { at, bookmarks }
}

/** Adds such a note to what we know. The next sync then asks for everything since that moment. */
export function addNote(known, { at, bookmarks }) {
  return {
    since: known.since && known.since > at ? at : known.since,
    bookmarks: { ...known.bookmarks, ...bookmarks },
  }
}
