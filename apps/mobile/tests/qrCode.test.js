import { expect, it } from 'vitest'
import jsQR from 'jsqr'
import QRCode from 'qrcode'
import { encodeSetupPayload } from '@quell-feed/core/setupLink.js'
import { isSetupCode } from '../src/utils/qrCode.js'

const ai = { provider: 'openrouter', apiKey: 'k'.repeat(70), model: 'a/b' }
const link = payload => `de.quellfeed://setup#${encodeSetupPayload(payload)}`

it('tells our codes from others, and leaves damaged ones to the app', () => {
  expect(isSetupCode(link({ v: 1, ai }))).toBe(true)
  expect(isSetupCode('de.quellfeed://setup#damaged')).toBe(true)
  expect(isSetupCode('https://example.com/menu')).toBe(false)
  expect(isSetupCode('de.quellfeed://instapaper?code=1')).toBe(false)
})

it('reads a code as full as the setup page makes them', () => {
  const text = link({ v: 2, ai, filler: 'x'.repeat(900) })
  const { modules } = QRCode.create(text, { errorCorrectionLevel: 'L' })
  const scale = 4
  const size = (modules.size + 8) * scale
  const data = new Uint8ClampedArray(size * size * 4).fill(255)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [row, column] = [y, x].map(value => Math.floor(value / scale) - 4)
      const isInside = [row, column].every(value => value >= 0 && value < modules.size)
      if (isInside && modules.get(row, column)) data.fill(0, (y * size + x) * 4, (y * size + x) * 4 + 3)
    }
  }
  expect(jsQR(data, size, size, { inversionAttempts: 'dontInvert' }).data).toBe(text)
})
