import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick, reactive } from 'vue'
import SpeechSettings from '../src/pages/settings/SpeechSettings.vue'
import { mountInApp } from './setup/mount.js'

let audio, host, store
beforeEach(() => {
  vi.stubGlobal(
    'Audio',
    vi.fn(function (src) {
      audio = Object.assign(new EventTarget(), { src, play: vi.fn(async () => {}), pause: vi.fn() })
      return audio
    }),
  )
  store = reactive({
    settings: { language: 'de', speech: { voice: 'device', apiKey: '' }, ai: { provider: 'openrouter' } },
    setSpeechSettings: patch => Object.assign(store.settings.speech, patch),
  })
  host = mountInApp(SpeechSettings, { store })
})
afterEach(() => {
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

const sampleButtons = () => [...host.querySelectorAll('button[title*="Sample"]')]

describe('choosing a voice', () => {
  it('chooses by a tap on the name, and plays nothing', async () => {
    const label = [...host.querySelectorAll('label')].find(el => el.textContent.includes('Leda'))
    label.click()
    await nextTick()
    expect(store.settings.speech.voice).toBe('leda')
    expect(Audio).not.toHaveBeenCalled()
  })

  it('plays a sample without choosing, and only one at a time', async () => {
    const [leda, zephyr] = sampleButtons()
    leda.click()
    await nextTick()
    const first = audio
    expect(first.src).toContain('voices/leda-de.mp3')
    zephyr.click()
    await nextTick()
    expect(first.pause).toHaveBeenCalled()
    expect(audio.src).toContain('voices/zephyr-de.mp3')
    expect(host.querySelectorAll('button[title="[[settings.speech.stopSample]]"]')).toHaveLength(1)
    expect(store.settings.speech.voice).toBe('device')
  })
})
