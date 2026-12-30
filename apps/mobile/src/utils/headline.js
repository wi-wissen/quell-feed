// The app shows an article's headline itself. Most pages have it in their text as well, often
// in other words than in their metadata: with a kicker in front, with the site's name behind.

/** Do two headlines say the same? One may have a few words more than the other. */
export function isSameHeadline(a, b) {
  const [short, long] = [wordsOf(a), wordsOf(b)].sort((x, y) => x.size - y.size)
  if (!short.size) return false
  if (short.size < 3) return short.size === long.size && [...short].every(word => long.has(word))
  const shared = [...short].filter(word => long.has(word)).length
  return shared / short.size >= 0.8
}

/**
 * Takes the headline off the top of an article: `{ headline, html }`, with '' if there is
 * none. The first h1 is one. A smaller heading or a plain line only counts if it says the
 * same as one of `titles`, because an article may just as well open with its first section.
 */
export function liftHeadline(html, titles) {
  const root = new DOMParser().parseFromString(`<body>${html || ''}</body>`, 'text/html').body
  let headline = ''
  let el
  while ((el = findHeadline(root, [...titles, headline]))) {
    headline ||= textOf(el)
    el.remove()
  }
  return { headline, html: headline ? root.innerHTML.trim() : html || '' }
}

/** "<span class="kicker">Neujahrskonzert</span><br>Kritik an ..." needs a colon to be one line. */
export function joinKicker(heading) {
  const kicker = heading.querySelector('[class*="kicker" i], [class*="overline" i], [class*="topline" i]')
  const text = kicker && textOf(kicker)
  if (!text || !textOf(heading).startsWith(text)) return
  const rest = textOf(heading).slice(text.length).trim()
  if (rest && !/[:.!?–-]$/.test(text) && !/^[:–-]/.test(rest)) kicker.textContent = `${text}: `
}

/** Looks no further than the first real paragraph: later on, the same words are just text. */
function findHeadline(root, titles) {
  for (const el of root.querySelectorAll('h1, h2, h3, p, div, span')) {
    const text = textOf(el)
    if (!text) continue
    if (el.localName === 'h1') return el
    const isHeading = /^h\d$/.test(el.localName)
    // A lead paragraph may use the headline's words, too, but it says much more.
    if (text.length < 250 && titles.some(title => matches(text, title, isHeading))) return el
    if (el.localName === 'p' && text.length > 120) return null
  }
  return null
}

function textOf(el) {
  return el.textContent.replace(/\s+/g, ' ').trim()
}

function matches(text, title, isHeading) {
  if (isHeading) return isSameHeadline(text, title)
  return wordsOf(text).size > 2 && normalize(text) === normalize(title)
}

function normalize(text) {
  return [
    ...String(text || '')
      .toLowerCase()
      .matchAll(/[\p{L}\p{N}]+/gu),
  ].join(' ')
}

function wordsOf(text) {
  return new Set(normalize(text).split(' ').filter(Boolean))
}
