import { Readability } from '@mozilla/readability'
import { httpGet } from './http.js'
import { getDomainConfig } from './domainConfig.js'
import { buildReadingThemeCss } from './theme.js'
import { sanitizeArticleHtml } from '@quell-feed/core/sanitize.js'
import { rememberDeclaredIcon } from '@quell-feed/core/favicon.js'
import { normalizeLanguageTag } from '@quell-feed/core/language.js'
import { readPageMetadata } from '@quell-feed/core/page.js'
import {
  dropRepeatedImages,
  markElements,
  prepareImages,
  restoreImages,
  wrapLooseText,
} from './articleImages.js'
import { joinKicker, liftHeadline } from './headline.js'

const MIN_EXTRACTED_TEXT_LENGTH = 100
/** The message of the error for a page that wants its cookie question answered first. */
export const CONSENT_REQUIRED = 'consent_required'
export const FEED_FALLBACK_MARKER_CLASS = 'feed-fallback-card'

const READING_CSS = `
  body {
    /* ch, not px: reading width is a line length in characters and therefore
       scales automatically with the chosen font and font size. */
    max-width: var(--q-reading-width, 65ch);
    margin: 0 auto;
    padding: 0.25rem 1.25rem 1rem;
    font-family: var(--q-reading-font, -apple-system, BlinkMacSystemFont, sans-serif);
    line-height: 1.7;
    color: var(--q-text, #1a1a1a);
    background: var(--q-bg, #ffffff);
    /* em, not px: reading size is a factor on the system font size. */
    font-size: var(--q-reading-font-size, 1em);
  }
  /* Headings used to inherit the body's 1.7 — fine for running text, but a heading
     that wraps (and at 115 % or more on a phone most do) fell apart into lines with
     a paragraph's worth of air between them. */
  h1, h2, h3, h4, h5, h6 { line-height: 1.25; text-wrap: balance; margin: 1.6em 0 0.6em; }
  img { max-width: 100%; border-radius: 8px; height: auto; display: block; }
  /* The headline above brings its own distance; a heading must not add a second one. */
  .article-body > :first-child, .article-body > :first-child :first-child { margin-top: 0; }
  /* Edge to edge on a phone; on a wide screen the column has room around it, and the
     picture gets its corners back. */
  .article-hero { margin: 0 -1.25rem 1.5rem; }
  .article-hero img {
    width: 100%;
    border-radius: 0;
    max-height: 320px;
    object-fit: cover;
  }
  @media (min-width: 46rem) {
    .article-hero { margin-inline: 0; }
    .article-hero img { border-radius: 14px; }
  }
  /* A big window: the opening picture is wider than the text, as in a newspaper. With the
     widest setting the text catches up, and both have the same edges. */
  @media (min-width: 45rem) {
    .article-hero, .article-lead {
      --wide: min(100vw - 2.5rem, var(--q-image-width, 94ch));
      width: var(--wide);
      max-width: none;
      margin-inline: calc(50% - var(--wide) / 2);
    }
    .article-hero img { max-height: 34rem; }
    .article-lead img { margin-inline: auto; }
    img.article-lead { width: auto; max-width: var(--wide); margin-inline: 50%; translate: -50%; }
  }
  figure { margin: 1.5rem 0; }
  figcaption p { margin: 0; }
  figcaption { font-size: 0.85em; color: var(--q-text-muted, #6b7280); text-align: center; margin-top: 0.4rem; }
  blockquote { border-left: 3px solid var(--q-accent, #1f4f8f); margin: 1.2rem 0; padding: 0.4rem 1rem; color: var(--q-text-muted, #6b7280); }
  pre, code { font-family: ui-monospace, monospace; background: var(--q-surface, #f3f4f6); border-radius: 4px; }
  pre { padding: 1rem; overflow-x: auto; }
  code { padding: 0.1em 0.3em; }
  table { width: 100%; border-collapse: collapse; }
  th, td { border: 1px solid var(--q-border, #e5e7eb); padding: 0.5rem; }
  a { color: var(--q-accent, #1f4f8f); }
  *[style*="position:fixed"], *[style*="position: fixed"],
  *[style*="position:sticky"], *[style*="position: sticky"] { position: static !important; }
  /* Streaming translation: paragraphs still waiting for their translation are dimmed;
     the ones already swapped in (.q-tx-fresh) read at full strength. Opacity sits on
     the CHILDREN, not the container — a child cannot out-opacity its parent. */
  .q-tx-rest > * { opacity: 0.45; }
  .q-tx-rest > .q-tx-fresh { opacity: 1; }
`

/**
 * Builds the reading view's complete `srcdoc` document.
 *
 * `options.reading` = `{ font, fontSize, width }` (all optional, see fonts.js).
 * `fontSize` is a *relative* factor (1 = 100%), not a px value; old px values
 * from persistence are migrated in fonts.js. `width` is a width id
 * (`narrow` | `normal` | `wide`) and is resolved into a `ch` value.
 *
 * On the CSP: `font-src 'self' data:` allows only our bundled fonts
 * (same-origin or inline, respectively). The original page's webfonts stay
 * blocked — that was the original intent of `font-src none`, which would,
 * however, also have blocked our own fonts. `script-src none` stays.
 */
export function buildIframeDoc(html, headerImageUrl = null, themeChoice = 'system', options = {}) {
  // The cover from the feed is almost always ALSO part of the extracted article —
  // usually under a different CDN URL, so an exact string match misses it and the
  // reader saw the same photo twice. Hence the second check: if the article opens
  // with an image of its own, the cover on top would be a duplication either way;
  // the cover is only added when the top is imageless. A domain config can overrule
  // both directions via `presentation.showFeedImage` (true forces, false forbids).
  const articleAlreadyShowsImage =
    (headerImageUrl && html.includes(headerImageUrl)) || articleLeadsWithImage(html)
  const showFeedImage = options.showFeedImage
  const shouldShowHeaderImage =
    headerImageUrl && (showFeedImage === true || (showFeedImage !== false && !articleAlreadyShowsImage))
  // The cover URL comes straight out of the feed XML and is NOT run through DOMPurify
  // like the article body. Unescaped, a `"` in it would let the feed write its own
  // markup into the reading view. Only http(s) URLs get in, and always escaped.
  const heroUrl = shouldShowHeaderImage ? safeImageUrl(headerImageUrl) : ''
  const header = heroUrl
    ? `<figure class="article-hero"><img src="${escapeHtml(heroUrl)}" alt=""></figure>`
    : ''
  const body = shouldShowHeaderImage ? html : markLeadImage(html)
  // The article text lives in its own container so the streaming translation can
  // address "top-level block n" without counting past the hero image.
  return `<!DOCTYPE html><html><head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta name="referrer" content="no-referrer">
    <meta http-equiv="Content-Security-Policy" content="${buildCsp()}">
    <style>${buildReadingThemeCss(themeChoice, options.reading)}${READING_CSS}</style>
  </head><body>${header}<main class="article-body">${body}</main></body></html>`
}

// How much article text may precede an image for it to still count as "the article
// opens with an image". Text, not raw HTML characters — attributes and markup would
// make the budget depend on how noisy the site's markup is. 500 characters is a lead
// paragraph or two: covers get pushed below an intro line or a byline on many sites,
// while a photo that only appears mid-article does not stop the hero on top.
const LEAD_IMAGE_TEXT_BUDGET = 500

/** Marks the picture an article opens with, so that it can be wider than the text. */
function markLeadImage(html) {
  if (!articleLeadsWithImage(html)) return html
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html')
  const image = doc.querySelector('img')
  ;(image.closest('figure') || image).classList.add('article-lead')
  return doc.body.innerHTML
}

/** Does the article show an image of its own before any real amount of text? */
export function articleLeadsWithImage(html) {
  if (!html || !html.includes('<img')) return false

  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html')
  // 0x1 | 0x4 = SHOW_ELEMENT | SHOW_TEXT — numeric, because the iframe builder also
  // runs under test environments where the NodeFilter global is not a given.
  const walker = doc.createTreeWalker(doc.body, 0x1 | 0x4)

  let textSeen = 0
  let node
  while ((node = walker.nextNode())) {
    if (node.nodeType === 1 && node.tagName === 'IMG') return true
    if (node.nodeType === 3) {
      textSeen += node.textContent.replace(/\s+/g, ' ').trim().length
      if (textSeen > LEAD_IMAGE_TEXT_BUDGET) return false
    }
  }
  return false
}

/**
 * The reading view is a `srcdoc` iframe, so its document URL is `about:srcdoc` — and
 * `'self'` cannot be resolved against that. A CSP of `font-src 'self'` therefore blocks
 * our OWN bundled fonts: the @font-face rule applies (the family changes) but the woff2
 * never loads, so the text silently falls back to the next font in the stack.
 *
 * Naming the origin explicitly fixes it while keeping the intent intact — the article's
 * own remote webfonts stay blocked, which is what `font-src` was here for.
 */
function buildCsp() {
  const origin = typeof window !== 'undefined' && window.location?.origin
  const fontSrc = origin && origin !== 'null' ? `${origin} data:` : `'self' data:`

  // Deny by default, then open exactly what an article needs: images from anywhere
  // (that is what articles are made of), our inline reading CSS and the `style`
  // attributes DOMPurify lets through, our own fonts. Everything else — frames,
  // objects, forms, fetches, media, the publisher's webfonts — stays shut.
  // CSP keywords MUST be quoted: an unquoted `none` is read as a host named "none".
  return [
    "default-src 'none'",
    'img-src https: http: data:',
    "style-src 'unsafe-inline'",
    `font-src ${fontSrc}`,
    "script-src 'none'",
    "frame-src 'none'",
    "object-src 'none'",
    "form-action 'none'",
    "base-uri 'none'",
  ].join('; ')
}

/** Only http(s) URLs may become the cover image — anything else is dropped. */
export function safeImageUrl(value) {
  try {
    const url = new URL(String(value))
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : ''
  } catch {
    return ''
  }
}

/**
 * `options.page`: the page's HTML, if someone has it already. The browser extension saves
 * what its user saw, which may be more than a fetch without their login would return.
 */
export async function fetchArticleContent(url, configBaseUrl = '', options = {}) {
  let doc = parsePage(options.page || (await fetchPage(url)), url)

  // The page just told us where its icon lives. Taking it now means the feed list never
  // has to fetch anything of its own to find one.
  rememberDeclaredIcon(url, doc)

  const domain = new URL(url).hostname.replace(/^www\./, '')
  const config = await getDomainConfig(domain, configBaseUrl, {
    forceRefresh: options.forceConfigRefresh,
  })

  const asks = config?.selectors?.consent
  if ((asks && doc.querySelector(asks)) || isConsentPage(doc)) throw new Error(CONSENT_REQUIRED)

  // A page someone has saved is what they saw; only a page we fetched may lead to more.
  if (!options.page) doc = (await fetchWholeArticle(doc, config?.selectors?.wholeArticle)) || doc

  const { title, description } = readPageMetadata(doc, url)
  doc.querySelectorAll('h1').forEach(joinKicker)
  const titles = [title, ...Array.from(doc.querySelectorAll('h1'), el => el.textContent)]
  prepareImages(doc, url, config?.selectors)
  removeClutter(doc, config?.selectors?.remove)
  wrapLooseText(doc)
  markElements(doc)

  const extracted =
    extractWithConfig(doc, config) || extractWithReadability(doc) || extractFallback(doc) || ''
  const article = tidy(
    sanitizeArticleHtml(restoreLead(doc, restoreImages(doc, extracted), description)),
    titles,
    url,
  )
  const finalHtml = shouldUseFeedItemFallback(article, options.feedFallback)
    ? buildFeedItemFallbackHtml(options.feedFallback)
    : article

  return {
    config,
    html: finalHtml,
    // What the page itself claims to be written in (<html lang>, or the old-school
    // meta header). '' means "the page didn't say" — never guessed here.
    language: normalizeLanguageTag(
      doc.documentElement.getAttribute('lang') ||
        doc.querySelector('meta[http-equiv="content-language" i]')?.getAttribute('content'),
    ),
  }
}

const CONSENT_WORDS =
  /cookie|zustimm|einwillig|consent|tracking|werbung|datenschutz|privacy|verarbeite|personalisier|\babo\b|pur-|nutzung|browser/i

/**
 * Some publishers show nothing but a question about cookies until it is answered. That
 * answer is the reader's: the page has to be opened once, see paywall.js. A page that shows
 * its article behind a cookie banner is none of these: the article is there to be read.
 */
function isConsentPage(doc) {
  if (doc.querySelector('article, meta[property="og:title"], meta[property="article:published_time"]')) {
    return false
  }
  const body = doc.body.cloneNode(true)
  body.querySelectorAll('script, style').forEach(el => el.remove())
  if (!/cookie|zustimm|einwillig|consent|pur-abo/i.test(body.textContent)) return false

  const plain = el =>
    el.textContent
      .replace(/\u00ad/g, '')
      .replace(/\s+/g, ' ')
      .trim()
  const ownParagraphs = Array.from(body.querySelectorAll('p'), plain).filter(
    text => text.length > 120 && !CONSENT_WORDS.test(text),
  )
  return plain(body).length < 6000 && ownParagraphs.length < 2
}

function parsePage(html, url) {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  // Relative addresses are meant relative to the page.
  const base = doc.createElement('base')
  base.href = url
  doc.head.prepend(base)
  return doc
}

/** Some articles are spread over several pages, with a link to all of it on one page. */
async function fetchWholeArticle(doc, selector) {
  const link = selector && doc.querySelector(selector)
  if (!link || new URL(link.href).origin !== new URL(doc.baseURI).origin) return null
  try {
    const whole = parsePage(await fetchPage(link.href), link.href)
    return isConsentPage(whole) ? null : whole
  } catch {
    return null // The first page is better than nothing.
  }
}

async function fetchPage(url) {
  const res = await httpGet(url)
  if (res.status !== 200) throw new Error(`HTTP ${res.status}`)
  return res.data
}

export async function fetchArticleHtml(url, configBaseUrl = '', options = {}) {
  const result = await fetchArticleContent(url, configBaseUrl, options)
  return result.html
}

// Boxes that ask for something instead of telling something. Each is only removed if it is
// small: on some sites the article itself sits in an element with such a name.
const CLUTTER = [
  'nav',
  'form',
  'dialog',
  '[hidden]',
  '[aria-hidden="true"]:not(img, svg)',
  '[class*="newsletter" i]',
  '[id*="newsletter" i]',
  '[class*="social-share" i]',
  '[class*="share-button" i]',
  '[class*="subscribe" i]',
  '[class*="ad-container" i]',
  '[class*="author-card" i]',
  '[class*="post-author" i]',
  '[class*="byline" i]',
  '[class*="comment-container" i]',
  '#comments',
  '[class*="related" i]',
  '[class*="recommend" i]',
  '[class*="breadcrumb" i]',
  '[class*="skiplink" i]',
  '[class*="skip-link" i]',
  // Only for screen readers: the names of buttons and boxes. In a headline it is punctuation.
  ':is(.sr-only, .is-sr-only, .visually-hidden, .u-visually-hidden, .screen-reader-text):not(h1 *, h2 *, h3 *)',
].join(', ')

const CLUTTER_MAX_SHARE = 0.2

function removeClutter(doc, configured = []) {
  configured.forEach(selector => doc.querySelectorAll(selector).forEach(el => el.remove()))
  doc.querySelectorAll('script, style, template').forEach(el => el.remove())
  doc.querySelectorAll('[style]').forEach(el => {
    if (/position\s*:\s*(fixed|sticky)/i.test(el.getAttribute('style'))) el.remove()
  })

  const limit = doc.body.textContent.length * CLUTTER_MAX_SHARE
  doc.body.querySelectorAll(CLUTTER).forEach(el => {
    const holdsArticle = el.matches('h1') || (el.localName !== 'nav' && el.querySelector('h1'))
    if (el.textContent.length < limit && !holdsArticle) el.remove()
  })
  // A link around a picture and a text of its own is a card for another article.
  doc.body.querySelectorAll('a').forEach(link => {
    const captionLength = link.querySelector('figcaption')?.textContent.length || 0
    if (link.querySelector('img') && link.textContent.trim().length > captionLength + 20) link.remove()
  })
}

function extractWithConfig(doc, config) {
  for (const selector of config?.selectors?.container || []) {
    const container = doc.querySelector(selector)
    if (container) return container.innerHTML
  }
  return null
}

function extractWithReadability(doc) {
  try {
    const clone = doc.cloneNode(true)
    const reader = new Readability(clone)
    const article = reader.parse()
    return article?.content || null
  } catch {
    return null
  }
}

function extractFallback(doc) {
  const el = doc.querySelector('article') || doc.querySelector('main') || doc.querySelector('body')
  return el?.innerHTML || ''
}

const LEAD_CLASS = /(^|[_-])(lead|standfirst|vorspann|subline|dek|intro)([_-]|$)/i

/** The sentences between headline and article. They often stand in the header, outside the text. */
function restoreLead(doc, html, description) {
  const text = squash(new DOMParser().parseFromString(html, 'text/html').body.textContent)
  const wanted = squash(description).slice(0, 80)
  const lead = Array.from(doc.querySelectorAll('p, h2, div')).find(el => {
    const own = squash(el.textContent)
    if (own.length < 40 || own.length > 700 || el.querySelector('p, h1, h2, img')) return false
    const isDescription = wanted.length >= 40 && own.startsWith(wanted)
    return (
      isDescription ||
      (el.closest('article') &&
        `${el.className} ${el.parentElement.childElementCount === 1 ? el.parentElement.className : ''}`
          .split(/\s+/)
          .some(name => LEAD_CLASS.test(name)))
    )
  })
  if (!lead || text.includes(squash(lead.textContent).slice(0, 60))) return html
  return `<p>${escapeHtml(lead.textContent.replace(/\s+/g, ' ').trim())}</p>${html}`
}

function shouldUseFeedItemFallback(html, feedFallback) {
  if (!feedFallback) return false
  if (!hasFeedFallbackContent(feedFallback)) return false
  return getTextContentLength(html) < MIN_EXTRACTED_TEXT_LENGTH
}

function hasFeedFallbackContent(feedFallback) {
  return Boolean(
    String(feedFallback.title || '').trim() ||
    String(feedFallback.description || '').trim() ||
    String(feedFallback.url || '').trim(),
  )
}

function getTextContentLength(html) {
  if (!html) return 0
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html')
  return (doc.body.textContent || '').replace(/\s+/g, ' ').trim().length
}

function buildFeedItemFallbackHtml(feedFallback) {
  const title = String(feedFallback?.title || '').trim()
  const description = String(feedFallback?.description || '').trim()
  const url = String(feedFallback?.url || '').trim()
  const paragraphs = description
    .split(/\n{2,}/)
    .map(part => part.trim())
    .filter(Boolean)
    .map(part => `<p>${escapeHtml(part)}</p>`)
    .join('')

  return `
    <article class="${FEED_FALLBACK_MARKER_CLASS}">
      ${title ? `<h1>${escapeHtml(title)}</h1>` : ''}
      ${paragraphs || '<p></p>'}
      ${url ? `<p><a href="${escapeHtml(url)}" target="_blank" rel="noreferrer">${escapeHtml(url)}</a></p>` : ''}
    </article>
  `.trim()
}

/** The last touches: the headline once and on top, no empty shells, links that work outside the page. */
function tidy(extracted, titles, url) {
  const { headline, html } = liftHeadline(extracted, titles)
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, 'text/html')
  const root = doc.body

  dropRepeatedImages(root)
  root.querySelectorAll('[style]').forEach(sanitizeInlineStyle)
  root.querySelectorAll('p').forEach(joinInitial)
  root.querySelectorAll('a[href]').forEach(link => {
    try {
      link.setAttribute('href', new URL(link.getAttribute('href'), url).href)
    } catch {
      link.removeAttribute('href')
    }
  })
  // Innermost first: a shell around an empty shell is empty, too.
  Array.from(root.querySelectorAll('p, div, span, figure, figcaption, li, ul, ol, h2, h3, h4, a, section'))
    .reverse()
    .forEach(el => {
      if (!el.textContent.trim() && !el.querySelector('img, hr, br, table')) el.remove()
    })
  // A line that divided the text from something that is gone now.
  while (root.lastElementChild?.matches('hr, br') && !root.lastChild.textContent.trim())
    root.lastElementChild.remove()

  return (headline ? `<h1>${escapeHtml(headline)}</h1>` : '') + root.innerHTML.trim()
}

/** A large first letter in an element of its own: "<span>G</span> ood" is one word. */
function joinInitial(paragraph) {
  const walker = paragraph.ownerDocument.createTreeWalker(paragraph, 0x4) // SHOW_TEXT
  const texts = []
  while (walker.nextNode() && texts.filter(node => node.data.trim()).length < 2)
    texts.push(walker.currentNode)

  const [initial, rest] = texts.filter(node => node.data.trim())
  // A, I and O are words of their own.
  if (!rest || !/^\s*[B-HJ-NP-ZÄÖÜ]\s*$/.test(initial.data) || !/^\s*\p{Ll}/u.test(rest.data)) return
  rest.data = initial.data.trim() + rest.data.trimStart()
  texts.filter(node => node !== rest).forEach(node => node.remove())
}

function sanitizeInlineStyle(element) {
  const style = element.getAttribute('style')
  if (!style) return

  const allowedProperties = new Set([
    'width',
    'height',
    'max-width',
    'max-height',
    'min-width',
    'min-height',
    'padding-bottom',
    'padding-top',
    'margin',
    'margin-top',
    'margin-bottom',
    'text-align',
    'aspect-ratio',
    'object-fit',
  ])

  const sanitized = style
    .split(';')
    .map(rule => rule.trim())
    .filter(Boolean)
    .map(rule => {
      const [property, ...valueParts] = rule.split(':')
      const normalizedProperty = property?.trim().toLowerCase()
      const value = valueParts.join(':').trim()
      if (!normalizedProperty || !value || !allowedProperties.has(normalizedProperty)) return null
      if (/expression|url\(|position|fixed|sticky/i.test(value)) return null
      return `${normalizedProperty}: ${value}`
    })
    .filter(Boolean)
    .join('; ')

  if (sanitized) {
    element.setAttribute('style', sanitized)
  } else {
    element.removeAttribute('style')
  }
}

/** Only the letters and digits: for comparing texts whatever their spaces and dashes. */
function squash(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '')
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}
