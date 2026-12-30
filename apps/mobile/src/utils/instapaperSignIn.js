// The way to Instapaper's sign-in page and back. Instapaper always returns to our website. From
// there a phone opens the app again (App.vue, onAppUrl), and in the browser we see the address
// of the tab ourselves and close it.

import { getSignInUrl, parseCallback } from './instapaper.js'
import { storageGet, storageRemove, storageSet } from './storage.js'
import { isExtension } from './target.js'

const STATE_KEY = 'quell:instapaper:state'

/** `onReturn` gets the address Instapaper led to, in the browser only. */
export async function startSignIn(onReturn) {
  const state = crypto.randomUUID()
  // Stored, because a phone may end the app while its browser is in front.
  await storageSet(STATE_KEY, state)
  const url = getSignInUrl(state)
  if (!isExtension) {
    window.open(url, '_blank')
    return
  }

  const { tabs } = globalThis.chrome
  const own = await tabs.getCurrent()
  const { id } = await tabs.create({ url })
  const stop = () => {
    tabs.onUpdated.removeListener(onUpdated)
    tabs.onRemoved.removeListener(onRemoved)
  }
  const onRemoved = tabId => tabId === id && stop()
  const onUpdated = async (tabId, change) => {
    if (tabId !== id || !parseCallback(change.url)) return
    stop()
    if (own) await tabs.update(own.id, { active: true })
    await tabs.remove(id)
    onReturn(change.url)
  }
  tabs.onUpdated.addListener(onUpdated)
  tabs.onRemoved.addListener(onRemoved)
}

/**
 * The code from the address Instapaper led to, or null if it is another address. Only an
 * answer to our own question counts, or a stranger's link could sign us in to their account.
 */
export async function finishSignIn(url) {
  const answer = parseCallback(url)
  if (!answer) return null
  const state = await storageGet(STATE_KEY)
  await storageRemove(STATE_KEY)
  if (!state || state !== answer.state || !answer.code) throw new Error('sign_in_failed')
  return answer.code
}
