import { describe, expect, it } from 'vitest'
import { paintHighlights, readSelection } from '../src/utils/highlighter.js'

function article(html) {
  document.body.innerHTML = `<main class="article-body">${html}</main>`
  return document
}

/** Selects from the first place of one text to the end of the other. */
function select(from, to = from) {
  const find = words => {
    const walker = document.createTreeWalker(document.body, 4)
    while (walker.nextNode()) {
      const at = walker.currentNode.data.indexOf(words)
      if (at >= 0) return [walker.currentNode, at]
    }
  }
  const range = document.createRange()
  range.setStart(...find(from))
  const [node, at] = find(to)
  range.setEnd(node, at + to.length)
  // jsdom has no layout.
  range.getBoundingClientRect = () => ({})
  const selection = document.getSelection()
  selection.removeAllRanges()
  selection.addRange(range)
}

const marked = () => [...document.querySelectorAll('mark')].map(mark => mark.textContent)

describe('marking a passage', () => {
  it('finds it again across a link and two paragraphs', () => {
    const html = '<p>Das Laken <a href="#">hängt\n  zwischen</a> Birken.</p><p>Seit Jahren.</p>'
    const doc = article(html)
    select('Laken', 'Seit')
    const { text, position } = readSelection(doc)
    expect(text).toBe('Laken hängt zwischen Birken. Seit')
    expect(position).toBe(0)

    paintHighlights(doc, [{ id: 'a', text, position }])
    expect(marked()).toEqual(['Laken ', 'hängt\n  zwischen', ' Birken.', 'Seit'])
    expect(document.querySelector('a').textContent).toBe('hängt\n  zwischen')
  })

  it('knows the sentence around a word, but not the paragraph before', () => {
    const doc = article('<h2>Ohne Punkt</h2><p>Erster Satz. Das <b>Laken</b> hängt. Dritter Satz.</p>')
    select('Laken')
    expect(readSelection(doc)).toMatchObject({ text: 'Laken', sentence: 'Das Laken hängt.' })
    select('Erster')
    expect(readSelection(doc).sentence).toBe('Erster Satz.')
  })

  it('tells the same words at two places apart', () => {
    const doc = article('<p>eins zwei eins</p><p id="b">und eins</p>')
    const range = document.createRange()
    const node = document.getElementById('b').firstChild
    range.setStart(node, 4)
    range.setEnd(node, 8)
    range.getBoundingClientRect = () => ({})
    doc.getSelection().removeAllRanges()
    doc.getSelection().addRange(range)
    expect(readSelection(doc)).toMatchObject({ text: 'eins', position: 2 })

    paintHighlights(doc, [{ id: 'a', text: 'eins', position: 2 }])
    expect(document.querySelector('mark').closest('p').id).toBe('b')
  })

  it('paints anew without leaving anything behind', () => {
    const doc = article('<p>Das Laken hängt.</p>')
    const before = doc.body.innerHTML
    paintHighlights(doc, [
      { id: 'a', text: 'Laken hängt', position: 0 },
      { id: 'b', text: 'hängt.', position: 0 },
    ])
    expect(marked().join('')).toContain('Laken')
    paintHighlights(doc, [])
    expect(doc.body.innerHTML).toBe(before)
    expect(doc.querySelector('p').childNodes).toHaveLength(1)
  })

  it('leaves out what is no longer there', () => {
    const doc = article('<p>Ganz anders.</p>')
    paintHighlights(doc, [{ id: 'a', text: 'Laken', position: 0 }])
    expect(marked()).toEqual([])
  })

  it('has nothing to say about an empty selection', () => {
    const doc = article('<p>eins <b> </b>zwei</p>')
    doc.getSelection().removeAllRanges()
    expect(readSelection(doc)).toBeNull()
  })
})
