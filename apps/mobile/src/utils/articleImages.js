// The pictures of an article. Readability looks for text and drops many figures on the way:
// what hides in a <noscript>, what a script would load later, what stands between two
// sections. An article often cannot be understood without them. So they are made plain
// before the text is extracted, and whatever is missing afterwards goes back to its place.

const MARK = 'data-q-id'
const VIDEO = 'data-q-video'

// Wide enough for a sharp picture on a phone and for the column on a big screen.
const PREFERRED_WIDTH = 1200

const LAZY_ATTRIBUTES = ['data-src', 'data-lazy-src', 'data-original', 'data-original-src', 'data-hi-res-src']
const LAZY_SRCSETS = ['data-srcset', 'data-lazy-srcset', 'srcset']

const TRACKER =
  /(^|\.)(met\.vgwort\.de|vgwort\.de|doubleclick\.net)$|\/(piwik|matomo)\.php|facebook\.com\/tr\b/i

// Names of boxes that stand inside an article without belonging to it.
const FOREIGN_BOX =
  /(^|[\s_-])(ads?(?!-free)|advert\w*|anzeige|author\w*|autor\w*|avatar\w*|byline|comments?|kommentare?|related\w*|recommend\w*|teaser\w*|newsletter\w*|promo\w*|sponsor\w*|spenden?|share|sharing|social\w*|swiper\w*|breadcrumbs?|logo|emoji|icon|yarpp\w*|paywall)(?=$|[\s_-])/i

const TEXT_BLOCKS = 'p, h1, h2, h3, h4, h5, h6, li, blockquote, pre, table, dl'

/**
 * Turns every way of embedding a picture into a plain <img> with one absolute address.
 *
 * What a site does in a way of its own comes from its domain config: `caption` selects texts
 * that are captions without saying so, `images` maps the selector of a box to the address of
 * its picture, with `{name}` for an attribute of the box.
 */
export function prepareImages(doc, baseUrl, { caption, images = {} } = {}) {
  // <a-img src>, <amp-img src> and the like: only the site's own script could show them.
  doc.querySelectorAll('*').forEach(el => {
    if (/-img$/.test(el.localName)) replaceWithImage(doc, el)
    else if (/-iframe$/.test(el.localName)) replaceWithFrame(doc, el)
    else if (el.localName.includes('-') && !el.closest('svg, math')) renameCustomElement(doc, el)
  })

  Object.entries(images).forEach(([selector, template]) => {
    doc.querySelectorAll(selector).forEach(box => {
      const image = box.querySelector('img') || box.appendChild(doc.createElement('img'))
      image.setAttribute(
        'src',
        template.replace(/\{([\w-]+)\}/g, (_, name) => box.getAttribute(name) || ''),
      )
    })
  })
  if (caption) doc.querySelectorAll(caption).forEach(el => rename(doc, el, 'figcaption'))

  doc.querySelectorAll('noscript').forEach(unwrapNoscript)

  doc.querySelectorAll('picture').forEach(picture => {
    const image = picture.querySelector('img') || picture.appendChild(doc.createElement('img'))
    if (!addressOf(image, baseUrl)) {
      const source = Array.from(picture.querySelectorAll('source')).find(el => addressOf(el, baseUrl))
      if (source) image.setAttribute('src', addressOf(source, baseUrl))
    }
    picture.replaceWith(image)
  })

  doc.querySelectorAll('img').forEach(image => {
    const address = addressOf(image, baseUrl)
    if (!address || isTracker(image, address)) return image.remove()
    image.setAttribute('src', address)
    ;[...LAZY_ATTRIBUTES, ...LAZY_SRCSETS, 'sizes', 'loading'].forEach(name => image.removeAttribute(name))
  })

  doc.querySelectorAll('iframe[src], iframe[data-src]').forEach(frame => replaceEmbed(doc, frame, baseUrl))
  doc.querySelectorAll('figcaption').forEach(el => el.closest('figure') || completeFigure(doc, el))
}

/** A picture and its caption that share a box, but no <figure>. */
function completeFigure(doc, caption) {
  let box = caption.parentElement
  while (box && box !== doc.body && !box.querySelector('img')) box = box.parentElement
  const images = box?.querySelectorAll('img') || []
  if (images.length !== 1 || images[0].closest('figure')) return
  const figure = doc.createElement('figure')
  images[0].replaceWith(figure)
  figure.append(images[0], caption)
}

function rename(doc, el, name) {
  const renamed = doc.createElement(name)
  renamed.append(...el.childNodes)
  el.replaceWith(renamed)
  return renamed
}

/** <a-iframe src>: a frame that waits for a yes to contents from elsewhere. */
function replaceWithFrame(doc, el) {
  const frame = doc.createElement('iframe')
  for (const name of ['src', 'data-src', 'title']) {
    if (el.hasAttribute(name)) frame.setAttribute(name, el.getAttribute(name))
  }
  el.replaceWith(frame)
}

/** <app-teaser class="big"> means nothing to anyone else: <div class="app-teaser big"> does. */
function renameCustomElement(doc, el) {
  const isInText = el.closest('p, h1, h2, h3, h4, h5, h6, a, span, li')
  const renamed = rename(doc, el, isInText ? 'span' : 'div')
  for (const { name, value } of Array.from(el.attributes)) {
    if (/^(id|style|hidden|aria-hidden|data-[\w-]+)$/.test(name)) renamed.setAttribute(name, value)
  }
  renamed.className = `${el.localName} ${el.getAttribute('class') || ''}`.trim()
}

/** The same picture twice, cut or sized for another screen: one is enough, the larger one. */
export function dropRepeatedImages(root) {
  const seen = new Map()
  root.querySelectorAll('img').forEach(image => {
    const src = image.getAttribute('src') || ''
    const key = pictureKey(src)
    const first = seen.get(key)
    if (!first) return seen.set(key, image)
    // The caption decides which place is the right one.
    const hasCaption = el => Boolean(el.closest('figure')?.querySelector('figcaption'))
    const [kept, dropped] = hasCaption(image) && !hasCaption(first) ? [image, first] : [first, image]
    if (sizeIn(dropped.getAttribute('src')) > sizeIn(kept.getAttribute('src'))) {
      kept.setAttribute('src', dropped.getAttribute('src'))
    }
    seen.set(key, kept)
    dropped.remove()
  })
}

const SIZES = /(?<=[/_-])(?:w\d{2,4}|\d{2,4}w|\d{2,4}x\d{2,4})(?=[/_.-]|$)/g
const UUID = /[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}/gi

/** What stays the same in the addresses of one picture in several sizes. */
function pictureKey(src) {
  const ids = src.match(UUID)
  if (ids) return ids.join()
  const [path, query = ''] = src.split('?')
  const params = query.split('&').filter(param => !/^(w|h|q|width|height|quality|format|dpr)=/.test(param))
  return `${path.replace(SIZES, '')}?${params.join('&')}`
}

function sizeIn(src) {
  return Math.max(0, ...(src.match(SIZES) || []).map(size => Number.parseInt(size.replace('w', ''), 10)))
}

/**
 * Text that stands in a <div> without a paragraph around it, with line breaks in between:
 * makes paragraphs of it, so that pictures and highlights find their place.
 */
export function wrapLooseText(doc) {
  doc.body.querySelectorAll('div, section, article').forEach(box => {
    const isText = node => node.nodeType === 3 && node.data.trim().length > 80
    if (!Array.from(box.childNodes).some(isText)) return
    let paragraph = null
    let breaks = 0
    for (const node of Array.from(box.childNodes)) {
      const isBreak = node.nodeName === 'BR'
      const isBlank = node.nodeType === 8 || (node.nodeType === 3 && !node.data.trim())
      if (isBreak) breaks++
      else if (!isBlank) {
        if (breaks > 1) paragraph = null
        breaks = 0
      }
      if (node.nodeType !== 3 && !isBreak && !isBlank && !isInline(node)) {
        paragraph = null
      } else if (paragraph) {
        paragraph.append(node)
      } else if (!isBlank && !isBreak) {
        paragraph = doc.createElement('p')
        node.replaceWith(paragraph)
        paragraph.append(node)
      }
    }
  })
}

const INLINE = 'a, abbr, b, cite, code, em, i, mark, q, s, small, span, strong, sub, sup, time, u'

function isInline(node) {
  return node.matches?.(INLINE) && !node.querySelector('p, div, img, figure, ul, ol, table, h1, h2, h3, h4')
}

/** Numbers all elements in reading order, so that they can be found again in the extract. */
export function markElements(doc) {
  doc.body.querySelectorAll('*').forEach((el, index) => el.setAttribute(MARK, index))
}

/** Puts the pictures back that stand between the extracted paragraphs, or open the article. */
export function restoreImages(doc, html) {
  const extract = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html')
  const kept = Array.from(extract.body.querySelectorAll(TEXT_BLOCKS))
    .filter(el => el.hasAttribute(MARK) && el.textContent.trim())
    .map(el => ({ el, id: idOf(el) }))
    .sort((a, b) => a.id - b.id)

  if (kept.length) {
    const present = new Set([
      ...Array.from(extract.images, image => image.getAttribute('src')),
      ...Array.from(extract.links, link => link.href),
    ])
    const inPage = kept.map(({ id }) => doc.querySelector(`[${MARK}="${id}"]`)).filter(Boolean)
    const scope = commonAncestor(inPage)
    const firstId = kept[0].id
    const lastId = kept[kept.length - 1].id

    const missing = picturesIn(scope).filter(
      el => idOf(el) > firstId && idOf(el) < lastId && !isForeign(el, scope) && !shows(el, present),
    )
    const lead = present.has(firstImageBefore(extract, kept[0].el)) ? null : leadPicture(inPage[0], present)

    // From the end to the start: several pictures after the same paragraph keep their order.
    missing.reverse().forEach(el => {
      const before = kept.findLast(({ id }) => id < idOf(el))
      outermostBlock(before.el).after(extract.importNode(el, true))
    })
    if (lead) extract.body.prepend(extract.importNode(lead, true))
  }

  extract.querySelectorAll(`[${MARK}], [${VIDEO}]`).forEach(el => {
    el.removeAttribute(MARK)
    el.removeAttribute(VIDEO)
  })
  return extract.body.innerHTML
}

function replaceWithImage(doc, el) {
  const image = doc.createElement('img')
  for (const { name, value } of Array.from(el.attributes)) {
    if (['src', 'srcset', 'alt', 'width', 'height', 'class', ...LAZY_ATTRIBUTES].includes(name)) {
      image.setAttribute(name, value)
    }
  }
  el.replaceWith(image)
}

/** The content for browsers without scripts is the picture or video itself; next to it is a stand-in. */
function unwrapNoscript(node) {
  // A parser with scripting switched on keeps the content as text.
  if (!node.firstElementChild && node.textContent.includes('<img')) {
    const inner = new DOMParser().parseFromString(node.textContent, 'text/html')
    node.replaceChildren(
      ...Array.from(inner.body.childNodes, child => node.ownerDocument.importNode(child, true)),
    )
  }
  if (!node.querySelector('img, iframe')) return node.remove()

  const siblings = node.querySelector('img') ? [node.previousElementSibling, node.nextElementSibling] : []
  for (const sibling of siblings) {
    const standIn = sibling?.matches('img') ? sibling : null
    if (standIn) standIn.remove()
  }
  node.replaceWith(...Array.from(node.childNodes))
}

function addressOf(el, baseUrl) {
  const candidates = [
    ...LAZY_SRCSETS.map(name => bestOfSrcset(el.getAttribute(name))),
    ...LAZY_ATTRIBUTES.map(name => el.getAttribute(name)),
    el.getAttribute('src'),
  ]
  for (const candidate of candidates) {
    const value = candidate?.trim()
    if (!value || /^(data|blob):/i.test(value)) continue
    try {
      const url = new URL(value, baseUrl)
      if (/^https?:$/.test(url.protocol)) return url.href
    } catch {
      // Not an address: the next attribute may have one.
    }
  }
  return ''
}

/** The smallest picture that is wide enough, otherwise the widest. */
function bestOfSrcset(srcset) {
  // A comma may be part of an address; the separator is one followed by white space,
  // or one that follows a width.
  const entries = Array.from(
    (srcset || '').matchAll(/(\S*[^\s,])(?:\s+([\d.]+)([wx]))?\s*(?:,|$)/g),
    ([, url, size, unit]) => ({ url, width: unit === 'w' ? Number(size) : Number(size || 1) * 600 }),
  ).sort((a, b) => a.width - b.width)
  return (entries.find(({ width }) => width >= PREFERRED_WIDTH) || entries[entries.length - 1])?.url
}

function isTracker(image, address) {
  const { hostname, href } = new URL(address)
  const size = Math.max(declaredSize(image, 'width'), declaredSize(image, 'height'))
  return TRACKER.test(hostname) || TRACKER.test(href) || (size > 0 && size <= 2)
}

function declaredSize(image, name) {
  return Number.parseInt(image.getAttribute(name), 10) || 0
}

/** Charts come as a picture, videos as a link: nothing of theirs runs in the reading view. */
function replaceEmbed(doc, frame, baseUrl) {
  let url
  try {
    url = new URL(frame.getAttribute('src') || frame.getAttribute('data-src'), baseUrl)
  } catch {
    return
  }
  const title = frame.getAttribute('title') || ''

  const chart = url.hostname === 'datawrapper.dwcdn.net' && /^\/(\w+)/.exec(url.pathname)?.[1]
  if (chart) {
    const figure = doc.createElement('figure')
    const image = figure.appendChild(doc.createElement('img'))
    image.setAttribute('src', `https://datawrapper.dwcdn.net/${chart}/full.png`)
    image.setAttribute('alt', title)
    frame.replaceWith(figure)
    return
  }

  const video = videoPageOf(url)
  if (video) {
    const figure = frame.closest('figure')
    const caption = figure?.querySelector('figcaption')?.textContent.replace(/\s+/g, ' ').trim()
    const isNamed = title && !/^(youtube|vimeo)?[\s-]*(video)?[\s-]*(player)?$/i.test(title)
    const paragraph = doc.createElement('p')
    paragraph.setAttribute(VIDEO, '')
    const link = paragraph.appendChild(doc.createElement('a'))
    link.href = video.href
    link.textContent = `▶ ${(isNamed && title) || caption || video.site}`
    // Without its video a figure is an empty box, and its caption is the link now.
    ;(figure && !figure.querySelector('img') ? figure : frame).replaceWith(paragraph)
  }
}

/** The page where a video that is shown in a frame can be watched, or null. */
function videoPageOf({ hostname, pathname }) {
  const [, youtube] =
    (/(^|\.)youtube(-nocookie)?\.com$/.test(hostname) && /^\/embed\/([\w-]{11})/.exec(pathname)) || []
  if (youtube) return { site: 'YouTube', href: `https://www.youtube.com/watch?v=${youtube}` }
  const [, vimeo] = (hostname === 'player.vimeo.com' && /^\/video\/(\d+)/.exec(pathname)) || []
  if (vimeo) return { site: 'Vimeo', href: `https://vimeo.com/${vimeo}` }
  const [, ccc] = (hostname === 'media.ccc.de' && /^\/v\/([\w.-]+)/.exec(pathname)) || []
  if (ccc) return { site: 'media.ccc.de', href: `https://media.ccc.de/v/${ccc}` }
  return null
}

/** Figures with a picture, pictures outside of figures and links to videos, in reading order. */
function picturesIn(scope) {
  return Array.from(scope.querySelectorAll(`figure, img, [${VIDEO}]`)).filter(
    el =>
      el.hasAttribute(VIDEO) ||
      (el.localName === 'figure'
        ? el.querySelector('img') && !el.parentElement.closest('figure')
        : !el.closest('figure')),
  )
}

function isForeign(el, scope) {
  if (el.hasAttribute(VIDEO)) return isInForeignBox(el, scope)
  const image = el.localName === 'img' ? el : el.querySelector('img')
  const width = declaredSize(image, 'width')
  if (width > 0 && width < 100) return true
  if (FOREIGN_BOX.test(namesOf(image))) return true

  // A picture that leads to another page is a teaser; one that leads to itself in large is not.
  const link = image.closest('a[href]')
  if (link && !el.querySelector('figcaption') && !/\.(jpe?g|png|webp|gif|svg|avif)$/i.test(link.pathname))
    return true
  return isInForeignBox(el, scope)
}

function isInForeignBox(el, scope) {
  for (let box = el; box && box !== scope; box = box.parentElement) {
    if (/^(aside|nav|footer|form)$/.test(box.localName) || FOREIGN_BOX.test(namesOf(box))) return true
  }
  return false
}

function namesOf(el) {
  return `${el.getAttribute('class') || ''} ${el.id}`
}

function shows(el, present) {
  if (el.hasAttribute(VIDEO)) return present.has(el.querySelector('a').href)
  const images = el.localName === 'img' ? [el] : Array.from(el.querySelectorAll('img'))
  return images.some(image => present.has(image.getAttribute('src')))
}

/** The picture closest above the first paragraph, in the same article. */
function leadPicture(firstBlock, present) {
  const scope = firstBlock?.closest('article') || firstBlock?.closest('main')
  if (!scope) return null
  return (
    picturesIn(scope)
      .filter(el => idOf(el) < idOf(firstBlock) && !isForeign(el, scope) && !shows(el, present))
      .pop() || null
  )
}

function firstImageBefore(extract, block) {
  const image = extract.querySelector('img')
  const isBefore = image && image.compareDocumentPosition(block) & 4 // DOCUMENT_POSITION_FOLLOWING
  return isBefore ? image.getAttribute('src') : null
}

/** A picture goes after a whole list or quotation, never into the middle of it. */
function outermostBlock(el) {
  let block = el
  for (let up = el.parentElement; up && up.localName !== 'body'; up = up.parentElement) {
    if (up.matches('ul, ol, dl, blockquote, table, figure, p, pre')) block = up
  }
  return block
}

function commonAncestor(elements) {
  let ancestor = elements[0].parentElement
  while (ancestor.parentElement && !elements.every(el => ancestor.contains(el)))
    ancestor = ancestor.parentElement
  return ancestor
}

function idOf(el) {
  return Number(el.getAttribute(MARK))
}
