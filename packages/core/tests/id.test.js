import { afterEach, describe, expect, it, vi } from 'vitest'
import { newId } from '../src/id.js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

describe('newId', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('is a UUID', () => expect(newId()).toMatch(UUID))

  it('is one without HTTPS as well, where browsers have no randomUUID', () => {
    const { crypto } = globalThis
    vi.stubGlobal('crypto', { getRandomValues: array => crypto.getRandomValues(array) })
    const ids = Array.from({ length: 200 }, newId)
    for (const id of ids) expect(id).toMatch(UUID)
    expect(new Set(ids).size).toBe(200)
  })
})
