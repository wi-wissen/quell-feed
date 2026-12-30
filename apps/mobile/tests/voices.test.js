import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CapacitorHttp } from '@capacitor/core'
import { PROVIDERS, VOICES, fetchSpeech, getCloudVoice, sampleUrl, voicesOf } from '../src/utils/voices.js'

vi.mock('@capacitor/core', async original => ({
  ...(await original()),
  CapacitorHttp: { request: vi.fn() },
}))

const answer = (status, type = 'audio/pcm;rate=24000;channels=1') => ({
  status,
  data: btoa('\x01\x02\x03\x04'),
  headers: { 'Content-Type': type },
})
const leda = { id: 'leda', model: 'm', voice: 'Leda', apiKey: 'key' }

beforeEach(() => {
  CapacitorHttp.request.mockReset()
})

describe('choosing a voice', () => {
  const settings = (speech, ai = {}) => ({ speech: { apiKey: '', ...speech }, ai })

  it('takes the key of the AI only if that is OpenRouter', () => {
    const ai = { provider: 'openrouter', apiKey: 'ai-key' }
    expect(getCloudVoice(settings({ voice: 'leda' }, ai)).apiKey).toBe('ai-key')
    expect(getCloudVoice(settings({ voice: 'leda', apiKey: 'own' }, ai)).apiKey).toBe('own')
    expect(getCloudVoice(settings({ voice: 'leda' }, { ...ai, provider: 'openai' }))).toBeNull()
  })

  it('has a sample of every voice in every language', () => {
    for (const id of Object.keys(VOICES)) {
      for (const language of ['de', 'en']) {
        const file = join(import.meta.dirname, '../public', sampleUrl(id, language))
        expect(existsSync(file), file).toBe(true)
      }
    }
  })

  it('knows the maker of every voice, and offers some of every maker', () => {
    expect(Object.values(VOICES).every(voice => PROVIDERS[voice.provider])).toBe(true)
    expect(Object.keys(PROVIDERS).every(provider => voicesOf(provider).length >= 4)).toBe(true)
  })

  it('tells the free ones apart', () => {
    expect(getCloudVoice(settings({ voice: 'tabitha-free', apiKey: 'own' }))).toMatchObject({
      model: 'heygen/heygen-voice-1-turbo:free',
      isFree: true,
    })
    expect(getCloudVoice(settings({ voice: 'tabitha', apiKey: 'own' })).isFree).toBe(false)
  })

  it('leaves the voice of the device alone', () => {
    expect(getCloudVoice(settings({ voice: 'device', apiKey: 'own' }))).toBeNull()
    expect(getCloudVoice(settings({ voice: 'gone', apiKey: 'own' }))).toBeNull()
  })
})

describe('fetchSpeech', () => {
  it('makes a file a browser can play of the bare samples', async () => {
    CapacitorHttp.request.mockResolvedValue(answer(200))
    const blob = await fetchSpeech('Hallo', leda)
    expect(blob.type).toBe('audio/wav')
    expect(blob.size).toBe(48)
    expect(CapacitorHttp.request.mock.lastCall[0].data).toMatchObject({ voice: 'Leda', input: 'Hallo' })
  })

  it('gives Fish its own sample to imitate, in the language of the article', async () => {
    const fetchMock = vi.fn(async () => new Response('mp3'))
    vi.stubGlobal('fetch', fetchMock)
    CapacitorHttp.request.mockResolvedValue(answer(200))
    await fetchSpeech('Hallo', { id: 'fish-deep', model: 'm', apiKey: 'key' }, 'de')
    vi.unstubAllGlobals()
    expect(fetchMock.mock.lastCall[0]).toContain('voices/fish-deep-de.mp3')
    const { voice, input_references: references } = CapacitorHttp.request.mock.lastCall[0].data
    expect(voice).toBeUndefined()
    expect(references[0].input_audio).toEqual({ data: btoa('mp3'), format: 'mp3' })
    expect(references[1].text).toContain('dreißig Jahren')
  })

  it('tells a used up day from too many requests at once', async () => {
    const body = '{"error":{"message":"Rate limit exceeded: free-models-per-day"}}'
    for (const data of [body, btoa(body), JSON.parse(body)]) {
      CapacitorHttp.request.mockResolvedValue({ status: 429, data, headers: {} })
      await expect(fetchSpeech('Hallo', leda)).rejects.toThrow('daily_limit')
    }
  })

  it('says what is wrong', async () => {
    for (const [status, message] of [
      [401, 'unauthorized'],
      [402, 'no_credit'],
      [429, 'rate_limited'],
      [500, 'server_error'],
      [400, 'speech_failed'],
    ]) {
      CapacitorHttp.request.mockResolvedValue(answer(status))
      await expect(fetchSpeech('Hallo', leda)).rejects.toThrow(message)
    }
    CapacitorHttp.request.mockRejectedValue(new Error('offline'))
    await expect(fetchSpeech('Hallo', leda)).rejects.toThrow('network_error')
  })
})
