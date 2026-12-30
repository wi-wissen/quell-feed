import { expect, it } from 'vitest'
import { keepTaps } from '../src/utils/keepTaps.js'

const a = { id: 'a', url: 'https://example.com/a', isArchived: false }
const b = { id: 'b', url: 'https://example.com/b', isArchived: false }
const c = { id: 'c', url: 'https://example.com/c' }

it('takes over the result if nobody tapped', () => {
  const synced = [{ ...a, title: 'new' }, b, c]
  expect(keepTaps([a, b], [a, b], synced)).toEqual(synced)
})

it('keeps what was archived, deleted and added during the sync', () => {
  const now = [c, { ...a, isArchived: true }]
  expect(keepTaps([a, b], now, [{ ...a, title: 'new' }, b])).toEqual([
    c,
    { ...a, title: 'new', isArchived: true },
  ])
})

it('does not double what was added here and there', () => {
  expect(keepTaps([], [c], [{ ...c, id: 'from there' }])).toEqual([{ ...c, id: 'from there' }])
})
