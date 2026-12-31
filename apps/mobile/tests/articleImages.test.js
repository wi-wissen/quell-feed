import { describe, expect, it } from 'vitest'
import {
  dropRepeatedImages,
  markElements,
  prepareImages,
  restoreImages,
  wrapLooseText,
} from '../src/utils/articleImages.js'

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

  it('finds a video that waits for a yes, and names it after its caption', () => {
    const doc = parse(
      '<a-opt-in><noscript><figure class="video">' +
        '<a-iframe src="//www.youtube-nocookie.com/embed/H6s0ZOWN-wE" title="YouTube video player"></a-iframe>' +
        '<figcaption> Ein <br>Gespräch </figcaption></figure></noscript></a-opt-in>',
    )
    prepareImages(doc, PAGE)
    const link = doc.querySelector('p > a')
    expect(link.href).toBe('https://www.youtube.com/watch?v=H6s0ZOWN-wE')
    expect(link.textContent).toBe('▶ Ein Gespräch')
    expect(doc.querySelector('figure, iframe')).toBeNull()
  })

  it('knows the pages of other video sites, and leaves unknown frames alone', () => {
    const doc = parse(
      '<iframe src="https://player.vimeo.com/video/123?h=1"></iframe>' +
        '<iframe src="https://media.ccc.de/v/40c3-1-talk/oembed"></iframe><iframe src="https://ads.example/x"></iframe>',
    )
    prepareImages(doc, PAGE)
    expect(Array.from(doc.querySelectorAll('a'), a => a.href)).toEqual([
      'https://vimeo.com/123',
      'https://media.ccc.de/v/40c3-1-talk',
    ])
  })
})

describe('restoreImages', () => {
  it('puts a video back that the extractor took for a stand-in', () => {
    const doc = parse(
      '<main><p>Eins</p><div><iframe src="https://www.youtube.com/embed/0LQxEQe0yho"></iframe></div><p>Zwei</p></main>',
    )
    prepareImages(doc, PAGE)
    markElements(doc)
    const [one, , two] = doc.querySelectorAll('p')
    const html = restoreImages(doc, one.outerHTML + two.outerHTML)
    expect(html).toBe(
      '<p>Eins</p><p><a href="https://www.youtube.com/watch?v=0LQxEQe0yho">▶ YouTube</a></p><p>Zwei</p>',
    )
    expect(restoreImages(doc, html)).toBe(html)
  })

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

describe('what a domain config adds', () => {
  it('builds the address from an attribute and turns a text into a caption', () => {
    const doc = parse('<div class="pic" data-id="7"><img src="data:x"></div><div class="meta">Ein Berg</div>')
    prepareImages(doc, PAGE, {
      images: { '.pic': 'https://img.example.com/{data-id}.webp' },
      caption: '.meta',
    })
    const figure = doc.querySelector('figure')
    expect(figure.querySelector('img').getAttribute('src')).toBe('https://img.example.com/7.webp')
    expect(figure.querySelector('figcaption').textContent).toBe('Ein Berg')
  })
})

describe('custom elements', () => {
  it('become plain ones that keep their name as a class', () => {
    const doc = parse('<app-box class="big"><p>A <x-word>b</x-word></p></app-box>')
    prepareImages(doc, PAGE)
    expect(doc.body.innerHTML).toBe('<div class="app-box big"><p>A <span class="x-word">b</span></p></div>')
  })
})

describe('dropRepeatedImages', () => {
  const left = html => {
    const doc = parse(html)
    dropRepeatedImages(doc.body)
    return Array.from(doc.images, image => image.getAttribute('src'))
  }
  const id = '8683ea7f-1f43-4bdf-b0cb-c275cb99f137'

  it('keeps the larger version of the same picture', () => {
    expect(left(`<img src="/${id}_w488_r1.jpg"><img src="/${id}_w1296_r1.webp">`)).toEqual([
      `/${id}_w1296_r1.webp`,
    ])
    expect(left('<img src="/a-300x200.jpg"><img src="/a-900x600.jpg?width=9">')).toEqual([
      '/a-900x600.jpg?width=9',
    ])
  })

  it('keeps the place that has the caption', () => {
    const doc = parse('<img src="/a.jpg"><figure><img src="/a.jpg"><figcaption>Text</figcaption></figure>')
    dropRepeatedImages(doc.body)
    expect(doc.querySelectorAll('img')).toHaveLength(1)
    expect(doc.querySelector('figure img')).not.toBeNull()
  })

  it('leaves different pictures alone, even if a part of the address is the same', () => {
    const other = id.replace('8683', '1111')
    const pictures = ['/a.jpg', '/b.jpg', '/get?id=1', '/get?id=2', `/${id}/${other}.png`, `/${id}/${id}.png`]
    expect(left(pictures.map(src => `<img src="${src}">`).join(''))).toEqual(pictures)
  })
})

describe('wrapLooseText', () => {
  it('makes paragraphs of text with line breaks and leaves the rest', () => {
    const long =
      'Ein Satz, der lang genug ist, um wirklich zum Text eines Artikels zu gehören, und nicht nur ein Knopf.'
    const doc = parse(`<div>${long} <b>Fett</b><br><br>${long}<h2>Titel</h2>${long}</div><div>Kurz</div>`)
    wrapLooseText(doc)
    expect(Array.from(doc.querySelectorAll('div:first-child > *'), el => el.localName)).toEqual([
      'p',
      'p',
      'h2',
      'p',
    ])
    expect(doc.querySelector('p').textContent.trim()).toBe(`${long} Fett`)
    expect(doc.body.lastElementChild.innerHTML).toBe('Kurz')
  })
})
