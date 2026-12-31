import { describe, expect, it } from 'vitest'
import {
  buildIframeDoc,
  CONSENT_REQUIRED,
  FEED_FALLBACK_MARKER_CLASS,
  fetchArticleContent,
} from '../src/utils/articleParser.js'

vi.mock('../src/utils/http.js', () => ({
  httpGet: vi.fn(),
}))

vi.mock('../src/utils/domainConfig.js', () => ({
  getDomainConfig: vi.fn(async () => null),
}))

import { httpGet } from '../src/utils/http.js'
import { getDomainConfig } from '../src/utils/domainConfig.js'

describe('buildIframeDoc', () => {
  it('does not inject the feed header image when the config disables it', () => {
    const doc = buildIframeDoc('<p>Body</p>', 'https://example.com/header.jpg', 'system', {
      showFeedImage: false,
    })

    expect(doc).not.toContain('<figure class="article-hero">')
    expect(doc).not.toContain('https://example.com/header.jpg')
  })

  it('injects the feed header image by default when it is missing from the article HTML', () => {
    const doc = buildIframeDoc('<p>Body</p>', 'https://example.com/header.jpg')

    expect(doc).toContain('<figure class="article-hero">')
    expect(doc).toContain('https://example.com/header.jpg')
  })

  it('does not duplicate the feed header image when it is already present in the article HTML', () => {
    const doc = buildIframeDoc(
      '<img src="https://example.com/header.jpg"><p>Body</p>',
      'https://example.com/header.jpg',
    )

    expect(doc).not.toContain('<figure class="article-hero">')
  })

  // The cover usually IS the article's lead photo, just under a different CDN URL —
  // an exact URL match misses that and the reader saw the same picture twice.
  it('skips the cover when the article opens with an image of its own, whatever its URL', () => {
    const doc = buildIframeDoc(
      '<p>Kurzer Vorspann.</p><figure><img src="https://cdn.example.com/lead-800x450.jpg"></figure><p>Text</p>',
      'https://example.com/header.jpg',
    )

    expect(doc).not.toContain('<figure class="article-hero">')
  })

  it('still adds the cover when the article only shows an image much further down', () => {
    const doc = buildIframeDoc(
      `<p>${'Text. '.repeat(120)}</p><img src="https://cdn.example.com/deep.jpg">`,
      'https://example.com/header.jpg',
    )

    expect(doc).toContain('<figure class="article-hero">')
  })

  it('lets the domain config force the cover past the heuristic', () => {
    const doc = buildIframeDoc(
      '<img src="https://cdn.example.com/lead.jpg"><p>Text</p>',
      'https://example.com/header.jpg',
      'system',
      { showFeedImage: true },
    )

    expect(doc).toContain('<figure class="article-hero">')
  })
})

describe('fetchArticleContent', () => {
  it('falls back to RSS item data when extracted text is too short', async () => {
    httpGet.mockResolvedValue({
      status: 200,
      data: '<!doctype html><html><body><main><p>Hi</p></main></body></html>',
    })

    const result = await fetchArticleContent('https://example.com/post', '', {
      feedFallback: {
        title: 'Fallback title',
        description: 'Fallback description from the feed.',
        url: 'https://example.com/post',
      },
    })

    expect(result.html).toContain(FEED_FALLBACK_MARKER_CLASS)
    expect(result.html).toContain('Fallback title')
    expect(result.html).toContain('Fallback description from the feed.')
  })

  it('keeps extracted article HTML when enough text was found', async () => {
    httpGet.mockResolvedValue({
      status: 200,
      data: `<!doctype html><html><body><main><p>${'A'.repeat(140)}</p></main></body></html>`,
    })

    const result = await fetchArticleContent('https://example.com/post', '', {
      feedFallback: {
        title: 'Fallback title',
        description: 'Fallback description from the feed.',
        url: 'https://example.com/post',
      },
    })

    expect(result.html).not.toContain(FEED_FALLBACK_MARKER_CLASS)
    expect(result.html).toContain('A'.repeat(140))
  })

  const text = 'Ein Satz, der lang genug ist, um als richtiger Absatz zu gelten, und noch einer. '.repeat(6)
  const page = (head, body) => `<!doctype html><html><head>${head}</head><body>${body}</body></html>`
  const read = async html => (await fetchArticleContent('https://example.com/post', '', { page: html })).html

  it('has the headline at most once, although page and metadata word it differently', async () => {
    const html = await read(
      page(
        '<meta property="og:title" content="Der Wind vor der Haustür">',
        `<article><h1>Vorhersage: Der Wind vor der Haustür</h1><h2>Der Wind vor der Haustür</h2>
         <p>${text}</p><p>${text}</p><p>${text}</p></article>`,
      ),
    )
    expect(html.match(/Haustür/g)?.length ?? 0).toBeLessThanOrEqual(1)
    expect(html).toContain('Ein Satz')
  })

  it('keeps figures, captions and the lead paragraph', async () => {
    const lead = 'Der Vorspann steht im Kopf der Seite und sagt, worum es in dem Artikel geht.'
    const html = await read(
      page(
        `<meta property="og:title" content="Titel"><meta property="og:description" content="${lead}">`,
        `<article><header><h1>Titel</h1><p>${lead}</p></header><div class="body"><p>${text}</p>
         <figure><noscript><img src="/karte.png" alt="Karte"></noscript><figcaption>Die Karte</figcaption></figure>
         <p>${text}</p><p>${text}</p></div></article>`,
      ),
    )
    expect(html.split(lead)).toHaveLength(2)
    expect(html).toContain('https://example.com/karte.png')
    expect(html).toContain('<figcaption>Die Karte</figcaption>')
  })

  it('removes cards for other articles, but not the article in a box with an odd name', async () => {
    const html = await read(
      page(
        '',
        `<main><div class="related-content"><p>${text}</p><p>${text}</p><p>${text}</p>
         <a href="/x"><img src="/x.jpg">Ein ganz anderer Artikel zum Weiterlesen</a></div></main>`,
      ),
    )
    expect(html).toContain('Ein Satz')
    expect(html).not.toContain('anderer Artikel')
  })

  it('joins a large first letter with its word', async () => {
    const html = await read(
      page(
        '',
        `<article><p><span><b>G</b></span> <span>heorghe</span> pumpt Wasser. ${text}</p><p>${text}</p></article>`,
      ),
    )
    expect(html).toMatch(/Gheorghe(<\/span>)? pumpt/)
  })

  it('reads a short article behind a cookie banner, even on a plain page', async () => {
    const banner = '<div class="cookie-banner"><p>Wir nutzen Cookies. Bitte zustimmen!</p></div>'
    const html = await read(page('', `${banner}<div><p>${text}</p><p>${text}</p></div>`))
    expect(html).toContain('Ein Satz')
  })

  it('reports a page that only asks for consent', async () => {
    const consent = page(
      '<title>Zeitung</title>',
      `<div>Willkommen! Cookies zustimmen oder Pur-Abo</div>${`<p>Hilfe bei Problemen${' '.repeat(200)}finden Sie hier.</p>`.repeat(3)}`,
    )
    await expect(read(consent)).rejects.toThrow(CONSENT_REQUIRED)
  })

  it('recognizes a cookie question that shows the start of the article, where a config names it', async () => {
    getDomainConfig.mockResolvedValueOnce({ selectors: { consent: '.wall' } })
    const wall = page('<title>Zeitung</title>', '<article class="wall"><h1>Titel</h1><p>Anfang</p></article>')
    await expect(read(wall)).rejects.toThrow(CONSENT_REQUIRED)
  })
})

describe('an article on several pages', () => {
  const body = text => `<article><h1>Titel</h1><p>${text} ${'Wort '.repeat(60)}</p></article>`
  const first = link =>
    `<html><body>${body('Seite eins')}<a class="all" href="${link}">Alles</a></body></html>`
  const respond = pages =>
    httpGet.mockImplementation(async url =>
      pages[url] ? { status: 200, data: pages[url] } : { status: 500, data: '' },
    )
  const url = 'https://example.com/a'
  const whole = `${url}/komplett`

  beforeEach(() => getDomainConfig.mockResolvedValue({ selectors: { wholeArticle: 'a.all' } }))
  afterEach(() => {
    getDomainConfig.mockResolvedValue(null)
    httpGet.mockReset()
  })

  it('is read as a whole', async () => {
    respond({ [url]: first('/a/komplett'), [whole]: `<html><body>${body('Alle Seiten')}</body></html>` })
    expect((await fetchArticleContent(url)).html).toContain('Alle Seiten')
  })

  it('shows the first page if the rest does not come', async () => {
    respond({ [url]: first('/a/komplett') })
    expect((await fetchArticleContent(url)).html).toContain('Seite eins')
  })

  it('never leaves the site, and keeps a saved page as it is', async () => {
    respond({ [url]: first('https://other.example/a') })
    expect((await fetchArticleContent(url)).html).toContain('Seite eins')
    expect(httpGet).toHaveBeenCalledTimes(1)
    await fetchArticleContent(url, '', { page: first('/a/komplett') })
    expect(httpGet).toHaveBeenCalledTimes(1)
  })
})
