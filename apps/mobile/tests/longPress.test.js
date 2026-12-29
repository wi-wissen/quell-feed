import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { bindLongPress } from '../src/utils/longPress.js'

let el, handler, unbind
beforeEach(() => {
  vi.useFakeTimers()
  el = document.createElement('div')
  handler = vi.fn()
  unbind = bindLongPress(el, handler)
})
afterEach(() => vi.useRealTimers())

function pointer(type, { x = 0, y = 0, pointerType = 'touch' } = {}) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y })
  Object.defineProperty(event, 'pointerType', { value: pointerType })
  el.dispatchEvent(event)
  return event
}

describe('bindLongPress', () => {
  it('fires while the finger is still down, and once', () => {
    pointer('pointerdown')
    vi.advanceTimersByTime(499)
    expect(handler).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    // Android adds a menu request of its own.
    pointer('contextmenu')
    expect(handler).toHaveBeenCalledTimes(1)
  })

  it('swallows the click that ends a long press, but no other', () => {
    const onClick = vi.fn()
    el.addEventListener('click', onClick)
    pointer('pointerdown')
    vi.advanceTimersByTime(600)
    pointer('pointerup')
    pointer('click')
    expect(onClick).not.toHaveBeenCalled()

    pointer('pointerdown')
    pointer('pointerup')
    pointer('click')
    expect(onClick).toHaveBeenCalledTimes(1)
    expect(handler).toHaveBeenCalledTimes(1)
  })

  it('is no long press when the finger scrolls or swipes', () => {
    pointer('pointerdown')
    pointer('pointermove', { x: 20 })
    vi.advanceTimersByTime(600)
    pointer('pointerdown')
    pointer('pointercancel')
    vi.advanceTimersByTime(600)
    expect(handler).not.toHaveBeenCalled()
  })

  it('forgives a finger that trembles', () => {
    pointer('pointerdown')
    pointer('pointermove', { x: 3, y: 3 })
    vi.advanceTimersByTime(500)
    expect(handler).toHaveBeenCalledTimes(1)
  })

  it('answers the right mouse button and the menu key, instead of the browser', () => {
    pointer('pointerdown', { pointerType: 'mouse' })
    vi.advanceTimersByTime(600)
    expect(handler).not.toHaveBeenCalled()
    expect(pointer('contextmenu').defaultPrevented).toBe(true)
    pointer('contextmenu')
    expect(handler).toHaveBeenCalledTimes(2)
  })

  it('stops listening when unbound, and survives a missing element', () => {
    unbind()
    pointer('contextmenu')
    expect(handler).not.toHaveBeenCalled()
    expect(() => bindLongPress(null, handler)()).not.toThrow()
  })
})
