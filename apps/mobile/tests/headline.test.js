import { describe, expect, it } from 'vitest'
import { isSameHeadline, joinKicker, liftHeadline } from '../src/utils/headline.js'

describe('isSameHeadline', () => {
  it.each([
    ['Hyperlokale Windvorhersage: Wie der Wind weht', 'Wie der Wind weht'],
    ['Am anderen Ufer ist Krieg', 'Am anderen Ufer ist Krieg - Zeitung'],
    ['Aufgaben-Remix 5×4 – Impulse', 'Aufgaben-Remix 5×4 - Impulse'],
  ])('recognises "%s"', (a, b) => {
    expect(isSameHeadline(a, b)).toBe(true)
  })

  it('tells other headings apart', () => {
    expect(
      isSameHeadline('Der Überwachungszombie ist zurück', 'Vorratsdatenspeicherung: Was ihr wissen solltet'),
    ).toBe(false)
    expect(isSameHeadline('Fazit', 'Ein Fazit nach zehn Jahren Linux')).toBe(false)
  })
})

describe('liftHeadline', () => {
  it("prefers the article's own headline to the stored title", () => {
    expect(liftHeadline('<h1>Eigene Überschrift</h1><p>Text</p>', ['Ganz anderer Titel'])).toEqual({
      headline: 'Eigene Überschrift',
      html: '<p>Text</p>',
    })
  })

  it('takes a repeated headline off, whatever its element', () => {
    const { headline, html } = liftHeadline(
      '<header><h2>Kicker: Der Wind vor der Haustür</h2><div>Der Wind vor der Haustür</div></header><p>Text</p>',
      ['Der Wind vor der Haustür'],
    )
    expect(headline).toBe('Kicker: Der Wind vor der Haustür')
    expect(html).not.toContain('Haustür')
  })

  it('leaves the first section alone', () => {
    const html = '<h2>1. Der Zombie ist zurück</h2><p>Text</p>'
    expect(liftHeadline(html, ['Was ihr jetzt wissen solltet'])).toEqual({ headline: '', html })
  })

  it('does not look past the first real paragraph', () => {
    const html = `<p>${'Text '.repeat(40)}</p><h2>Der Wind vor der Haustür</h2>`
    expect(liftHeadline(html, ['Der Wind vor der Haustür']).headline).toBe('')
  })
})

describe('joinKicker', () => {
  const joined = html => {
    const { body } = new DOMParser().parseFromString(`<h1>${html}</h1>`, 'text/html')
    joinKicker(body.firstChild)
    return body.textContent.replace(/\s+/g, ' ').trim()
  }

  it.each([
    ['<span class="kicker">Musik </span><br><span>Kritik am Konzert</span>', 'Musik: Kritik am Konzert'],
    ['<span class="kicker">Musik</span><i>: </i>Kritik am Konzert', 'Musik: Kritik am Konzert'],
    ['Kritik am Konzert', 'Kritik am Konzert'],
  ])('makes one line of %s', (html, line) => {
    expect(joined(html)).toBe(line)
  })
})
