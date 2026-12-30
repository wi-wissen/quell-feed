import { beforeEach, describe, expect, it, vi } from 'vitest'
import { CapacitorHttp } from '@capacitor/core'
import { VOICES, fetchSpeech, getCloudVoice } from '../src/utils/voices.js'

vi.mock('@capacitor/core', async original => ({
  ...(await original()),
  CapacitorHttp: { request: vi.fn() },
}))

const answer = (status, type = 'audio/mpeg') => ({
  status,
  data: btoa('\x01\x02\x03\x04'),
  headers: { 'Content-Type': type },
})
const harper = { ...VOICES.harper, apiKey: 'key' }

beforeEach(() => {
  CapacitorHttp.request.mockReset()
})

describe('choosing a voice', () => {
  const settings = (speech, ai = {}) => ({ speech: { apiKey: '', ...speech }, ai })

  it('takes the key of the AI only if that is OpenRouter', () => {
    const ai = { provider: 'openrouter', apiKey: 'ai-key' }
    expect(getCloudVoice(settings({ voice: 'harper' }, ai)).apiKey).toBe('ai-key')
    expect(getCloudVoice(settings({ voice: 'harper', apiKey: 'own' }, ai)).apiKey).toBe('own')
    expect(getCloudVoice(settings({ voice: 'harper' }, { ...ai, provider: 'openai' }))).toBeNull()
  })

  it('leaves the voice of the device alone', () => {
    expect(getCloudVoice(settings({ voice: 'device', apiKey: 'own' }))).toBeNull()
    expect(getCloudVoice(settings({ voice: 'gone', apiKey: 'own' }))).toBeNull()
  })
})

describe('fetchSpeech', () => {
  it('speaks the language of the article', async () => {
    CapacitorHttp.request.mockResolvedValue(answer(200))
    const blob = await fetchSpeech('Hallo', harper, 'de')
    expect(blob.type).toBe('audio/mpeg')
    expect(CapacitorHttp.request.mock.lastCall[0].data).toMatchObject({
      voice: 'de-DE-Harper:MAI-Voice-2.1-Flash',
      input: 'Hallo',
    })
  })

  it('makes a WAV file of bare samples', async () => {
    CapacitorHttp.request.mockResolvedValue(answer(200, 'audio/pcm;rate=16000;channels=1'))
    const blob = await fetchSpeech('Hallo', { ...VOICES.kore, apiKey: 'key' }, 'de')
    expect(blob.type).toBe('audio/wav')
    expect(blob.size).toBe(48)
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
      await expect(fetchSpeech('Hallo', harper, 'de')).rejects.toThrow(message)
    }
    CapacitorHttp.request.mockRejectedValue(new Error('offline'))
    await expect(fetchSpeech('Hallo', harper, 'de')).rejects.toThrow('network_error')
  })
})
