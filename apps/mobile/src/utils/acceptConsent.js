// Says yes to a question about cookies, for readers who have asked for that in the settings.
//
// The page opens in a window behind the app (ConsentPlugin.java), as it would in a browser. Its
// own button is pressed there, so the site gets a real answer and keeps it in its cookies, which
// the app shares. Only in the Android app so far: iOS has no such window yet.

import { Capacitor, registerPlugin } from '@capacitor/core'
import { CONSENT_REQUIRED } from './articleParser.js'

const Consent = registerPlugin('Consent')

const FIRST_LOOK_MS = 3000
const LOOK_AGAIN_MS = 2000
const LOOKS = 9

export const canAcceptConsent = () =>
  Capacitor.getPlatform() === 'android' && Capacitor.isPluginAvailable('Consent')

const wait = ms => new Promise(resolve => setTimeout(resolve, ms))

/** Sites where it did not work. Not tried again until the app starts anew. */
const failed = new Set()
let queue = Promise.resolve()

/**
 * Accepts, and returns what `read` returns as soon as the article can be read. One site after
 * the other; whoever waited for the same site finds its question answered already.
 *
 * @throws {Error} consent_required if there was no button to be found
 */
export function acceptConsent(url, read) {
  const site = new URL(url).hostname
  const run = async () => {
    if (failed.has(site)) throw new Error(CONSENT_REQUIRED)
    const early = await readIfAnswered(read)
    if (early) return early

    try {
      await Consent.open({ url, script: `(${pressAccept})()` })
      for (let look = 0; look < LOOKS; look++) {
        await wait(look === 0 ? FIRST_LOOK_MS : LOOK_AGAIN_MS)
        const article = await readIfAnswered(read)
        if (article) return article
      }
    } catch (e) {
      console.warn('[consent] not accepted:', e.message)
    } finally {
      await Consent.close().catch(() => {})
    }
    failed.add(site)
    throw new Error(CONSENT_REQUIRED)
  }
  const result = queue.then(run)
  queue = result.catch(() => {})
  return result
}

async function readIfAnswered(read) {
  try {
    return await read()
  } catch (e) {
    if (e.message === CONSENT_REQUIRED) return null
    throw e
  }
}

/**
 * Runs inside the page and inside every frame of it, since the question often sits in a frame
 * from somewhere else. It is handed over as text, so it must not use anything from outside.
 * It presses the same button a reader would press, and only one whose whole label is a yes:
 * never one that chooses, orders or signs in.
 */
export function pressAccept() {
  const YES =
    /^(ja,? )?(ich )?((alle[ns]?|allem)( cookies)? )?(akzeptieren|annehmen|erlauben|zulassen|zustimmen|stimme zu|bin einverstanden|einverstanden|accept|allow|agree|i agree|i accept|accept all|allow all|agree to all)( all)?( cookies)?( (und|and|&|\+) (weiter(lesen)?|schließen|fortfahren|continue|close))?[.!]?$/i
  const TOPIC = /cookie|einwillig|zustimm|consent|tracking|datenschutz|privacy/i
  const BUTTONS = 'button, a, [role="button"], input[type="button"], input[type="submit"]'
  const labelOf = el =>
    (el.innerText || el.value || el.textContent || el.getAttribute('aria-label') || '')
      .replace(/\u00ad/g, '')
      .replace(/\s+/g, ' ')
      .trim()

  /** Some put their question into a shadow tree. */
  const search = root => {
    for (const el of root.querySelectorAll(BUTTONS)) {
      if (el.getClientRects().length > 0 && YES.test(labelOf(el))) return el
    }
    for (const el of root.querySelectorAll('*')) {
      const found = el.shadowRoot && search(el.shadowRoot)
      if (found) return found
    }
    return null
  }

  let tries = 0
  const timer = setInterval(() => {
    tries += 1
    const isAsking = document.body && TOPIC.test(document.documentElement.textContent)
    const button = isAsking && search(document)
    if (button) button.click()
    if (button || tries > 60) clearInterval(timer)
  }, 250)
}
