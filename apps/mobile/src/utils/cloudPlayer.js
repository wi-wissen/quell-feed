// Reads an article aloud with a voice from the cloud. From the outside it is the same player as
// speech.js, which uses the voice of the device: a queue of paragraphs to play, pause and seek.
//
// One paragraph is one recording, or several short ones together if the voice is free: there the
// number of requests is what runs out. The first is played as soon as it is there, the next ones are
// fetched meanwhile. If one is late, the player waits for it and asks again; it does not give
// up, and it does not fall silent either: between recordings the same <audio> plays silence.
// Without that, a phone takes the app for finished and stops it as soon as it is out of sight.

import { splitIntoUtterances } from '@quell-feed/core/articleText.js'
import { createSilence } from './silence.js'
import { detectArticleLanguage } from '@quell-feed/core/ai.js'
import { fetchSpeech, isTemporary } from './voices.js'

/** Fetched while one is playing. More would be paid for and perhaps never heard. */
const AHEAD = 2
/** A longer paragraph is cut between sentences, or its start would take too long. */
const MAX_CHARS = 700
/**
 * What a free voice is asked for at once, because it allows few requests a day. The beginning
 * is short: a minute of speech takes it up to 15 seconds.
 */
const MAX_CHARS_FREE = 1000
const MAX_CHARS_FREE_START = 300
/** How long to wait before asking again. After the last one it is a real error. */
const PAUSES = [1000, 2000, 4000, 8000, 15000, 15000, 30000, 30000]

/** Cuts the paragraphs from `first` on into what is asked for at once, with the place of each. */
function toChunks(units, first, isFree) {
  const chunks = []
  units.slice(first).forEach((text, offset) => {
    const unit = first + offset
    for (const part of text.length > MAX_CHARS ? splitIntoUtterances(text, MAX_CHARS) : [text]) {
      const last = chunks.at(-1)
      if (
        isFree &&
        last &&
        last.text.length + part.length < (chunks.length > 1 ? MAX_CHARS_FREE : MAX_CHARS_FREE_START)
      ) {
        last.starts.push({ unit, at: last.text.length })
        last.text += `\n\n${part}`
      } else chunks.push({ text: part, starts: [{ unit, at: 0 }] })
    }
  })
  return chunks
}

/** Takes the same `handlers` as createSpeechController; onStateChange also says `waiting`. */
export function createCloudPlayer(handlers, voice, { pauses = PAUSES } = {}) {
  const ahead = voice.isFree ? 1 : AHEAD
  const audio = new Audio()
  audio.preload = 'auto'

  // Every start and stop counts up. Whatever still runs under an older number ends itself.
  let run = 0
  let speaking = false
  let paused = false
  let waiting = false
  let units = []
  let language = 'en'
  let chunks = []
  let current = 0
  let unitNow = 0
  // By text, so that a jump, which cuts anew, does not pay twice.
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

  function showUnit(unit) {
    if (unit === unitNow) return
    unitNow = unit
    handlers.onProgress?.(unit, units.length)
  }

  // Which paragraph of several is being read. Nobody says, but the length of the text tells
  // well enough.
  audio.addEventListener('timeupdate', () => {
    if (!settle || !(audio.duration > 0) || !chunks[current]) return
    const { text, starts } = chunks[current]
    const at = (audio.currentTime / audio.duration) * text.length
    showUnit(starts.findLast(start => start.at <= at).unit)
  })

  // ── The recordings ────────────────────────────────────────────────────────

  function getClip(index) {
    const { text } = chunks[index]
    if (!clips.has(text)) {
      const mine = clips
      const clip = { isReady: false }
      clip.url = fetchSpeech(text, voice, language).then(blob => {
        clip.isReady = true
        return URL.createObjectURL(blob)
      })
      mine.set(text, clip)
      // The next one who needs it asks again.
      clip.url.catch(() => mine.get(text) === clip && mine.delete(text))
    }
    return clips.get(text).url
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

    let failures = 0
    try {
      for (let index = from; index < chunks.length; index++) {
        current = index
        showUnit(chunks[index].starts[0].unit)

        if (!waiting && !clips.get(chunks[index].text)?.isReady) {
          playSilence()
          set({ waiting: true })
        }
        const url = await waitForClip(index, mine)
        if (mine !== run) return
        for (let next = index + 1; next <= index + ahead && next < chunks.length; next++) {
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
          clips.delete(chunks[index].text)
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
    language = detectArticleLanguage(units.join('\n\n'), options.language)
    if (units.length === 0) throw new Error('no_content')
    handlers.onStart?.(units.length)
    await playFrom(options.startAt || 0)
  }

  /** Starts exactly there, even if it was in the middle of a recording before. */
  function playFrom(unit) {
    chunks = toChunks(units, Math.min(Math.max(0, unit), units.length - 1), voice.isFree)
    unitNow = -1
    return play(0)
  }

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
    playFrom(unit)
  }

  return {
    speak,
    stop,
    pause,
    resume,
    seekTo,
    next: () => seekTo(unitNow + 1),
    previous: () => seekTo(unitNow - 1),
  }
}
