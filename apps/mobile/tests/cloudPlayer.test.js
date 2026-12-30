import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchSpeech } from '../src/utils/voices.js'
import { createCloudPlayer } from '../src/utils/cloudPlayer.js'

vi.mock('../src/utils/voices.js', async original => ({ ...(await original()), fetchSpeech: vi.fn() }))

/** An <audio> whose recordings end when the test says so. */
class FakeAudio extends EventTarget {
  paused = true
  ended = false
  loop = false
  src = ''
  async play() {
    this.paused = false
    this.ended = false
  }
  pause() {
    if (this.paused) return
    this.paused = true
    this.dispatchEvent(new Event('pause'))
  }
  end() {
    this.paused = true
    this.ended = true
    this.dispatchEvent(new Event('pause'))
    this.dispatchEvent(new Event('ended'))
  }
}

const VOICE = { apiKey: 'key' }
const UNITS = ['Eins.', 'Zwei.', 'Drei.', 'Vier.', 'Fünf.']
const tick = () => new Promise(resolve => setTimeout(resolve, 0))
const asked = () => fetchSpeech.mock.calls.map(([text]) => text)

let audio, handlers, player, state
beforeEach(() => {
  vi.stubGlobal(
    'Audio',
    vi.fn(function () {
      return (audio = new FakeAudio())
    }),
  )
  URL.createObjectURL = vi.fn(blob => (typeof blob === 'string' ? `blob:${blob}` : 'blob:silence'))
  URL.revokeObjectURL = vi.fn()
  fetchSpeech.mockReset().mockImplementation(async text => text)
  state = {}
  handlers = {
    onProgress: vi.fn(),
    onEnd: vi.fn(),
    onError: vi.fn(),
    onStateChange: vi.fn(next => Object.assign(state, next)),
  }
  player = createCloudPlayer(handlers, VOICE, { pauses: [1, 1] })
})
afterEach(async () => {
  await player.stop()
  vi.unstubAllGlobals()
})

async function start(startAt = 0) {
  player.speak({ units: UNITS }, { language: 'de', startAt })
  await tick()
}

describe('reading paragraph after paragraph', () => {
  it('starts with the first and fetches only a few ahead', async () => {
    await start()
    expect(audio.src).toBe('blob:Eins.')
    expect(asked()).toEqual(['Eins.', 'Zwei.', 'Drei.'])
    expect(state).toEqual({ speaking: true, paused: false, waiting: false })
  })

  it('goes through to the end', async () => {
    await start()
    for (const text of UNITS) {
      expect(audio.src).toBe(`blob:${text}`)
      audio.end()
      await tick()
    }
    expect(handlers.onProgress.mock.calls.map(([index]) => index)).toEqual([0, 1, 2, 3, 4])
    expect(handlers.onEnd).toHaveBeenCalledTimes(1)
    expect(asked()).toHaveLength(5)
  })

  it('starts where it is told, and jumps without paying twice', async () => {
    await start(2)
    expect(audio.src).toBe('blob:Drei.')
    await player.next()
    await tick()
    expect(audio.src).toBe('blob:Vier.')
    await player.previous()
    await tick()
    expect(audio.src).toBe('blob:Drei.')
    expect(asked()).toEqual(['Drei.', 'Vier.', 'Fünf.'])
  })

  it('says nothing about a stop when it starts, or the media card would vanish', async () => {
    await start()
    expect(handlers.onStateChange.mock.calls[0][0].speaking).toBe(true)
  })
})

describe('a free voice', () => {
  const short = 'x'.repeat(400)
  const units = [`0${short}`, `1${short}`, `2${short}`, `3${short}`, `4${short}`]

  beforeEach(async () => {
    player = createCloudPlayer(handlers, { ...VOICE, isFree: true })
    player.speak({ units }, { language: 'de' })
    await tick()
  })

  it('is asked for one paragraph to begin with, then for several at once', () => {
    expect(asked()).toEqual([units[0], `${units[1]}\n\n${units[2]}`])
  })

  it('still says which paragraph is being read', async () => {
    audio.end()
    await tick()
    const progress = () => handlers.onProgress.mock.lastCall[0]
    audio.duration = 100
    audio.currentTime = 20
    audio.dispatchEvent(new Event('timeupdate'))
    expect(progress()).toBe(1)
    audio.currentTime = 60
    audio.dispatchEvent(new Event('timeupdate'))
    expect(progress()).toBe(2)
  })

  it('starts exactly at a paragraph from the middle', async () => {
    player.seekTo(2)
    await tick()
    expect(audio.src).toBe(`blob:${units[2]}`)
    expect(handlers.onProgress.mock.lastCall[0]).toBe(2)
  })
})

describe('when a recording is late', () => {
  it('plays silence meanwhile, so the phone does not end the app', async () => {
    let deliver
    fetchSpeech.mockImplementation(text =>
      text === 'Zwei.' ? new Promise(resolve => (deliver = () => resolve(text))) : Promise.resolve(text),
    )
    await start()
    audio.end()
    await tick()
    expect(audio).toMatchObject({ src: 'blob:silence', loop: true, paused: false })
    expect(state).toMatchObject({ speaking: true, waiting: true })
    deliver()
    await tick()
    expect(audio).toMatchObject({ src: 'blob:Zwei.', loop: false })
    expect(state.waiting).toBe(false)
  })

  it('asks again after a failure', async () => {
    fetchSpeech
      .mockRejectedValueOnce(new Error('network_error'))
      .mockRejectedValueOnce(new Error('server_error'))
    await start()
    await vi.waitFor(() => expect(audio.src).toBe('blob:Eins.'))
    expect(handlers.onError).not.toHaveBeenCalled()
  })

  it('stays at its place if there is no hope, and tries again on demand', async () => {
    fetchSpeech.mockRejectedValue(new Error('no_credit'))
    await start(1)
    expect(handlers.onError).toHaveBeenCalledWith(new Error('no_credit'))
    expect(state).toMatchObject({ speaking: false, paused: true })
    fetchSpeech.mockImplementation(async text => text)
    player.resume()
    await tick()
    expect(audio.src).toBe('blob:Zwei.')
  })
})

describe('pausing', () => {
  it('goes on in the middle of the recording', async () => {
    await start()
    await player.pause()
    expect(audio.paused).toBe(true)
    player.resume()
    expect(audio).toMatchObject({ src: 'blob:Eins.', paused: false })
    expect(state).toMatchObject({ speaking: true, paused: false })
  })

  it('notices a pause that came from outside, a call for example', async () => {
    await start()
    audio.pause()
    expect(state).toMatchObject({ speaking: false, paused: true })
  })

  it('does not start by itself when the recording arrives during the pause', async () => {
    let deliver
    fetchSpeech.mockImplementationOnce(text => new Promise(resolve => (deliver = () => resolve(text))))
    await start()
    await player.pause()
    deliver()
    await tick()
    expect(audio.paused).toBe(true)
    player.resume()
    await tick()
    expect(audio).toMatchObject({ src: 'blob:Eins.', paused: false })
  })

  it('is over after a stop', async () => {
    await start()
    await player.stop()
    expect(audio.paused).toBe(true)
    expect(state).toEqual({ speaking: false, paused: false, waiting: false })
    expect(handlers.onEnd).not.toHaveBeenCalled()
  })
})
