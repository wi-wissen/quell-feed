import { afterEach, describe, expect, it, vi } from 'vitest'
import { AI_PRESETS, summarizeArticle, withCurrentModel } from '../src/ai.js'

afterEach(() => vi.unstubAllGlobals())

describe('models', () => {
  it('moves a former preset on, but leaves a model somebody typed in', () => {
    const current = provider => AI_PRESETS.find(preset => preset.provider === provider).model
    expect(withCurrentModel({ provider: 'openrouter', model: 'deepseek/deepseek-v4-flash' }).model).toBe(
      current('openrouter'),
    )
    expect(withCurrentModel({ provider: 'openai', model: 'gpt-5.4-nano' }).model).toBe(current('openai'))
    expect(withCurrentModel({ provider: 'custom', model: 'gpt-5.4-nano' }).model).toBe('gpt-5.4-nano')
    expect(withCurrentModel({ provider: 'openai', model: 'other' }).model).toBe('other')
  })

  it('sends OpenAI only what its current models accept', async () => {
    const answer = { choices: [{ message: { content: 'Short.' }, finish_reason: 'stop' }] }
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(answer)))
    vi.stubGlobal('fetch', fetchMock)
    await summarizeArticle({ title: 'T', text: 'A text.' }, { provider: 'openai', apiKey: 'k' })
    const body = JSON.parse(fetchMock.mock.calls[0][1].body)
    expect(body.reasoning_effort).toBe('none')
    expect(body.max_completion_tokens).toBeGreaterThan(0)
    expect(body).not.toHaveProperty('max_tokens')
    expect(body).not.toHaveProperty('temperature')
  })
})
