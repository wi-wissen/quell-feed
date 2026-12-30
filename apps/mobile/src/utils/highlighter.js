// Marks passages in the article's document and reads what somebody has selected there. What a
// highlight consists of is described in core/highlights.js.

const BLOCKS = 'p,li,h1,h2,h3,h4,h5,h6,blockquote,pre,figcaption,td,th,dt,dd,div,section,article,main'
const MARK = 'mark[data-highlight]'

export const HIGHLIGHT_CSS = `
  ${MARK} {
    border-radius: 2px;
    background: color-mix(in srgb, #ffc21a 42%, transparent);
    color: inherit;
    cursor: pointer;
    box-decoration-break: clone;
    -webkit-box-decoration-break: clone;
  }
`

const bodyOf = doc => doc.querySelector('.article-body') || doc.body

/**
 * The text of the article as one line, every gap a single space, and for each character where
 * it stands in the document. Between two paragraphs there is a gap, too, though in the
 * document there may be none.
 */
function readText(doc) {
  const walker = doc.createTreeWalker(bodyOf(doc), 4 /* text */)
  let text = ''
  const places = []
  // Where a paragraph begins.
  const breaks = [0]
  let lastBlock = null
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const block = node.parentElement.closest(BLOCKS)
    if (block !== lastBlock && text && !text.endsWith(' ')) {
      text += ' '
      places.push(null)
    }
    if (block !== lastBlock) breaks.push(text.length)
    lastBlock = block
    for (let offset = 0; offset < node.length; offset++) {
      const isGap = /\s/.test(node.data[offset])
      if (isGap && (!text || text.endsWith(' '))) continue
      text += isGap ? ' ' : node.data[offset]
      places.push({ node, offset })
    }
  }
  return { text, places, breaks }
}

/** The sentence (or sentences) of its paragraph that a passage touches. */
function sentenceAround({ text, breaks }, start, end) {
  const from = breaks.findLast(at => at <= start)
  const paragraph = text.slice(from, breaks.find(at => at >= end) ?? text.length)
  if (!globalThis.Intl?.Segmenter) return paragraph.trim()
  return [...new Intl.Segmenter(undefined, { granularity: 'sentence' }).segment(paragraph)]
    .filter(({ index, segment }) => from + index < end && from + index + segment.length > start)
    .map(({ segment }) => segment)
    .join('')
    .trim()
}

function indexOfNth(text, part, position) {
  let index = text.indexOf(part)
  for (let n = 0; n < position && index >= 0; n++) index = text.indexOf(part, index + 1)
  return index
}

/** `{ text, position, sentence, rect }` of what is selected in the article, or null. */
export function readSelection(doc) {
  const selection = doc.getSelection()
  if (!selection?.rangeCount || selection.isCollapsed) return null
  const range = selection.getRangeAt(0)

  const article = readText(doc)
  const { text, places } = article
  const isInside = ({ node, offset }) =>
    range.intersectsNode(node) &&
    (node !== range.startContainer || offset >= range.startOffset) &&
    (node !== range.endContainer || offset < range.endOffset)
  let start = places.findIndex(place => place && isInside(place))
  let end = places.findLastIndex(place => place && isInside(place)) + 1
  while (start < end && text[start] === ' ') start++
  while (end > start && text[end - 1] === ' ') end--
  if (start < 0 || start >= end) return null

  const words = text.slice(start, end)
  let position = 0
  for (let at = text.indexOf(words); at >= 0 && at < start; at = text.indexOf(words, at + 1)) position++
  return {
    text: words,
    position,
    sentence: sentenceAround(article, start, end),
    rect: range.getBoundingClientRect(),
  }
}

function unmark(doc) {
  for (const mark of doc.querySelectorAll(MARK)) {
    const parent = mark.parentNode
    mark.replaceWith(...mark.childNodes)
    parent.normalize()
  }
}

/** Shows exactly these. A passage that is no longer in the text is left out. */
export function paintHighlights(doc, highlights) {
  unmark(doc)
  for (const { id, text: words, position } of highlights) {
    const { text, places } = readText(doc)
    let start = indexOfNth(text, words, position)
    // The page may have changed since; the first place with these words is the best guess.
    if (start < 0) start = text.indexOf(words)
    if (start < 0) continue

    // One mark per piece of text: a passage may reach over links and paragraphs.
    const pieces = new Map()
    for (const place of places.slice(start, start + words.length)) {
      if (!place) continue
      const piece = pieces.get(place.node)
      if (piece) piece.end = place.offset + 1
      else pieces.set(place.node, { start: place.offset, end: place.offset + 1 })
    }
    for (const [node, piece] of pieces) {
      const range = doc.createRange()
      range.setStart(node, piece.start)
      range.setEnd(node, piece.end)
      const mark = doc.createElement('mark')
      mark.dataset.highlight = id
      range.surroundContents(mark)
    }
  }
}

export function findMark(doc, id) {
  return doc.querySelector(`mark[data-highlight="${CSS.escape(id)}"]`)
}
