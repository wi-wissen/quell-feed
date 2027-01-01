// The part of the extension without a window. It draws the icon, saves and removes pages for
// the panel (apps/mobile/src/popup), and opens the app in a tab. The app itself is the same as
// on the phone; how they talk is described in apps/mobile/src/utils/extensionBridge.js.
//
// It asks the server only when there is a reason: when the browser starts and when the panel
// is opened. Nothing runs on a clock. A page saved elsewhere may look unsaved for a while;
// saving it again does no harm.
//
// It has to work in three situations: alone (pages wait in the inbox until the app is
// opened), with the app open (it takes them at once), and signed in to a server or Instapaper
// (pages go there directly, so the phone has them even if the app is never opened here).
//
// Browsers stop this script whenever it is idle. Nothing may live in variables only.

import { ServerSession } from '@quell-feed/core/server.js'
import {
  changeOnServer,
  removeFromServer,
  saveToServer,
  syncWithServer,
} from '@quell-feed/core/serverSync.js'
import { sendStep } from '../../mobile/src/utils/instapaper.js'

const { action, contextMenus, i18n, pageAction, runtime, scripting, storage, tabs, windows } = chrome

const INBOX = 'inbox:'

const isPage = url => /^https?:/.test(url || '')
const addressOf = url => url.split('#')[0]

// ── The icon ────────────────────────────────────────────────────────────────

/** The address under which this page is on the list, or null. */
async function findSaved(url) {
  const { saved = [], aliases = {} } = await storage.local.get(['saved', 'aliases'])
  const address = addressOf(url)
  return [address, aliases[address]].find(candidate => saved.includes(candidate)) || null
}

async function draw(tab) {
  if (!isPage(tab.url)) return
  const isSaved = Boolean(await findSaved(tab.url))
  const name = isSaved ? 'saved' : 'unsaved'
  const title = { tabId: tab.id, title: i18n.getMessage(isSaved ? 'saved' : 'save') }
  // Firefox has a place for this in the address bar, next to the star. Chrome has not, there
  // it is the extension's button.
  const button = pageAction || action
  const path = pageAction
    ? `/icons/${runtime.getManifest().version}/${name}.svg`
    : { 16: `/icons/${name}-16.png`, 32: `/icons/${name}-32.png`, 64: `/icons/${name}-64.png` }
  // The tab may be gone by now.
  await Promise.all([button.setIcon({ tabId: tab.id, path }), button.setTitle(title)]).catch(() => {})
}

async function drawAll() {
  await Promise.all((await tabs.query({})).map(draw))
}

// ── Saving and removing ─────────────────────────────────────────────────────

let queue = Promise.resolve()
/** One after the other: two quick clicks must not work on the same list at once. */
function run(step) {
  const result = queue.then(step)
  queue = result.catch(err => console.warn('[quell]', err.message))
  return result
}

async function setSaved(url, isSaved) {
  const { saved = [] } = await storage.local.get('saved')
  const others = saved.filter(address => address !== url)
  await storage.local.set({ saved: isSaved ? [...others, url] : others })
}

async function capture(tab) {
  try {
    const target = { tabId: tab.id }
    await scripting.executeScript({ target, files: ['/capture.js'] })
    const [{ result }] = await scripting.executeScript({ target, func: () => globalThis.quellFeedCapture() })
    if (result) return result
  } catch (err) {
    // Some pages are closed to every extension, a PDF for example. The address will do.
    console.warn('[quell] page not readable:', err.message)
  }
  const url = addressOf(tab.url)
  return { url, title: tab.title || url, source: new URL(url).hostname.replace(/^www\./, '') }
}

const putInInbox = entry => storage.local.set({ [`${INBOX}${Date.now()}`]: entry })

/** What the panel shows after a step. */
async function stateOf(url) {
  const { saved = [], archived = [] } = await storage.local.get(['saved', 'archived'])
  if (!saved.includes(url)) return 'removed'
  return archived.includes(url) ? 'archived' : 'saved'
}

/** The page of a tab goes on the list, unless it is there already. */
async function save(tab) {
  const known = await findSaved(tab.url)
  const page = await capture(tab)
  if (known) return { page: { ...page, url: known }, state: await stateOf(known) }

  const address = addressOf(tab.url)
  if (page.url !== address) {
    const { aliases = {} } = await storage.local.get('aliases')
    await storage.local.set({ aliases: { ...aliases, [address]: page.url } })
  }
  // The address the page names for itself may be on the list, too.
  if ((await stateOf(page.url)) === 'removed') {
    await putInInbox({ page })
    await setSaved(page.url, true)
  }
  return { page, state: await stateOf(page.url) }
}

async function remove(url) {
  await putInInbox({ url, removed: true })
  await setSaved(url, false)
  return { state: 'removed' }
}

async function change(url, changes) {
  await putInInbox({ url, changes })
  if ('isArchived' in changes) {
    const { archived = [] } = await storage.local.get('archived')
    const others = archived.filter(address => address !== url)
    await storage.local.set({ archived: changes.isArchived ? [...others, url] : others })
  }
  return { state: await stateOf(url) }
}

async function readInbox() {
  const everything = await storage.local.get(null)
  return Object.entries(everything)
    .filter(([key]) => key.startsWith(INBOX))
    .sort()
}

/** Takes what is in the inbox to where its user is signed in. */
async function deliver() {
  // One that does not answer keeps nothing back from the other.
  await deliverToInstapaper().catch(err => console.warn('[quell] Instapaper:', err.message))
  await deliverToServer()
}

/** The steps stay in the inbox: the app has to hear of them, and only it has the text. */
async function deliverToInstapaper() {
  const { instapaper: token, server } = await storage.local.get(['instapaper', 'server'])
  // An open app does it itself.
  if (!token || (await findApp(tab => !tab.discarded))) return

  for (const [key, entry] of await readInbox()) {
    if (entry.note) continue
    try {
      const note = await sendStep(token, entry)
      if (note.isDeleted && !server) {
        // The app learns that from Instapaper, and then also if it was saved again since.
        const same = (await readInbox()).filter(([, { page, url }]) => (page?.url || url) === entry.url)
        await storage.local.remove(same.map(([name]) => name))
      } else if ((await storage.local.get(key))[key]) {
        await storage.local.set({ [key]: { ...entry, note } })
      }
    } catch (err) {
      // Something about this one page. The others can go, and the app tries this one again.
      if (err.message !== 'request_failed') throw err
    }
  }
}

async function deliverToServer() {
  const { server } = await storage.local.get('server')
  if (!server) return
  const session = new ServerSession(server)
  const entries = await readInbox()

  for (const [key, entry] of entries) {
    if (entry.removed) await removeFromServer(session, entry.url)
    else if (entry.changes) await changeOnServer(session, entry.url, entry.changes)
    else {
      const { html, ...article } = entry.page
      // The text first: as soon as the article is there, another device may ask for it.
      if (html) await session.putSnapshot(article.url, html)
      await saveToServer(session, article)
    }
    await storage.local.remove(key)
  }
  if (entries.length > 0) await storage.local.set({ serverChanged: Date.now() })
}

/** What was saved on the phone is to be a filled icon here, too. */
async function checkServer() {
  await deliver()
  const { server } = await storage.local.get('server')
  if (!server) return
  const { articles } = await syncWithServer({}, new ServerSession(server))
  const addresses = list => list.map(article => article.url)
  await storage.local.set({
    saved: addresses(articles.filter(article => article.isSaved)),
    archived: addresses(articles.filter(article => article.isArchived)),
  })
}

// ── The app ─────────────────────────────────────────────────────────────────

async function findApp(isWanted = () => true) {
  const url = runtime.getURL('/index.html')
  return (await tabs.query({})).find(tab => tab.url?.startsWith(url) && isWanted(tab))
}

/**
 * One tab is enough: two would write over each other's list. It may be in another window, so
 * that has to come to the front as well.
 */
async function openApp(article) {
  if (article) await storage.local.set({ show: article })
  const open = await findApp()
  if (!open) return tabs.create({ url: runtime.getURL('/index.html') })
  await tabs.update(open.id, { active: true })
  await windows.update(open.windowId, { focused: true })
}

// ── Events ──────────────────────────────────────────────────────────────────

const STEPS = {
  save: async ({ tabId }) => save(await tabs.get(tabId)),
  remove: ({ url }) => remove(url),
  change: ({ url, changes }) => change(url, changes),
}

runtime.onMessage.addListener((message, _, answer) => {
  if (message.what === 'open') {
    openApp(message.url).then(() => answer({}))
    return true
  }
  const step = STEPS[message.what]
  if (!step) return false
  run(() => step(message)).then(answer, () => answer({ state: 'failed' }))
  // After the answer: the panel does not wait for the network.
  run(message.what === 'save' ? checkServer : deliver).catch(() => {})
  // The answer comes later.
  return true
})

// In Firefox the button in the toolbar opens the app, the icon in the address bar has the
// panel. Chrome has one button for both, so there the panel leads to the app.
if (pageAction) action.onClicked.addListener(() => openApp())

runtime.onInstalled.addListener(() => {
  contextMenus.create({ id: 'open', title: i18n.getMessage('open'), contexts: ['action'] }, () => {
    // Exists already after an update.
    void runtime.lastError
  })
  drawAll()
})
contextMenus.onClicked.addListener(() => openApp())
runtime.onStartup.addListener(() => run(checkServer).catch(() => {}))

tabs.onUpdated.addListener((_, change, tab) => {
  if (change.url || change.status) draw(tab)
})
storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && (changes.saved || changes.aliases)) drawAll()
})
