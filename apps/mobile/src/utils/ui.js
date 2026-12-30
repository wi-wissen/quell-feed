import { reactive } from 'vue'

/**
 * What lies over the pages: one short message, one menu, one question, one share sheet,
 * the scanner.
 * Anything may ask for them from here; AppOverlays.vue draws them.
 */
export const ui = reactive({ toast: null, menu: null, question: null, share: null, isScanning: false })

let toastTimer = null

/** A short message at the bottom. `action` is an optional way back: `{ label, run }`. */
export function showToast(text, { timeout = 2500, action = null } = {}) {
  clearTimeout(toastTimer)
  ui.toast = { text, action }
  toastTimer = setTimeout(hideToast, timeout)
}

export function hideToast() {
  clearTimeout(toastTimer)
  ui.toast = null
}

/**
 * `items`: `{ label, icon, run, danger, isActive }`, or null for a line between them.
 * `anchor` is the button (or the mouse) the menu belongs to: beside it in a big window, a
 * sheet from below on a phone.
 */
export function openMenu({ title = '', items, anchor = null }) {
  ui.menu = { title, items, anchor: anchorOf(anchor) }
}

/** Asks and answers with true or false. */
export function askUser({ title, text = '', confirmLabel, danger = false }) {
  return new Promise(resolve => {
    ui.question = { title, text, confirmLabel, danger, resolve }
  })
}

/** Asks for a few words. Answers with them, or with null. */
export function askForText({ title, text = '', value = '', confirmLabel }) {
  return new Promise(resolve => {
    ui.question = { title, text, value, confirmLabel, resolve }
  })
}

/** Where something opens: beside an element, or where the mouse was pressed. */
export function anchorOf(target) {
  if (!target) return null
  if (target instanceof Element) {
    const { left, right, top, bottom } = target.getBoundingClientRect()
    return { left, right, top, bottom }
  }
  const { clientX: x, clientY: y } = target
  return { left: x, right: x, top: y, bottom: y }
}

/** For Android's back button: closes what lies on top, and says whether there was anything. */
export function closeTopmost() {
  const open = [...document.querySelectorAll('dialog[open]')].at(-1)
  open?.dispatchEvent(new Event('cancel', { cancelable: true }))
  return Boolean(open)
}
