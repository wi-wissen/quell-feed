import { Share } from '@capacitor/share'
import QRCode from 'qrcode'
import { showToast, ui } from './ui.js'

/**
 * Sharing an article has two very different lives.
 *
 * On a phone there is a real share sheet, so we hand the URL to the OS and get out
 * of the way. In a desktop browser there often is not: Firefox has no Web Share API
 * at all, and Chrome only exposes it on some platforms. The Capacitor web shim then
 * throws, and the old call sites swallowed that in an empty `catch {}` — you clicked
 * "share" and absolutely nothing happened.
 *
 * So when the platform can't share, we share the only way a desktop can: we show the
 * link, offer to copy it, and paint a QR code so the link can be walked over to a
 * phone. All of it offline — the app is offline-first and Capacitor has no CDN.
 */

/**
 * Dark modules on a white field, always — regardless of the app theme.
 *
 * It is tempting to tint the QR code with --q-text / --q-bg so it blends into dark
 * mode, but an inverted (light-on-dark) QR code is rejected by a large share of
 * scanners, including some stock camera apps. A readable code that ignores the theme
 * beats a beautiful code that won't scan, so the sheet gives it a white card to sit
 * on instead.
 */
const QR_OPTIONS = {
  errorCorrectionLevel: 'M',
  margin: 2,
  width: 260,
  color: { dark: '#000000', light: '#ffffff' },
}

/**
 * PNG data-URL of `url`. Exported on its own so it can be tested without a sheet.
 */
export async function buildQrDataUrl(url) {
  return QRCode.toDataURL(String(url), QR_OPTIONS)
}

/**
 * Did the user just back out of the native share sheet?
 *
 * This matters, because a dismissal must NOT drop them into our fallback sheet — they
 * said no, showing them a second sheet is exactly the nagging we're trying to avoid.
 * A dismissal and a "this platform can't share" both arrive as a rejected promise, so
 * we have to tell them apart by hand:
 *
 *   - iOS + Android: `call.reject("Share canceled")` on dismissal — an Error whose
 *     message is literally "Share canceled" (see SharePlugin.swift / SharePlugin.java
 *     in @capacitor/share). There is no error code, so the message is all we have.
 *   - Web: navigator.share() rejects with a DOMException named "AbortError" when the
 *     user closes the browser/OS share popup.
 *
 * Everything else — the web shim's CapacitorException (code "UNAVAILABLE"), a
 * NotAllowedError from a missing user gesture, a TypeError on bad payload — is not a
 * dismissal and does deserve the fallback.
 */
function isUserCancel(error) {
  if (!error) return false
  if (error.name === 'AbortError') return true
  return /cancel+ed/i.test(String(error.message || error))
}

/**
 * Copy to the clipboard, with a route for browsers that don't do the async Clipboard
 * API (or refuse it outside a secure context, which the Capacitor webview can hit).
 * Returns whether it worked, so the caller decides what to say.
 */
export async function copyLink(url, t) {
  let copied = false

  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(url)
      copied = true
    }
  } catch {
    copied = false
  }

  if (!copied) {
    // Deprecated, but it is the only thing that works when the Clipboard API is out.
    try {
      const textarea = document.createElement('textarea')
      textarea.value = url
      textarea.setAttribute('readonly', '')
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      copied = document.execCommand?.('copy') ?? false
      document.body.removeChild(textarea)
    } catch {
      copied = false
    }
  }

  if (copied) {
    showToast(t('share.copied'))
  }

  return copied
}

/** The way without a share function: a QR code, the address in plain sight, and copying it. */
export async function openShareFallbackSheet({ url }) {
  // Without the code the address and the copy button are still there.
  const qr = await buildQrDataUrl(url).catch(() => '')
  ui.share = { url, qr }
}

/**
 * Share `article`, falling back to the QR/copy sheet when the platform can't.
 *
 * Returns 'shared' | 'cancelled' | 'fallback' | 'noop', mostly so this is testable.
 */
export async function shareArticle(article) {
  const url = article?.url
  if (!url) return 'noop'

  const title = article?.title || ''

  // Ask before trying. canShare() is the supported way to know whether the platform
  // can share at all (native always says yes; the web shim says no when there is no
  // navigator.share), and it means we don't have to guess from a thrown error.
  let canShare
  try {
    const result = await Share.canShare()
    canShare = Boolean(result?.value)
  } catch {
    canShare = false
  }

  if (canShare) {
    try {
      await Share.share({ title, url, dialogTitle: title })
      return 'shared'
    } catch (error) {
      // The user closed the share sheet on purpose. Respect that and stop here.
      if (isUserCancel(error)) return 'cancelled'
      // Anything else means the share didn't happen and wasn't refused — fall through.
    }
  }

  await openShareFallbackSheet({ url })
  return 'fallback'
}
