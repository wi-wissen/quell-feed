import { toRaw } from 'vue'

/**
 * Keeps the app's tab and the rest of the extension (apps/extension/src/background.js and the
 * panel in ../popup) on the same page. They share nothing but `storage.local`, with these
 * entries:
 *
 *   inbox:…   what the background has saved, changed or removed and nobody has heard of yet,
 *             one entry each, so that adding and taking out never collide. `note` says that it
 *             is at Instapaper already (sendStep() in instapaper.js)
 *   saved     the addresses on the reading list and in the archive, for the icon
 *   archived  those of them that are in the archive
 *   server    address and refresh token, so the background can save there itself
 *   instapaper  the access token, for the same reason
 *   ai        what the panel needs to summarize, or null
 *   show      the address of an article the panel wants to see in the reading view
 *
 * The app is the owner of `saved`, `archived`, `server`, `instapaper` and `ai`.
 */
export async function startExtensionBridge(store, showArticle) {
  const { storage } = globalThis.chrome
  let queue = Promise.resolve()

  async function emptyInbox() {
    const entries = Object.entries(await storage.local.get(null)).filter(([key]) => key.startsWith('inbox:'))
    for (const [key, entry] of entries.sort()) {
      if (entry.note) await store.noteInstapaper(entry.note)
      if (entry.removed) await removeByUrl(store, entry.url)
      else if (entry.changes) await store.changeArticle(entry.url, entry.changes)
      else await store.addCapturedPage(entry.page)
      await storage.local.remove(key)
    }
  }

  let known = ''
  async function publish() {
    const { baseUrl, refreshToken, approved } = store.settings.server
    const saved = store.articles.filter(article => article.isSaved)
    const ai = store.settings.ai
    const state = {
      saved: saved.map(article => article.url),
      archived: saved.filter(article => article.isArchived).map(article => article.url),
      server: refreshToken && approved ? { baseUrl, refreshToken } : null,
      instapaper: store.settings.instapaper.accessToken || null,
      ai: store.aiReady ? (ai.provider === 'server' ? { provider: 'server' } : { ...toRaw(ai) }) : null,
    }
    const text = JSON.stringify(state)
    if (text === known) return
    known = text
    await storage.local.set(state)
  }

  async function show() {
    const { show: url } = await storage.local.get('show')
    if (!url) return
    await storage.local.remove('show')
    const article = store.articles.find(a => a.url === url)
    if (article) showArticle(article)
  }

  // One after the other, so that nothing is read twice.
  const run = step => (queue = queue.then(step).catch(err => console.warn('[extension]', err.message)))

  function onChanged(changes, area) {
    if (area !== 'local') return
    if (Object.keys(changes).some(key => key.startsWith('inbox:') && changes[key].newValue)) run(emptyInbox)
    if (changes.show?.newValue) run(show)
    // The background has written to the server itself.
    if (changes.serverChanged) run(() => store.catchUpWithServer())
  }

  storage.onChanged.addListener(onChanged)
  await run(emptyInbox)
  await run(publish)
  run(show)
  const stopWatching = store.$subscribe(() => run(publish), { detached: true })

  return () => {
    storage.onChanged.removeListener(onChanged)
    stopWatching()
  }
}

async function removeByUrl(store, url) {
  const article = store.articles.find(a => a.url === url)
  if (article?.isSaved) await store.toggleSave(article.id)
}
