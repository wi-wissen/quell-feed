// Reads an article aloud with a voice from the cloud. From the outside it is the same player as
// speech.js, which uses the voice of the device: a queue of paragraphs to play, pause and seek.
//
// One paragraph is one recording. The first is played as soon as it is there, the next ones are
// fetched meanwhile. If one is late, the player waits for it and asks again; it does not give
// up, and it does not fall silent either: between recordings the same <audio> plays silence.
// Without that, a phone takes the app for finished and stops it as soon as it is out of sight.

import { detectArticleLanguage } from '@quell-feed/core/ai.js'
import { splitIntoUtterances } from '@quell-feed/core/articleText.js'
import { createSilence } from './silence.js'
import { fetchSpeech, isTemporary } from './voices.js'

/** Fetched while one is playing. More would be paid for and perhaps never heard. */
const AHEAD = 2
/** A longer paragraph is cut between sentences, or its start would take too long. */
const MAX_CHARS = 700
/** How long to wait before asking again. After the last one it is a real error. */
const PAUSES = [1000, 2000, 4000, 8000, 15000, 15000, 30000, 30000]

/** Takes the same `handlers` as createSpeechController; onStateChange also says `waiting`. */
export function createCloudPlayer(handlers, voice, { pauses = PAUSES } = {}) {
  const audio = new Audio()
  audio.preload = 'auto'

  // Every start and stop counts up. Whatever still runs under an older number ends itself.
  let run = 0
  let speaking = false
  let paused = false
  let waiting = false
  let units = []
  let chunks = []
  let current = 0
  let language = 'en'
  let clips = new Map()
  let silence = null
  // Called when the recording is over, or cannot be played.
  let settle = null
  // Called on "go on" while the player was paused before the recording was there.
  let release = null

  const report = () => handlers.onStateChange?.({ speaking, paused, waiting })

  function set(changes) {
    ;({ speaking, paused, waiting } = { speaking, paused, waiting, ...changes })
    report()
  }

  audio.addEventListener('ended', () => settle?.(true))
  audio.addEventListener('error', () => settle?.(false))
  // Not from us: a call came in, or the headphones were unplugged.
  audio.addEventListener('pause', () => {
    if (speaking && !audio.ended && settle) set({ speaking: false, paused: true })
  })

  // ── The recordings ────────────────────────────────────────────────────────

  function getClip(index) {
    if (!clips.has(index)) {
      const mine = clips
      const clip = { isReady: false }
      clip.url = fetchSpeech(chunks[index].text, voice, language).then(blob => {
        clip.isReady = true
        return URL.createObjectURL(blob)
      })
      mine.set(index, clip)
      // The next one who needs it asks again.
      clip.url.catch(() => mine.get(index) === clip && mine.delete(index))
    }
    return clips.get(index).url
  }

  function sleep(ms) {
    return new Promise(resolve => {
      const wake = () => {
        clearTimeout(timer)
        window.removeEventListener('online', wake)
        resolve()
      }
      const timer = setTimeout(wake, ms)
      window.addEventListener('online', wake)
    })
  }

  async function waitForClip(index, mine) {
    for (let attempt = 0; ; attempt++) {
      try {
        return await getClip(index)
      } catch (error) {
        if (mine !== run) return null
        if (!isTemporary(error) || attempt >= pauses.length) throw error
        await sleep(pauses[attempt])
        if (mine !== run) return null
      }
    }
  }

  // ── Playing ───────────────────────────────────────────────────────────────

  function playSilence() {
    settle = null
    silence ||= URL.createObjectURL(createSilence())
    audio.loop = true
    audio.src = silence
    // A browser may refuse, which only means that nothing keeps the app awake.
    audio.play()?.catch(() => {})
  }

  async function playClip(url) {
    const over = new Promise(resolve => (settle = resolve))
    audio.loop = false
    audio.src = url
    audio.play()?.catch(error => {
      // Not allowed without a click: then it waits for one. AbortError means that something
      // else was started, which is what was wanted.
      if (error.name === 'NotAllowedError') set({ speaking: false, paused: true })
    })
    return over
  }

  async function play(from) {
    const mine = ++run
    settle = null
    release?.()
    release = null
    // Right now, because this may still be the click a browser wants before it plays anything.
    playSilence()
    set({ speaking: true, paused: false, waiting: true })

    let lastUnit = -1
    let failures = 0
    try {
      for (let index = from; index < chunks.length; index++) {
        current = index
        const { unit } = chunks[index]
        if (unit !== lastUnit) handlers.onProgress?.(unit, units.length)
        lastUnit = unit

        if (!waiting && !clips.get(index)?.isReady) {
          playSilence()
          set({ waiting: true })
        }
        const url = await waitForClip(index, mine)
        if (mine !== run) return
        for (let next = index + 1; next <= index + AHEAD && next < chunks.length; next++) {
          getClip(next).catch(() => {})
        }

        if (paused) {
          await new Promise(resolve => (release = resolve))
          if (mine !== run) return
        }
        if (waiting) set({ waiting: false })

        const isFine = await playClip(url)
        if (mine !== run) return
        settle = null
        if (!isFine) {
          // Damaged on the way. Once more, then it is an error.
          if (++failures > 1) throw new Error('speech_failed')
          clips.delete(index)
          index--
        } else failures = 0
      }
      current = 0
      audio.pause()
      set({ speaking: false, paused: false, waiting: false })
      handlers.onEnd?.()
    } catch (error) {
      if (mine !== run) return
      settle = null
      audio.pause()
      // Paused, not over: "play" tries again at the same paragraph.
      set({ speaking: false, paused: true, waiting: true })
      handlers.onError?.(error)
    }
  }

  // ── What the buttons do ───────────────────────────────────────────────────

  async function speak(input, options = {}) {
    await stop()
    units = input.units
    chunks = units.flatMap((text, unit) =>
      (text.length > MAX_CHARS ? splitIntoUtterances(text, MAX_CHARS) : [text]).map(part => ({
        unit,
        text: part,
      })),
    )
    if (chunks.length === 0) throw new Error('no_content')
    language = detectArticleLanguage(units.join('\n\n'), options.language)
    handlers.onStart?.(units.length)
    await play(firstChunkOf(options.startAt || 0))
  }

  const firstChunkOf = unit =>
    Math.max(
      0,
      chunks.findIndex(chunk => chunk.unit === unit),
    )

  async function stop() {
    const wasActive = speaking || paused
    run++
    settle = null
    release?.()
    release = null
    audio.pause()
    for (const clip of clips.values()) clip.url.then(URL.revokeObjectURL, () => {})
    clips = new Map()
    chunks = []
    units = []
    current = 0
    // Not at the start of a start: it would take down the system's media card, see speech.js.
    if (wasActive) set({ speaking: false, paused: false, waiting: false })
  }

  async function pause() {
    if (!speaking) return
    set({ speaking: false, paused: true })
    audio.pause()
  }

  function resume() {
    if (!paused) return
    // It gave up on this one, so it has to be asked for anew.
    if (waiting && !settle && !release) {
      play(current)
      return
    }
    set({ speaking: true, paused: false })
    if (release) {
      release()
      release = null
    } else audio.play()?.catch(() => {})
  }

  async function seekTo(unit) {
    if (chunks.length === 0) return
    if (unit >= units.length) {
      await stop()
      handlers.onEnd?.()
      return
    }
    // Lasts until the end of the article; whoever seeks does not wait for that.
    play(firstChunkOf(Math.max(0, unit)))
  }

  const unitNow = () => chunks[current]?.unit ?? 0

  return {
    speak,
    stop,
    pause,
    resume,
    seekTo,
    next: () => seekTo(unitNow() + 1),
    previous: () => seekTo(unitNow() - 1),
  }
}
