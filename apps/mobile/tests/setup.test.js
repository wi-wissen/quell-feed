import { beforeEach, describe, expect, it, vi } from 'vitest'
import { applySetup } from '../src/utils/setup.js'
import { testKarakeepConnection } from '../src/utils/karakeep.js'
import { getServerInfo } from '@quell-feed/core/server.js'

vi.mock('@quell-feed/core/server.js', async original => ({ ...(await original()), getServerInfo: vi.fn() }))
vi.mock('../src/utils/sync.js', () => ({ testWebdavConnection: vi.fn() }))
vi.mock('../src/utils/karakeep.js', () => ({ testKarakeepConnection: vi.fn() }))
vi.mock('../src/utils/linkwarden.js', () => ({ testLinkwardenConnection: vi.fn() }))

const webdav = { baseUrl: 'https://cloud.example', username: 'me', password: 'app' }
const karakeep = { baseUrl: 'https://keep.example', apiKey: 'key' }

let store
beforeEach(() => {
  vi.resetAllMocks()
  const setter = section =>
    vi.fn(async patch => {
      Object.assign(store.settings[section], patch)
    })
  store = {
    settings: { ai: {}, webdav: { path: 'quellfeed-sync.json' }, karakeep: {}, linkwarden: {} },
    aiReady: false,
    setAiSettings: setter('ai'),
    setWebdavSettings: setter('webdav'),
    setKarakeepSettings: setter('karakeep'),
    setLinkwardenSettings: setter('linkwarden'),
    syncWithWebdav: vi.fn(),
    syncWithKarakeep: vi.fn(),
    syncWithLinkwarden: vi.fn(),
    connectInstapaper: vi.fn(),
    connectServer: vi.fn(async () => ({ approved: true, ai: true })),
  }
})

describe('applySetup', () => {
  it('switches a service on once it has answered, and keeps what the link leaves out', async () => {
    expect(await applySetup(store, { webdav })).toEqual([])
    expect(store.settings.webdav).toMatchObject({ ...webdav, path: 'quellfeed-sync.json', enabled: true })
    expect(store.syncWithWebdav).toHaveBeenCalled()
    expect(store.syncWithKarakeep).not.toHaveBeenCalled()
  })

  it('connects the others when one fails, and says which', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    testKarakeepConnection.mockRejectedValue(new Error('unauthorized'))
    expect(await applySetup(store, { webdav, karakeep })).toEqual([
      { service: 'karakeep', error: 'unauthorized' },
    ])
    expect(store.settings.webdav.enabled).toBe(true)
    // The login stays, so only the wrong part has to be typed again.
    expect(store.settings.karakeep).toMatchObject({ ...karakeep, enabled: false })
    expect(store.syncWithKarakeep).not.toHaveBeenCalled()
  })

  it('connects Instapaper with a token of your own', async () => {
    await applySetup(store, { instapaper: { accessToken: 'token' } })
    expect(store.connectInstapaper).toHaveBeenCalledWith('token')
  })

  it('signs in to the server and takes its AI only when there is none', async () => {
    const server = { baseUrl: 'https://quell.example', email: 'me@example.org', password: 'secret' }
    await applySetup(store, { server })
    expect(getServerInfo).toHaveBeenCalledWith(server.baseUrl)
    expect(store.connectServer).toHaveBeenCalledWith(server.baseUrl, server.email, server.password)
    expect(store.settings.ai.provider).toBe('server')

    store.settings.ai = {}
    store.aiReady = true
    await applySetup(store, { server })
    expect(store.settings.ai.provider).toBeUndefined()
  })
})
