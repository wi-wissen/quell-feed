import { describe, expect, it } from 'vitest'
import { describeSetupConfig, encodeSetupPayload, parseSetupLink } from '../src/setupLink.js'

function link(payload, scheme = 'de.quellfeed://setup') {
  return `${scheme}#${encodeSetupPayload(payload)}`
}

const VALID = {
  v: 1,
  ai: {
    provider: 'openrouter',
    baseUrl: '',
    apiKey: 'sk-or-abcdef123456',
    model: 'deepseek/deepseek-v4-flash',
  },
}

describe('parseSetupLink', () => {
  it('accepts a valid app-scheme link and keeps only the four known fields', () => {
    const patch = parseSetupLink(link({ ...VALID, extra: 'smuggled', ai: { ...VALID.ai, evil: 'x' } }))

    expect(patch.ai).toEqual({
      provider: 'openrouter',
      baseUrl: '',
      apiKey: 'sk-or-abcdef123456',
      model: 'deepseek/deepseek-v4-flash',
    })
    expect(patch.ai.evil).toBeUndefined()
  })

  it('accepts the https spellings as a fallback for the app scheme', () => {
    expect(parseSetupLink(link(VALID, 'https://quellfeed.de/setup'))).not.toBeNull()
    expect(parseSetupLink(link(VALID, 'https://quellfeed.de/de/setup'))).not.toBeNull()
  })

  it('returns null for URLs that are no setup link at all', () => {
    expect(parseSetupLink('https://example.com/article')).toBeNull()
    expect(parseSetupLink('de.quellfeed://something-else#abc')).toBeNull()
    expect(parseSetupLink('')).toBeNull()
    expect(parseSetupLink(null)).toBeNull()
  })

  it('throws on a damaged payload instead of silently ignoring it', () => {
    expect(() => parseSetupLink('de.quellfeed://setup#not-base64!!')).toThrow('invalid_setup_link')
    expect(() => parseSetupLink(`de.quellfeed://setup#${btoa('"just a string"')}`)).toThrow(
      'invalid_setup_link',
    )
  })

  it('rejects unknown versions and unknown providers', () => {
    expect(() => parseSetupLink(link({ ...VALID, v: 3 }))).toThrow('invalid_setup_link')
    expect(() => parseSetupLink(link({ v: 1, ai: { ...VALID.ai, provider: 'evilcorp' } }))).toThrow(
      'invalid_setup_link',
    )
  })

  it('rejects a missing key — the whole point of the link is carrying one', () => {
    expect(() => parseSetupLink(link({ v: 1, ai: { ...VALID.ai, apiKey: '' } }))).toThrow(
      'invalid_setup_link',
    )
  })

  it('requires a plausible base URL for the custom provider and none for presets', () => {
    const custom = {
      provider: 'custom',
      baseUrl: 'https://my.example/v1',
      apiKey: 'k-123456',
      model: 'llama-3.3',
    }
    expect(parseSetupLink(link({ v: 1, ai: custom })).ai.baseUrl).toBe('https://my.example/v1')

    expect(() => parseSetupLink(link({ v: 1, ai: { ...custom, baseUrl: '' } }))).toThrow('invalid_setup_link')
    expect(() => parseSetupLink(link({ v: 1, ai: { ...custom, baseUrl: 'ftp://x' } }))).toThrow(
      'invalid_setup_link',
    )
    // A preset ignores any base URL the payload tries to bring along.
    expect(
      parseSetupLink(link({ v: 1, ai: { ...VALID.ai, baseUrl: 'https://attacker.example' } })).ai.baseUrl,
    ).toBe('')
  })

  it('rejects HTML in the model name — the confirm dialog renders HTML', () => {
    expect(() =>
      parseSetupLink(link({ v: 1, ai: { ...VALID.ai, model: '<img src=x onerror=alert(1)>' } })),
    ).toThrow('invalid_setup_link')
  })

  it('survives unicode in the key', () => {
    const ai = { ...VALID.ai, apiKey: 'sk-ü🔑-abcdef' }
    expect(parseSetupLink(link({ v: 1, ai })).ai.apiKey).toBe('sk-ü🔑-abcdef')
  })
})

describe('the sync services in a setup link', () => {
  const services = {
    server: { baseUrl: 'https://quell.example', email: 'me@example.org', password: 'pass word' },
    webdav: { baseUrl: 'https://cloud.example/remote.php/dav/files/me/', username: 'me', password: 'app' },
    karakeep: { baseUrl: 'https://keep.example', apiKey: 'ak1_x' },
    instapaper: { accessToken: 'token' },
    linkwarden: { baseUrl: 'https://links.example', apiKey: 'token', collectionName: 'Quell' },
  }

  it('carries all of them, with or without the AI', () => {
    const { server, webdav, instapaper, karakeep, linkwarden, ai } = parseSetupLink(
      link({ v: 2, ...services }),
    )
    expect(server).toEqual(services.server)
    expect(webdav).toEqual({ ...services.webdav, baseUrl: 'https://cloud.example/remote.php/dav/files/me' })
    expect(instapaper).toEqual(services.instapaper)
    expect(karakeep).toEqual(services.karakeep)
    expect(linkwarden).toEqual(services.linkwarden)
    expect(ai).toBeUndefined()
    expect(parseSetupLink(link({ ...VALID, v: 2, ...services })).ai.provider).toBe('openrouter')
  })

  it('takes nothing but the known sections and fields', () => {
    const karakeep = { ...services.karakeep, enabled: true, favouritesOnly: false }
    const patch = parseSetupLink(link({ v: 2, karakeep, mastodon: { accessToken: 'x' } }))
    expect(patch).toEqual({ karakeep: services.karakeep })
  })

  it('ignores services in version 1, and turns an empty link down', () => {
    expect(Object.keys(parseSetupLink(link({ ...VALID, ...services })))).toEqual(['ai'])
    expect(() => parseSetupLink(link({ v: 2 }))).toThrow('invalid_setup_link')
  })

  it.each([
    ['a missing password', { server: { ...services.server, password: '' } }],
    ['no web address', { karakeep: { ...services.karakeep, baseUrl: 'javascript:alert(1)' } }],
    [
      'a name before the host',
      { karakeep: { ...services.karakeep, baseUrl: 'https://my.cloud@evil.example' } },
    ],
    ['a line break', { webdav: { ...services.webdav, username: 'me\nServer: https://good.example' } }],
  ])('turns down %s', (_, payload) => {
    expect(() => parseSetupLink(link({ v: 2, ...payload }))).toThrow('invalid_setup_link')
  })
})

describe('describeSetupConfig', () => {
  it('masks the key down to its ending', () => {
    const shown = describeSetupConfig(VALID.ai)
    expect(shown.keyEnding).toBe('…3456')
    expect(shown.keyEnding).not.toContain('abcdef')
  })

  it('still shows an ending for a short test key — "ends in …" with nothing after is a bug', () => {
    expect(describeSetupConfig({ ...VALID.ai, apiKey: '123' }).keyEnding).toBe('…123')
  })

  it('shows the effective base URL for presets — the user must see where data goes', () => {
    expect(describeSetupConfig(VALID.ai).baseUrl).toContain('openrouter.ai')
    expect(
      describeSetupConfig({
        provider: 'custom',
        baseUrl: 'https://my.example/v1',
        apiKey: 'k-12345',
        model: 'm',
      }).baseUrl,
    ).toBe('https://my.example/v1')
  })

  it('shows an address as it is: the dialog renders text, never HTML', () => {
    const baseUrl = 'https://x.example/<b>?a=1&b=2'
    expect(describeSetupConfig({ provider: 'custom', baseUrl, apiKey: 'k-12345', model: 'm' }).baseUrl).toBe(
      baseUrl,
    )
  })
})
