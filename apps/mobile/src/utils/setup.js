import { getServerInfo } from '@quell-feed/core/server.js'
import { SERVER_AI_SETTINGS } from '@quell-feed/core/ai.js'
import { testWebdavConnection } from './sync.js'
import { testKarakeepConnection } from './karakeep.js'
import { testLinkwardenConnection } from './linkwarden.js'

/** What connects each service, in the order of the settings. All throw the codes of syncErrors.js. */
const CONNECT = {
  async server(store, { baseUrl, email, password }) {
    await getServerInfo(baseUrl)
    const me = await store.connectServer(baseUrl, email, password)
    if (me.approved && me.ai && !store.aiReady) {
      const { provider, model } = SERVER_AI_SETTINGS
      await store.setAiSettings({ provider, model })
    }
  },
  async webdav(store, login) {
    await store.setWebdavSettings({ ...login, enabled: false, lastSync: null })
    await testWebdavConnection(store.settings.webdav)
    await store.setWebdavSettings({ enabled: true })
    await store.syncWithWebdav()
  },
  /** The sync starts with it, and an account that is connected stays if the token is wrong. */
  async instapaper(store, { accessToken }) {
    await store.connectInstapaper(accessToken)
  },
  async karakeep(store, login) {
    await store.setKarakeepSettings({ ...login, enabled: false, lastSync: null })
    await testKarakeepConnection(store.settings.karakeep)
    await store.setKarakeepSettings({ enabled: true })
    await store.syncWithKarakeep()
  },
  async linkwarden(store, login) {
    await store.setLinkwardenSettings({ ...login, enabled: false, lastSync: null })
    await testLinkwardenConnection(store.settings.linkwarden)
    await store.setLinkwardenSettings({ enabled: true })
    await store.syncWithLinkwarden()
  },
}

export const SETUP_SERVICES = Object.keys(CONNECT)

/**
 * Takes over what a setup link carries (core/setupLink.js), after the user agreed to it.
 * One service that does not answer keeps none of the others from being connected.
 *
 * @returns {Promise<{service: string, error: string}[]>} what did not work
 */
export async function applySetup(store, setup) {
  if (setup.ai) await store.setAiSettings(setup.ai)

  const failed = []
  for (const service of SETUP_SERVICES) {
    if (!setup[service]) continue
    try {
      await CONNECT[service](store, setup[service])
    } catch (err) {
      console.error(`[Setup] ${service} failed:`, err.message)
      failed.push({ service, error: err.message })
    }
  }
  return failed
}
