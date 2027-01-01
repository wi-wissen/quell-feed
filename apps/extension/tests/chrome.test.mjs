import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { chromium } from 'playwright'
import { removeFromServer, saveToServer } from '@quell-feed/core/serverSync.js'
import { newUser, startMail, startServer, until, PASSWORD } from '../../server/tests/harness.mjs'
import { startNewspaper } from './site.mjs'

let mail
let server
let site
let context
let worker

/**
 * The extension as built, with one difference: a test cannot press the real button, so the
 * permission that comes with a click (activeTab) is given in advance.
 */
function prepareExtension() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quell-extension-'))
  fs.cpSync(path.join(import.meta.dirname, '../dist/chrome'), dir, { recursive: true })
  const file = path.join(dir, 'manifest.json')
  const manifest = JSON.parse(fs.readFileSync(file, 'utf8'))
  fs.writeFileSync(file, JSON.stringify({ ...manifest, host_permissions: ['*://*/*'] }))
  return dir
}

/**
 * The panel, opened in a tab, because a test cannot open the real one. The page is told that
 * the given tab is still the one in front.
 */
async function openPanel(page) {
  const tab = await worker.evaluate(
    async url => (await chrome.tabs.query({})).find(candidate => candidate.url === url),
    page.url(),
  )
  const panel = await context.newPage()
  panel.on('pageerror', err => problems.push(err.message))
  await panel.addInitScript(active => {
    const query = chrome.tabs.query.bind(chrome.tabs)
    chrome.tabs.query = async filter => (filter.active ? [active] : query(filter))
  }, tab)
  await panel.goto(`chrome-extension://${new URL(worker.url()).host}/popup.html`)
  return panel
}

/** Opening the panel is what saves a page. */
async function save(page) {
  const panel = await openPanel(page)
  await panel.getByText('On your reading list').waitFor()
  await panel.close()
}

const titleOf = page =>
  worker.evaluate(async url => {
    const tab = (await chrome.tabs.query({})).find(candidate => candidate.url === url)
    return chrome.action.getTitle({ tabId: tab.id })
  }, page.url())

const isFilled = async page => (await titleOf(page)) === 'Saved in Quell Feed'
const stored = key => worker.evaluate(name => chrome.storage.local.get(name), key)

async function visit(pathname) {
  const page = await context.newPage()
  await page.goto(site.url + pathname)
  return page
}

async function openApp() {
  const page = await context.newPage()
  page.on('pageerror', err => problems.push(err.message))
  page.on('console', message => {
    if (/Content Security Policy|unsafe-eval/.test(message.text())) problems.push(message.text())
  })
  await page.goto(`chrome-extension://${new URL(worker.url()).host}/index.html`)
  return page
}

const problems = []

beforeAll(async () => {
  ;[mail, site] = await Promise.all([startMail(), startNewspaper()])
  server = await startServer({ SIGNUP: 'open', SMTP_HOST: '127.0.0.1', SMTP_PORT: mail.port })
})
afterAll(async () => {
  await server?.stop()
  mail?.stop()
  site?.stop()
})

beforeEach(async () => {
  const extension = prepareExtension()
  context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    locale: 'en-US',
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`, '--lang=en-US'],
  })
  context.setDefaultTimeout(10000)
  worker = context.serviceWorkers()[0] || (await context.waitForEvent('serviceworker'))
})
afterEach(() => context?.close())

describe('without a server', () => {
  it('saves what its user sees, shows it, and takes it off the list again', async () => {
    await (await visit('/login')).close()
    const page = await visit('/story/harbour?utm_source=mail#top')
    await until(async () => (await titleOf(page)) === 'Save to Quell Feed', 'the outlined icon')

    await save(page)
    await until(() => isFilled(page), 'the filled icon')
    const inbox = Object.entries(await stored(null)).find(([key]) => key.startsWith('inbox:'))[1]
    expect(inbox.page.url).toBe(`${site.url}/story/harbour`)
    expect(inbox.page.html).not.toMatch(/tracker-code|typed secret/)

    const app = await openApp()
    await app.getByText('Story harbour').first().click()
    const article = app.frameLocator('iframe')
    await article.getByText('Only for subscribers').first().waitFor()

    // The app knows it now, and the inbox is empty.
    await until(
      async () => !Object.keys(await stored(null)).some(key => key.startsWith('inbox:')),
      'an empty inbox',
    )

    // Archived in the panel, then taken off the list.
    const panel = await openPanel(page)
    await panel.getByText('min read').waitFor()
    await panel.getByRole('button', { name: 'Archive', exact: true }).click()
    await panel.getByText('Archived', { exact: true }).waitFor()
    await until(async () => (await stored('archived')).archived.length === 1, 'the archive')
    await until(() => isFilled(page), 'the icon, still filled')
    await panel.getByRole('button', { name: 'Remove' }).click()
    await until(async () => !(await isFilled(page)), 'the outlined icon')
    await until(async () => (await stored('saved')).saved.length === 0, 'an empty list')
    expect(problems).toEqual([])
  })

  it('goes from the panel to the article, in the tab that is open already', async () => {
    const app = await openApp()
    const page = await visit('/story/harbour')
    const panel = await openPanel(page)
    await panel.getByText('On your reading list').waitFor()
    await panel.getByTitle('Open in the reading view').click()
    await app.frameLocator('iframe').getByText('Please subscribe to read on.').first().waitFor()
    expect(context.pages().filter(candidate => candidate.url().includes('/index.html'))).toHaveLength(1)
  })

  it('summarizes in the panel, and the app has the same summary', async () => {
    await context.route('https://openrouter.ai/**', route => {
      const chunk = { choices: [{ delta: { content: 'The sea was calm.\n- Boats lay still.' } }] }
      return route.fulfill({
        contentType: 'text/event-stream',
        body: `data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`,
      })
    })
    const page = await visit('/story/harbour')
    const ai = { provider: 'openrouter', apiKey: 'key', model: 'some/model' }
    await worker.evaluate(value => chrome.storage.local.set({ ai: value }), ai)
    const panel = await openPanel(page)
    await panel.getByRole('button', { name: 'Summarize' }).click()
    await panel.getByText('Boats lay still.').waitFor()
    await panel.close()

    const app = await openApp()
    await app.getByText('Story harbour').first().click()
    await app.getByText('Boats lay still.').waitFor()
  })

  it('reads feeds in the tab', async () => {
    const app = await openApp()
    await app.getByRole('link', { name: 'Feeds', exact: true }).click()
    await app.locator('a[href="#/add/feed"]').click()
    await app.locator('input[name=feed]').fill(`${site.url}/feed`)
    await app.locator('input[name=feed]').press('Enter')
    await app.getByText('Feed story 1').first().waitFor()
  })
})

describe('with Instapaper', () => {
  const API = 'https://www.instapaper.com/api/2'

  /** Instapaper for the background, whose requests a test cannot catch from outside. */
  const pretendInstapaper = isOnline =>
    worker.evaluate(
      ([api, online]) => {
        globalThis.bookmarks ||= []
        globalThis.realFetch ||= globalThis.fetch
        globalThis.fetch = async (url, options) => {
          if (!String(url).startsWith(api)) return globalThis.realFetch(url, options)
          if (!online) throw new TypeError('offline')
          const reply = data =>
            new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } })
          const { method = 'GET', body } = options || {}
          const id = Number(/bookmarks\/(\d+)/.exec(url)?.[1])
          if (method === 'GET') return reply({ bookmarks: globalThis.bookmarks, deleted_ids: [] })
          if (method === 'DELETE') {
            globalThis.bookmarks = globalThis.bookmarks.filter(bookmark => bookmark.id !== id)
            return reply({})
          }
          const bookmark = { id: globalThis.bookmarks.length + 1, time: 1_800_000_000, ...JSON.parse(body) }
          globalThis.bookmarks.push(bookmark)
          return reply(bookmark)
        }
      },
      [API, isOnline],
    )
  const atInstapaper = () => worker.evaluate(() => globalThis.bookmarks.map(({ url }) => url))

  it('sends pages there without the app being open', async () => {
    // Connected in the app, as its user does it.
    const answers = []
    let deleted = []
    await context.route(`${API}/**`, route => {
      answers.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`)
      const isAccount = route.request().url().endsWith('/me')
      return route.fulfill({
        json: isAccount ? { id: 1, username: 'ida' } : { bookmarks: [], deleted_ids: deleted },
      })
    })
    const app = await openApp()
    await app.evaluate(() => (location.hash = '#/settings/sync/instapaper'))
    await app.locator('input[name=token]').fill('token')
    await app.locator('input[name=token]').press('Enter')
    await until(
      async () => (await stored('instapaper')).instapaper === 'token',
      'the login for the background',
    )
    await app.close()

    // Without a connection the page waits, and goes with the next look.
    await pretendInstapaper(false)
    const page = await visit('/story/harbour')
    await save(page)
    await pretendInstapaper(true)
    expect(await atInstapaper()).toEqual([])
    await worker.evaluate(() => chrome.runtime.onStartup.dispatch())
    await until(async () => (await atInstapaper()).length === 1, 'the page at Instapaper')
    expect(await atInstapaper()).toEqual([page.url()])

    // At once.
    const quay = await visit('/story/quay')
    await save(quay)
    await until(async () => (await atInstapaper()).length === 2, 'the second page at Instapaper')
    await until(async () => {
      const steps = Object.entries(await stored(null)).filter(([key]) => key.startsWith('inbox:'))
      return steps.length === 2 && steps.every(([, step]) => step.note)
    }, 'the notes for the app')

    const panel = await openPanel(quay)
    await panel.getByRole('button', { name: 'Remove' }).click()
    await until(async () => (await atInstapaper()).length === 1, 'the page to be gone')
    await panel.close()

    // The app takes over and sends nothing a second time. The first page was deleted on the phone
    // in the meantime, so it does not come back.
    answers.length = 0
    deleted = [1]
    const again = await openApp()
    await until(
      async () => !Object.keys(await stored(null)).some(key => key.startsWith('inbox:')),
      'an empty inbox',
    )
    await until(() => answers.length > 1, 'the next sync')
    expect(answers.every(answer => answer.startsWith('GET'))).toBe(true)
    await until(async () => (await stored('saved')).saved.length === 0, 'an empty list')
    await again.close()
    expect(problems).toEqual([])
  })
})

describe('with a server', () => {
  async function signIn(app, email) {
    await app.getByRole('link', { name: 'Settings', exact: true }).click()
    await app.locator('a[href="#/settings/sync"]').click()
    await app.locator('a[href="#/settings/sync/server"]').click()
    await app.locator('.server-form input[type=url]').fill(server.baseUrl)
    await app.locator('.server-form input[type=email]').fill(email)
    await app.locator('.server-form input[type=password]').fill(PASSWORD)
    await app.getByRole('button', { name: 'Sign in', exact: true }).click()
    await app.getByText('Changes go to the server by themselves.').waitFor()
  }

  it('sends pages there without the app being open, and hears of the phone', async () => {
    const phone = await newUser(server, mail, 'ida@example.com')
    const app = await openApp()
    await signIn(app, 'ida@example.com')
    await until(async () => (await stored('server')).server?.refreshToken, 'the login for the background')
    await app.close()

    await (await visit('/login')).close()
    const page = await visit('/story/quay')
    await save(page)
    const url = `${site.url}/story/quay`
    const library = await until(async () => {
      const state = await phone.pullLibrary()
      return state.items.some(item => item.url === url && item.body?.isSaved) && state
    }, 'the article on the server')
    const [, id] = library.snapshots.find(([address]) => address === url)
    expect(await phone.getSnapshot(id)).toContain('Only for subscribers')

    // Saved on the phone: filled here after the next look at the server.
    await saveToServer(phone, { url: `${site.url}/story/pier`, title: 'Pier' })
    await removeFromServer(phone, url)
    await worker.evaluate(() => chrome.runtime.onStartup.dispatch())
    const pier = await visit('/story/pier')
    await until(() => isFilled(pier), 'the filled icon')
    await until(async () => !(await isFilled(page)), 'the outlined icon')

    // Removed here: gone on the phone.
    const panel = await openPanel(pier)
    await panel.getByRole('button', { name: 'Remove' }).click()
    await until(
      async () => (await phone.pullLibrary()).items.find(item => item.url === pier.url())?.deleted,
      'the grave',
    )
  })

  it('keeps pages until the server is back', async () => {
    await newUser(server, mail, 'jon@example.com')
    const app = await openApp()
    await signIn(app, 'jon@example.com')
    await until(async () => (await stored('server')).server, 'the login for the background')
    const { server: login } = await stored('server')
    await app.close()

    await worker.evaluate(state => chrome.storage.local.set({ server: state }), {
      ...login,
      baseUrl: 'http://127.0.0.1:9',
    })
    const page = await visit('/story/dock')
    await save(page)
    await until(() => isFilled(page), 'the filled icon')
    const waiting = async () => Object.keys(await stored(null)).filter(key => key.startsWith('inbox:')).length
    expect(await waiting()).toBe(1)

    await worker.evaluate(state => chrome.storage.local.set({ server: state }), login)
    await worker.evaluate(() => chrome.runtime.onStartup.dispatch())
    await until(async () => (await waiting()) === 0, 'an empty inbox')
    expect(await isFilled(page)).toBe(true)
  })
})
