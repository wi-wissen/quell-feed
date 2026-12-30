// Voices from the cloud, through OpenRouter: closer to a person than the one of the device, but
// they cost a little and need the network. The device's own voice stays the default.

import { CapacitorHttp } from '@capacitor/core'

const ENDPOINT = 'https://openrouter.ai/api/v1/audio/speech'

/**
 * Who makes the voices, the cheapest first. `cents` is what ten minutes cost, measured. A free
 * model allows only some requests a day, so the player asks it for longer pieces.
 * Every voice speaks every language and finds out by itself which one it is.
 */
export const PROVIDERS = {
  fish: { name: 'Fish Audio', model: 'fish-audio/s3-pro:free', cents: 0 },
  heygenFree: { name: 'HeyGen', model: 'heygen/heygen-voice-1-turbo:free', cents: 0 },
  qwen: { name: 'Qwen', model: 'qwen/qwen-audio-3.1-tts-flash', cents: 1.4 },
  heygen: { name: 'HeyGen', model: 'heygen/heygen-voice-1-turbo', cents: 4 },
  gemini: { name: 'Google Gemini', model: 'google/gemini-3.8-flash-lite-tts', cents: 9 },
}

/** `voice` is the name the model knows. Fish has none, see getReference(). */
export const VOICES = {
  'fish-clear': { provider: 'fish', kind: 'female' },
  'fish-narrator': { provider: 'fish', kind: 'female' },
  'fish-natural': { provider: 'fish', kind: 'male' },
  'fish-deep': { provider: 'fish', kind: 'male' },
  'tabitha-free': { provider: 'heygenFree', name: 'Tabitha', voice: 'tabitha', kind: 'female' },
  'nadine-free': { provider: 'heygenFree', name: 'Nadine', voice: 'nadine', kind: 'female' },
  'weston-free': { provider: 'heygenFree', name: 'Weston', voice: 'weston', kind: 'male' },
  'vincent-free': { provider: 'heygenFree', name: 'Vincent', voice: 'vincent', kind: 'male' },
  ava: { provider: 'qwen', name: 'Ava', voice: 'Ava_v3.1', kind: 'female' },
  luna: { provider: 'qwen', name: 'Luna', voice: 'Luna_v3.1', kind: 'female' },
  luca: { provider: 'qwen', name: 'Luca', voice: 'Luca_v3.1', kind: 'maleAccent' },
  eric: { provider: 'qwen', name: 'Eric', voice: 'Eric_v3.1', kind: 'maleAccent' },
  tabitha: { provider: 'heygen', name: 'Tabitha', voice: 'tabitha', kind: 'female' },
  nadine: { provider: 'heygen', name: 'Nadine', voice: 'nadine', kind: 'female' },
  weston: { provider: 'heygen', name: 'Weston', voice: 'weston', kind: 'male' },
  vincent: { provider: 'heygen', name: 'Vincent', voice: 'vincent', kind: 'male' },
  leda: { provider: 'gemini', name: 'Leda', voice: 'Leda', kind: 'female' },
  zephyr: { provider: 'gemini', name: 'Zephyr', voice: 'Zephyr', kind: 'female' },
  gacrux: { provider: 'gemini', name: 'Gacrux', voice: 'Gacrux', kind: 'female' },
  algieba: { provider: 'gemini', name: 'Algieba', voice: 'Algieba', kind: 'male' },
  charon: { provider: 'gemini', name: 'Charon', voice: 'Charon', kind: 'male' },
  zubenelgenubi: { provider: 'gemini', name: 'Zubenelgenubi', voice: 'Zubenelgenubi', kind: 'male' },
}

export const voicesOf = provider => Object.keys(VOICES).filter(id => VOICES[id].provider === provider)

/** Recorded once and part of the app: listening costs nothing and needs no key. */
export const sampleUrl = (id, language) =>
  `${import.meta.env.BASE_URL}voices/${id.replace('-free', '')}-${language}.mp3`

/** What the samples of Fish say, word for word. */
const REFERENCE_TEXTS = {
  de: 'Seit dreißig Jahren hängen Freiwillige jede Nacht ein weißes Laken zwischen zwei Birken auf und zählen, wer kommt. Was als Hobby begann, ist heute eine der längsten Aufzeichnungen ihrer Art.',
  en: 'For thirty years volunteers have hung a white sheet between two birches every night and counted who comes.',
}

/**
 * Fish makes up a new speaker for every request, unless it hears one to imitate. That is the
 * sample, which it made up itself.
 */
async function getReference(id, language) {
  const spoken = REFERENCE_TEXTS[language] ? language : 'en'
  const response = await fetch(sampleUrl(id, spoken))
  if (!response.ok) throw new Error('speech_failed')
  const bytes = new Uint8Array(await response.arrayBuffer())
  const data = btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''))
  return [
    { type: 'input_audio', input_audio: { data, format: 'mp3' } },
    { type: 'text', text: REFERENCE_TEXTS[spoken] },
  ]
}

export const DEFAULT_SPEECH_SETTINGS = {
  // A key of VOICES, or 'device'.
  voice: 'device',
  // Only if the AI does not run through OpenRouter anyway.
  apiKey: '',
}

/** The key that pays for the voice: the one of the AI, if that is OpenRouter, too. */
export function getVoiceKey({ speech, ai }) {
  return speech.apiKey || (ai.provider === 'openrouter' && ai.apiKey) || ''
}

/** The voice to read with, or null for the one of the device. */
export function getCloudVoice(settings) {
  const apiKey = getVoiceKey(settings)
  const id = settings.speech.voice
  const voice = VOICES[id]
  if (!voice || !apiKey) return null
  const { model, cents } = PROVIDERS[voice.provider]
  return { id, model, voice: voice.voice, isFree: cents === 0, apiKey }
}

// ── Asking for speech ───────────────────────────────────────────────────────

const ERRORS = {
  401: 'unauthorized',
  402: 'no_credit',
  403: 'unauthorized',
  408: 'network_error',
  429: 'rate_limited',
}
/** Those go away by themselves; it is worth asking again. */
export const isTemporary = error => ['network_error', 'rate_limited', 'server_error'].includes(error.message)

/** Used up for today, which waiting a few seconds does not change. The body may be base64. */
function isDailyLimit(data) {
  let text = typeof data === 'string' ? data : JSON.stringify(data ?? '')
  try {
    text += atob(text)
  } catch {
    // It was plain text.
  }
  return /per-day/i.test(text)
}

/** They send bare samples, and no browser plays those. This is the header of a WAV file. */
function toWav(samples, contentType) {
  const read = (name, fallback) => Number(contentType.match(new RegExp(`${name}=(\\d+)`))?.[1]) || fallback
  const rate = read('rate', 24000)
  const channels = read('channels', 1)
  const header = new DataView(new ArrayBuffer(44))
  const write = (offset, text) => [...text].forEach((c, i) => header.setUint8(offset + i, c.charCodeAt(0)))
  write(0, 'RIFF')
  header.setUint32(4, 36 + samples.length, true)
  write(8, 'WAVEfmt ')
  header.setUint32(16, 16, true)
  header.setUint16(20, 1, true)
  header.setUint16(22, channels, true)
  header.setUint32(24, rate, true)
  header.setUint32(28, rate * channels * 2, true)
  header.setUint16(32, channels * 2, true)
  header.setUint16(34, 16, true)
  write(36, 'data')
  header.setUint32(40, samples.length, true)
  return new Blob([header, samples], { type: 'audio/wav' })
}

/** @returns {Promise<Blob>} something an <audio> can play */
export async function fetchSpeech(text, { id, model, voice, apiKey }, language) {
  const speaker = voice ? { voice } : { input_references: await getReference(id, language) }
  let response
  try {
    response = await CapacitorHttp.request({
      method: 'POST',
      url: ENDPOINT,
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      data: { model, input: text, response_format: 'pcm', ...speaker },
      // Arrives as base64: the way from Android and iOS to here carries only text.
      responseType: 'blob',
      connectTimeout: 15000,
      readTimeout: 60000,
    })
  } catch {
    throw new Error('network_error')
  }
  const { status, data, headers } = response
  if (status === 429 && isDailyLimit(data)) throw new Error('daily_limit')
  if (status !== 200) throw new Error(ERRORS[status] || (status >= 500 ? 'server_error' : 'speech_failed'))
  if (typeof data !== 'string' || !data) throw new Error('server_error')

  const bytes = Uint8Array.from(atob(data.replace(/\s/g, '')), c => c.charCodeAt(0))
  const type =
    Object.entries(headers || {}).find(([name]) => name.toLowerCase() === 'content-type')?.[1] || ''
  return toWav(bytes, type)
}
