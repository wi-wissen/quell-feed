import { describe, expect, it } from 'vitest'
import {
  getHighlights,
  highlightsKey,
  mergeHighlights,
  parseHighlights,
} from '@quell-feed/core/highlights.js'

const at = minute => `2026-01-01T10:0${minute}:00.000Z`
const made = (id, minute, more = {}) => ({
  id,
  text: id,
  position: 0,
  note: '',
  createdAt: at(minute),
  updatedAt: at(minute),
  ...more,
})

describe('highlights of two devices', () => {
  it('keeps those of both, in the order they were made, whoever asks', () => {
    const [here, there] = [[made('b', 2)], [made('a', 1), made('c', 3)]]
    expect(mergeHighlights(here, there).map(h => h.id)).toEqual(['a', 'b', 'c'])
    expect(mergeHighlights(there, here)).toEqual(mergeHighlights(here, there))
  })

  it('takes the later note', () => {
    const noted = made('a', 1, { note: 'neu', updatedAt: at(5) })
    expect(mergeHighlights([noted], [made('a', 1)])[0].note).toBe('neu')
    expect(mergeHighlights([made('a', 1)], [noted])[0].note).toBe('neu')
  })

  it('does not bring a deleted one back', () => {
    const deleted = { id: 'a', isDeleted: true, updatedAt: at(5) }
    const highlights = mergeHighlights([made('a', 1)], parseHighlights([deleted]))
    expect(getHighlights({ highlights })).toEqual([])
    expect(highlightsKey({ highlights })).not.toBe(highlightsKey({ highlights: [made('a', 1)] }))
  })

  it('drops what makes no sense in a file', () => {
    expect(parseHighlights(undefined)).toBeUndefined()
    expect(
      parseHighlights([null, {}, { id: 'a' }, { id: 'b', text: 'x', updatedAt: at(1), position: 'y' }]),
    ).toEqual([{ id: 'b', text: 'x', position: 0, note: '', createdAt: at(1), updatedAt: at(1) }])
  })
})
