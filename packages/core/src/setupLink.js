/**
 * Setup links: the AI key and the logins of the sync services travel from a big screen to
 * the phone without anyone typing a 60-character API key.
 *
 * The web form (docs/setup.html, quellfeed.de/setup) builds a QR code containing
 *
 *   de.quellfeed://setup#<base64url JSON>
 *
 * — the app scheme directly, so the phone's camera hands the payload straight to the
 * app with no browser in between. The payload sits in the FRAGMENT so that even the
 * https spelling (accepted below as a fallback) could never leak the key into a server
 * access log: browsers do not transmit fragments.
 *
 * The app NEVER applies a setup link silently. Any website or QR code can fire a deep
 * link; without a confirmation, one crafted QR could quietly repoint the AI base URL at
 * an attacker's server, which would then receive every summarized article, or the library. App.vue shows
 * what would be imported (key masked) and asks first.
 */
import { AI_PROVIDERS, DEFAULT_AI_SETTINGS } from './ai.js'
import { normalizeServerUrl } from './server.js'

export const SETUP_LINK_VERSION = 2

const KNOWN_PROVIDERS = AI_PROVIDERS.map(p => p.id)

/** base64url — the URL-safe alphabet, no padding. Unicode-safe via UTF-8 bytes. */
export function encodeSetupPayload(payload) {
  const bytes = new TextEncoder().encode(JSON.stringify(payload))
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function decodeFragment(fragment) {
  const base64 = fragment.replace(/-/g, '+').replace(/_/g, '/')
  const binary = atob(base64)
  const bytes = Uint8Array.from(binary, c => c.charCodeAt(0))
  return JSON.parse(new TextDecoder().decode(bytes))
}

const fail = () => {
  throw new Error('invalid_setup_link')
}

/** One line of text. A line break could fake a line of the dialog that asks for consent. */
function readText(value, { required = true } = {}) {
  const text = String(value ?? '').trim()
  // eslint-disable-next-line no-control-regex
  if (text.length > 500 || /[\u0000-\u001f\u007f\u2028-\u202e]/.test(text)) fail()
  if (required && !text) fail()
  return text
}

/** An address without a name in front of an @: `https://my.cloud@evil.example` reads like the wrong one. */
const readAddress = value => normalizeServerUrl(readText(value)) || fail()

function readAi(raw) {
  const provider = String(raw.provider || '').trim()
  const baseUrl = String(raw.baseUrl || '').trim()
  const apiKey = String(raw.apiKey || '').trim()
  const model = String(raw.model || '').trim()

  if (!KNOWN_PROVIDERS.includes(provider)) fail()
  if (!apiKey) fail()
  // Someone else may have written the link: the charsets are restricted to what the values
  // legitimately need, although the dialog shows them as plain text.
  if (!/^[\w./:@-]*$/.test(model) || model.length > 120) fail()
  // A preset provider carries its own base URL; only `custom` needs one, and it must be
  // something a fetch can actually talk to.
  if (provider === 'custom' && !/^https?:\/\/[^\s"'<>\\]+$/i.test(baseUrl)) fail()

  return {
    provider,
    baseUrl: provider === 'custom' ? baseUrl : '',
    apiKey,
    model: model || DEFAULT_AI_SETTINGS.model,
  }
}

/** Only what is named here survives, nothing else a payload might smuggle along. */
const READERS = {
  ai: readAi,
  server: raw => ({
    baseUrl: readAddress(raw.baseUrl),
    email: readText(raw.email),
    password: readText(raw.password),
  }),
  webdav: raw => {
    const path = readText(raw.path, { required: false })
    return {
      baseUrl: readAddress(raw.baseUrl),
      username: readText(raw.username),
      password: readText(raw.password),
      ...(path && { path }),
    }
  },
  // The token of an application of one's own. Signing in needs none, the app does that.
  instapaper: raw => ({ accessToken: readText(raw.accessToken) }),
  karakeep: raw => ({ baseUrl: readAddress(raw.baseUrl), apiKey: readText(raw.apiKey) }),
  linkwarden: raw => {
    const collectionName = readText(raw.collectionName, { required: false })
    return {
      baseUrl: readAddress(raw.baseUrl),
      apiKey: readText(raw.apiKey),
      ...(collectionName && { collectionName }),
    }
  },
}

/**
 * Extracts and validates what a setup link carries.
 *
 * Accepts both spellings of the link — the app scheme it actually receives today, and
 * the https form in case App Links get verified later:
 *   de.quellfeed://setup#<payload>
 *   https://quellfeed.de/setup#<payload>
 *
 * Version 1 carries the AI alone. The page still writes it when nothing else is filled in,
 * so that older apps can read it; they turn version 2 down instead of taking half of it.
 *
 * @returns {{ai?, server?, webdav?, instapaper?, karakeep?, linkwarden?}|null} settings by section, or
 *   null when the URL is not a setup link at all
 * @throws {Error} `invalid_setup_link` when it IS a setup link but the payload is
 *   damaged, of an unknown version, or fails validation — the caller should tell the
 *   user instead of ignoring it silently
 */
export function parseSetupLink(url) {
  const match = String(url || '').match(
    /^(?:de\.quellfeed:\/\/setup|https:\/\/quellfeed\.de\/(?:de\/)?setup)#(.+)$/i,
  )
  if (!match) return null

  let payload
  try {
    payload = decodeFragment(match[1])
  } catch {
    fail()
  }
  const allowed = { 1: ['ai'], [SETUP_LINK_VERSION]: Object.keys(READERS) }[payload?.v] || []
  const sections = allowed.filter(name => payload[name] && typeof payload[name] === 'object')
  if (!sections.length) fail()
  return Object.fromEntries(sections.map(name => [name, READERS[name](payload[name])]))
}

/**
 * What the confirmation dialog shows. The key is masked down to its last four
 * characters — enough to recognise, useless to steal from a screenshot. A key of four
 * characters or fewer is shown whole: it is no real secret, and "ends in …" with
 * nothing after the dots reads like a rendering bug.
 */
export function describeSetupConfig(ai) {
  const provider = AI_PROVIDERS.find(p => p.id === ai.provider)
  const key = ai.apiKey || ''
  return {
    provider: provider?.label || ai.provider,
    // For `custom` this is the whole point of the dialog: the user must SEE where their
    // article texts would be sent before agreeing.
    baseUrl: ai.baseUrl || provider?.baseUrl || '',
    model: ai.model,
    keyEnding: `…${key.slice(-4)}`,
  }
}
