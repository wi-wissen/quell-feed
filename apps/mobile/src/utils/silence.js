const LOOP_SECONDS = 10
const SAMPLE_RATE = 8000

function writeAscii(view, offset, text) {
  for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i))
}

/**
 * A silent WAV as a Blob. Generated instead of shipped: 80 kB of zeros has no place
 * in the bundle, and this costs a millisecond once per article.
 */
export function createSilence() {
  const samples = LOOP_SECONDS * SAMPLE_RATE
  const buffer = new ArrayBuffer(44 + samples)
  const view = new DataView(buffer)

  writeAscii(view, 0, 'RIFF')
  view.setUint32(4, 36 + samples, true)
  writeAscii(view, 8, 'WAVE')
  writeAscii(view, 12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true) // PCM
  view.setUint16(22, 1, true) // mono
  view.setUint32(24, SAMPLE_RATE, true)
  view.setUint32(28, SAMPLE_RATE, true) // byte rate
  view.setUint16(32, 1, true) // block align
  view.setUint16(34, 8, true) // bits per sample
  writeAscii(view, 36, 'data')
  view.setUint32(40, samples, true)

  // Silence in unsigned 8-bit PCM is 128, not 0 — a buffer of zeros would be a DC
  // offset, i.e. a click and then a constant pull on the speaker.
  new Uint8Array(buffer, 44).fill(128)

  return new Blob([buffer], { type: 'audio/wav' })
}
