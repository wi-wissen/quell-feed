import { describe, it, expect, vi, beforeEach } from 'vitest'
import { shareArticle, buildQrDataUrl, copyLink } from '../src/utils/share.js'
import { Share } from '@capacitor/share'
import { ui } from '../src/utils/ui.js'

vi.mock('@capacitor/share', () => ({
  Share: {
    canShare: vi.fn(),
    share: vi.fn(),
  },
}))

const ARTICLE = {
  title: 'Ein Artikel',
  url: 'https://example.com/story',
}

/** Stand-in for vue-i18n's t(): echoes the key, so nothing can be mistaken for a literal. */
const t = key => `[[${key}]]`

beforeEach(() => {
  vi.clearAllMocks()
  ui.share = null
  ui.toast = null
  Share.canShare.mockResolvedValue({ value: true })
  Share.share.mockResolvedValue({})
})

describe('buildQrDataUrl', () => {
  it('renders a PNG data URL for a real URL', async () => {
    const dataUrl = await buildQrDataUrl('https://example.com/story')

    expect(dataUrl).toMatch(/^data:image\/png;base64,/)
    expect(dataUrl.length).toBeGreaterThan(100)
  })

  it('encodes different URLs differently', async () => {
    const a = await buildQrDataUrl('https://example.com/a')
    const b = await buildQrDataUrl('https://example.com/b')

    expect(a).not.toBe(b)
  })
})

describe('shareArticle — native path', () => {
  it('shares natively when canShare() is true, and shows no sheet', async () => {
    const result = await shareArticle(ARTICLE)

    expect(result).toBe('shared')
    expect(Share.share).toHaveBeenCalledWith({
      title: 'Ein Artikel',
      url: 'https://example.com/story',
      dialogTitle: 'Ein Artikel',
    })
    expect(ui.share).toBeNull()
  })
})

describe('shareArticle — fallback path', () => {
  it('shows the fallback sheet when canShare() is false', async () => {
    Share.canShare.mockResolvedValue({ value: false })

    const result = await shareArticle(ARTICLE)

    expect(result).toBe('fallback')
    expect(Share.share).not.toHaveBeenCalled()
    expect(ui.share).not.toBeNull()
    expect(ui.share).not.toBeNull()
  })

  it('shows the fallback sheet when share() throws "not available"', async () => {
    // What the Capacitor web shim throws: CapacitorException, code UNAVAILABLE.
    const unavailable = Object.assign(new Error('Share API not available in this browser'), {
      code: 'UNAVAILABLE',
    })
    Share.share.mockRejectedValue(unavailable)

    const result = await shareArticle(ARTICLE)

    expect(result).toBe('fallback')
    expect(ui.share).not.toBeNull()
  })

  it('shows the fallback sheet when the browser blocks share without a user gesture', async () => {
    Share.share.mockRejectedValue(Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' }))

    expect(await shareArticle(ARTICLE)).toBe('fallback')
    expect(ui.share).not.toBeNull()
  })

  it('puts a QR code and the address in the sheet', async () => {
    Share.canShare.mockResolvedValue({ value: false })
    await shareArticle(ARTICLE)
    expect(ui.share.qr).toMatch(/^data:image\/png;base64,/)
    expect(ui.share.url).toBe('https://example.com/story')
  })

  it('does nothing when the article has no URL', async () => {
    expect(await shareArticle({ title: 'Kein Link' })).toBe('noop')
    expect(Share.share).not.toHaveBeenCalled()
    expect(ui.share).toBeNull()
  })
})

describe('shareArticle — user cancellation', () => {
  it('shows no sheet when the user dismisses the native sheet (iOS/Android)', async () => {
    // Both SharePlugin.swift and SharePlugin.java reject with exactly this message.
    Share.share.mockRejectedValue(new Error('Share canceled'))

    const result = await shareArticle(ARTICLE)

    expect(result).toBe('cancelled')
    expect(ui.share).toBeNull()
  })

  it('shows no sheet when the user dismisses the Web Share popup (AbortError)', async () => {
    Share.share.mockRejectedValue(Object.assign(new Error('Share canceled'), { name: 'AbortError' }))

    const result = await shareArticle(ARTICLE)

    expect(result).toBe('cancelled')
    expect(ui.share).toBeNull()
  })

  it('treats a cancellation as a cancellation even with British spelling', async () => {
    Share.share.mockRejectedValue(new Error('Share cancelled'))

    expect(await shareArticle(ARTICLE)).toBe('cancelled')
    expect(ui.share).toBeNull()
  })
})

describe('copyLink', () => {
  it('uses the Clipboard API and toasts share.copied', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { clipboard: { writeText } })

    const copied = await copyLink('https://example.com/story', t)

    expect(copied).toBe(true)
    expect(writeText).toHaveBeenCalledWith('https://example.com/story')
    expect(ui.toast.text).toBe('[[share.copied]]')

    vi.unstubAllGlobals()
  })

  it('falls back to execCommand when the Clipboard API is missing', async () => {
    vi.stubGlobal('navigator', {})
    document.execCommand = vi.fn().mockReturnValue(true)

    const copied = await copyLink('https://example.com/story', t)

    expect(copied).toBe(true)
    expect(document.execCommand).toHaveBeenCalledWith('copy')
    expect(ui.toast.text).toBe('[[share.copied]]')

    vi.unstubAllGlobals()
  })

  it('reports failure and stays quiet when nothing can copy', async () => {
    vi.stubGlobal('navigator', {})
    document.execCommand = vi.fn().mockReturnValue(false)

    const copied = await copyLink('https://example.com/story', t)

    expect(copied).toBe(false)
    expect(ui.toast).toBeNull()

    vi.unstubAllGlobals()
  })
})
