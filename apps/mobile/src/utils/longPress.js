const HOLD_MS = 500
// A finger is never quite still.
const TOLERANCE_PX = 8

/**
 * Calls `handler(event)` when `el` is held down with a finger, right-clicked, or asked for its
 * menu by keyboard. Returns the function that stops listening.
 *
 * Android sends a `contextmenu` for a long press of its own, sometimes: whichever comes first
 * counts, and the click at the end of a long press does not.
 */
export function bindLongPress(el, handler) {
  if (!el) return () => {}
  let timer = null
  let start = null
  let isHeld = false

  const stop = () => {
    clearTimeout(timer)
    timer = null
  }
  const fire = event => {
    stop()
    if (isHeld) return
    isHeld = Boolean(start)
    handler(event)
  }
  const listeners = {
    pointerdown: event => {
      isHeld = false
      start = null
      stop()
      if (event.pointerType === 'mouse') return
      start = { x: event.clientX, y: event.clientY }
      timer = setTimeout(() => fire(event), HOLD_MS)
    },
    pointermove: event => {
      if (timer && Math.hypot(event.clientX - start.x, event.clientY - start.y) > TOLERANCE_PX) stop()
    },
    pointerup: stop,
    pointercancel: stop,
    contextmenu: event => {
      event.preventDefault()
      fire(event)
    },
  }
  const swallowClick = event => {
    if (!isHeld) return
    isHeld = false
    event.preventDefault()
    event.stopPropagation()
  }

  for (const [name, listener] of Object.entries(listeners)) el.addEventListener(name, listener)
  el.addEventListener('click', swallowClick, true)
  return () => {
    stop()
    for (const [name, listener] of Object.entries(listeners)) el.removeEventListener(name, listener)
    el.removeEventListener('click', swallowClick, true)
  }
}
