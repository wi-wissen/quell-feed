import { describe, expect, it } from 'vitest'
import { markElements, prepareImages, restoreImages } from '../src/utils/articleImages.js'

const PAGE = 'https://example.com/news/post'

function parse(body) {
  return new DOMParser().parseFromString(`<body>${body}</body>`, 'text/html')
}

function sourcesAfterPreparing(body) {
  const doc = parse(body)
  prepareImages(doc, PAGE)
  return Array.from(doc.images, image => image.getAttribute('src'))
}

describe('prepareImages', () => {
  it('takes the picture out of <noscript> and drops its stand-in', () => {
    expect(
      sourcesAfterPreparing(
        '<figure><img src="data:image/svg+xml,x"><noscript><img src="/a.jpg"></noscript></figure>',
      ),
    ).toEqual(['https://example.com/a.jpg'])
  })

  it.each([
    ['lazy attribute', '<img src="data:image/gif;base64,R0" data-src="/a.jpg">'],
    ['own element', '<a-img src="/a.jpg" width="800"></a-img>'],
    ['picture without img address', '<picture><source srcset="/a.jpg 800w"><img alt=""></picture>'],
    ['relative address', '<img src="../a.jpg">'],
  ])('finds the address: %s', (_, html) => {
    expect(sourcesAfterPreparing(html)).toEqual(['https://example.com/a.jpg'])
  })

  it('picks the smallest version that is wide enough', () => {
    expect(
      sourcesAfterPreparing('<img src="/s.jpg" srcset="/s.jpg 300w, /m,q=80.jpg 1300w, /l.jpg 4000w">'),
    ).toEqual(['https://example.com/m,q=80.jpg'])
  })

  it('drops tracking pixels', () => {
    expect(
      sourcesAfterPreparing(
        '<img src="https://vg07.met.vgwort.de/na/1"><img src="/x.gif" width="1" height="1">',
      ),
    ).toEqual([])
  })

  it('shows a chart as a picture and a video as a link', () => {
    const doc = parse(
      '<iframe src="https://datawrapper.dwcdn.net/AbC12/3/" title="Preise"></iframe>' +
        '<iframe src="https://www.youtube-nocookie.com/embed/0LQxEQe0yho" title="Folge 5"></iframe>',
    )
    prepareImages(doc, PAGE)
    expect(doc.querySelector('figure img').getAttribute('src')).toBe(
      'https://datawrapper.dwcdn.net/AbC12/full.png',
    )
    expect(doc.querySelector('a').textContent).toBe('▶ Folge 5')
    expect(doc.querySelector('iframe')).toBeNull()
  })
})

describe('restoreImages', () => {
  /** Extracts only the paragraphs, as the worst extractor would. */
  function restore(body) {
    const doc = parse(body)
    prepareImages(doc, PAGE)
    markElements(doc)
    const text = Array.from(doc.querySelectorAll('.text'), el => el.outerHTML).join('')
    return parse(restoreImages(doc, text)).body
  }
  const order = body =>
    Array.from(body.querySelectorAll('.text, img'), el => el.getAttribute('src') || el.textContent)

  it('puts figures back between their paragraphs, with captions and in order', () => {
    const body = restore(`<article><p class="text">Eins</p>
      <div><figure><img src="/a.jpg"><figcaption>Bild A</figcaption></figure></div>
      <div><figure><img src="/b.jpg"></figure></div>
      <p class="text">Zwei</p></article>`)
    expect(order(body)).toEqual(['Eins', 'https://example.com/a.jpg', 'https://example.com/b.jpg', 'Zwei'])
    expect(body.querySelector('figcaption').textContent).toBe('Bild A')
  })

  it('brings the opening picture along, but none of an author', () => {
    const body = restore(`<article><header><figure><img src="/lead.jpg"></figure>
      <div class="author-box"><img src="/me.jpg"></div></header>
      <p class="text">Eins</p><p class="text">Zwei</p></article>`)
    expect(order(body)).toEqual(['https://example.com/lead.jpg', 'Eins', 'Zwei'])
  })

  it('leaves out what belongs to other articles', () => {
    const body = restore(`<article><p class="text">Eins</p>
      <aside><img src="/aside.jpg"></aside><div class="related-posts"><img src="/related.jpg"></div>
      <a href="/other"><img src="/teaser.jpg"></a><p class="text">Zwei</p></article>`)
    expect(order(body)).toEqual(['Eins', 'Zwei'])
  })

  it('does not show a picture twice', () => {
    const body = restore(`<article><p class="text">Eins</p>
      <p class="text">Zwei <img src="/a.jpg"></p><figure><img src="/a.jpg"></figure><p class="text">Drei</p></article>`)
    expect(body.querySelectorAll('img')).toHaveLength(1)
  })
})
