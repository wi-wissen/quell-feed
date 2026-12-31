import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const plugin = { open: vi.fn(async () => {}), close: vi.fn(async () => {}) }
vi.mock('@capacitor/core', () => ({
  Capacitor: { getPlatform: () => 'android', isPluginAvailable: () => true, isNativePlatform: () => true },
  CapacitorHttp: {},
  registerPlugin: () => plugin,
}))

const { acceptConsent, pressAccept } = await import('../src/utils/acceptConsent.js')
const { CONSENT_REQUIRED } = await import('../src/utils/articleParser.js')

beforeEach(() => {
  vi.useFakeTimers()
  vi.clearAllMocks()
})
afterEach(() => {
  vi.useRealTimers()
  document.body.innerHTML = ''
})

describe('acceptConsent', () => {
  /** A site that lets the app read once its page was open. */
  const site = () => {
    const read = vi.fn(async () => {
      if (plugin.open.mock.calls.length === 0) throw new Error(CONSENT_REQUIRED)
      return 'article'
    })
    return read
  }

  it('opens the page, waits for the article and closes the page', async () => {
    const result = acceptConsent('https://one.example/a', site())
    await vi.runAllTimersAsync()
    expect(await result).toBe('article')
    expect(plugin.open).toHaveBeenCalledOnce()
    expect(plugin.open.mock.calls[0][0].script).toMatch(/^\(function pressAccept/)
    expect(plugin.close).toHaveBeenCalledOnce()
  })

  it('answers a site only once for several articles', async () => {
    const read = site()
    const results = Promise.all(
      ['a', 'b', 'c'].map(name => acceptConsent(`https://two.example/${name}`, read)),
    )
    await vi.runAllTimersAsync()
    expect(await results).toEqual(['article', 'article', 'article'])
    expect(plugin.open).toHaveBeenCalledOnce()
  })

  it('gives up, and does not try that site again', async () => {
    const never = async () => {
      throw new Error(CONSENT_REQUIRED)
    }
    for (let round = 0; round < 2; round++) {
      const result = expect(acceptConsent('https://three.example/a', never)).rejects.toThrow(CONSENT_REQUIRED)
      await vi.runAllTimersAsync()
      await result
    }
    expect(plugin.open).toHaveBeenCalledOnce()
    expect(plugin.close).toHaveBeenCalledOnce()
  })
})

describe('pressAccept', () => {
  /** The label of the button that gets pressed. */
  const pressed = async (labels, text = 'Wir verwenden Cookies.') => {
    document.body.innerHTML = `<p>${text}</p>${labels.map(label => `<button>${label}</button>`).join('')}`
    const clicks = []
    document.querySelectorAll('button').forEach(button => {
      button.getClientRects = () => [{}]
      button.addEventListener('click', () => clicks.push(button.textContent))
    })
    pressAccept()
    await vi.runAllTimersAsync()
    return clicks
  }

  it.each([
    'Einverstanden',
    'Zustimmen und weiter',
    'Zustimmen & weiterlesen',
    'Alle akzeptieren',
    'Alle Cookies akzeptieren',
    'Akzeptieren und schließen',
    'Ich stimme zu',
    'Accept all',
    'Accept all cookies',
    'I agree',
  ])('presses "%s", once', async label => {
    expect(await pressed(['X', 'Einstellungen', label.replace('&', '&amp;')])).toEqual([label])
  })

  it.each([
    'Jetzt Abonnieren',
    'Hier anmelden.',
    'Optionen verwalten',
    'Nur notwendige akzeptieren',
    'Auswahl erlauben',
    'Ablehnen',
    'AGB akzeptieren und kostenpflichtig bestellen',
  ])('never presses "%s"', async label => {
    expect(await pressed([label])).toEqual([])
  })

  it('leaves pages alone that ask something else', async () => {
    expect(await pressed(['Einverstanden'], 'Möchten Sie das Spiel starten?')).toEqual([])
  })
})
