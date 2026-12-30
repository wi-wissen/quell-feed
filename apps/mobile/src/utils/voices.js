// Voices from the cloud, through OpenRouter: closer to a person than the one of the device, but
// they cost a little and need the network. The device's own voice stays the default.

import { CapacitorHttp } from '@capacitor/core'

const ENDPOINT = 'https://openrouter.ai/api/v1/audio/speech'

const MODEL = 'google/gemini-3.8-flash-lite-tts'

/** Roughly what ten minutes cost, in US cents. */
export const CENTS_PER_10_MINUTES = 9

/** They speak every language, and find out by themselves which one it is. */
export const VOICES = {
  leda: { name: 'Leda', kind: 'female' },
  zephyr: { name: 'Zephyr', kind: 'female' },
  gacrux: { name: 'Gacrux', kind: 'female' },
  algieba: { name: 'Algieba', kind: 'male' },
  charon: { name: 'Charon', kind: 'male' },
  zubenelgenubi: { name: 'Zubenelgenubi', kind: 'male' },
}

/** Recorded once and part of the app: listening costs nothing and needs no key. */
export const sampleUrl = (id, language) => `${import.meta.env.BASE_URL}voices/${id}-${language}.mp3`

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
  const voice = VOICES[settings.speech.voice]
  return voice && apiKey ? { ...voice, apiKey } : null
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

/** Google sends bare samples, and no browser plays those. This is the header of a WAV file. */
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
export async function fetchSpeech(text, { name, apiKey }) {
  let response
  try {
    response = await CapacitorHttp.request({
      method: 'POST',
      url: ENDPOINT,
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      data: { model: MODEL, voice: name, input: text, response_format: 'pcm' },
      // Arrives as base64: the way from Android and iOS to here carries only text.
      responseType: 'blob',
      connectTimeout: 15000,
      readTimeout: 60000,
    })
  } catch {
    throw new Error('network_error')
  }
  const { status, data, headers } = response
  if (status !== 200) throw new Error(ERRORS[status] || (status >= 500 ? 'server_error' : 'speech_failed'))
  if (typeof data !== 'string' || !data) throw new Error('server_error')

  const bytes = Uint8Array.from(atob(data.replace(/\s/g, '')), c => c.charCodeAt(0))
  const type =
    Object.entries(headers || {}).find(([name]) => name.toLowerCase() === 'content-type')?.[1] || ''
  return toWav(bytes, type)
}
