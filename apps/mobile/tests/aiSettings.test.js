import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { nextTick, reactive } from 'vue'
import AiSettings from '../src/pages/settings/AiSettings.vue'
import { mountInApp } from './setup/mount.js'

let host, store
beforeEach(() => {
  store = reactive({
    settings: {
      ai: { provider: 'openrouter', model: 'deepseek/deepseek-v4.1-flash', baseUrl: '', apiKey: 'k' },
      server: {},
    },
    setAiSettings: patch => Object.assign(store.settings.ai, patch),
  })
  host = mountInApp(AiSettings, { store })
})
afterEach(() => {
  document.body.innerHTML = ''
})

const rows = name => [...host.querySelectorAll(`input[name="${name}"]`)].map(input => input.closest('label'))
const choose = async (name, text) => {
  rows(name)
    .find(row => row.textContent.includes(text))
    .click()
  await nextTick()
}
const fields = () => host.querySelectorAll('form input').length

describe('choosing the AI', () => {
  it('shows the models of the chosen provider only', async () => {
    expect(rows('ai-model')).toHaveLength(5)
    await choose('ai-provider', 'providers.openai')
    expect(rows('ai-model')).toHaveLength(2)
    expect(store.settings.ai).toMatchObject({ provider: 'openai', model: 'gpt-6-luna' })
  })

  it('asks for the name only if it is another model', async () => {
    expect(fields()).toBe(1)
    await choose('ai-model', 'otherModel')
    expect(fields()).toBe(2)
    await choose('ai-model', 'glm-free')
    expect(fields()).toBe(1)
    expect(store.settings.ai.model).toBe('~z-ai/glm-latest:free')
  })

  it('has no list for an endpoint of your own, but asks for its address', async () => {
    await choose('ai-provider', 'providers.custom')
    expect(rows('ai-model')).toHaveLength(0)
    expect(fields()).toBe(3)
  })

  it('offers the AI of the server only to those who may use it', async () => {
    expect(rows('ai-provider')).toHaveLength(3)
    store.settings.server = { ai: true, approved: true }
    await nextTick()
    await choose('ai-provider', 'providers.server')
    expect(store.settings.ai.provider).toBe('server')
    expect(fields()).toBe(0)
  })
})
