import { parseSetupLink } from '@quell-feed/core/setupLink.js'

// A setup code is dense: up to some 150 dots a side, and each one needs a few pixels.
const MAX_SIZE = 1000

/**
 * Loaded when the scanner opens. Asks for the target right here, not through target.js: only so
 * the web app and the extension, which have no scanner, are built without it.
 */
export const loadJsQR = () => (import.meta.env.VITE_TARGET ? null : import('jsqr'))

/** The camera at the back. Asks for the permission the first time. */
export function openCamera() {
  return navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
  })
}

/** Reads the square in the middle of what the camera sees, which is also what is shown. */
export function createFrameReader(jsQR) {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('2d', { willReadFrequently: true })

  return video => {
    const side = Math.min(video.videoWidth, video.videoHeight)
    if (!side) return ''
    const size = Math.min(side, MAX_SIZE)
    if (canvas.width !== size) canvas.width = canvas.height = size
    const x = (video.videoWidth - side) / 2
    const y = (video.videoHeight - side) / 2
    context.drawImage(video, x, y, side, side, 0, 0, size, size)
    const { data } = context.getImageData(0, 0, size, size)
    return jsQR(data, size, size, { inversionAttempts: 'dontInvert' })?.data || ''
  }
}

/** A damaged one is one, too: App.vue says what is wrong with it. */
export function isSetupCode(text) {
  try {
    return Boolean(parseSetupLink(text))
  } catch {
    return true
  }
}
