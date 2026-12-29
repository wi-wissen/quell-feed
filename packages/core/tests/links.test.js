import { describe, expect, it } from 'vitest'
import { extractLinks } from '../src/links.js'

describe('extractLinks', () => {
  it('reads one address per line, each once', () => {
    expect(extractLinks('https://a.example/1\n\n  https://b.example/2 \nhttps://a.example/1')).toEqual([
      'https://a.example/1',
      'https://b.example/2',
    ])
  })

  it('takes an address without https, but not the words around real ones', () => {
    expect(extractLinks('blog.example/post')).toEqual(['https://blog.example/post'])
    expect(extractLinks('Node.js explained https://a.example/node')).toEqual(['https://a.example/node'])
    expect(extractLinks('just words')).toEqual([])
  })

  it('reads the CSV of Pocket', () => {
    const csv = `title,url,time_added,tags,status
A story,https://a.example/story,1520000000,,unread
"Two, three",https://b.example/x,1520000001,news|tech,archive`
    expect(extractLinks(csv)).toEqual(['https://a.example/story', 'https://b.example/x'])
  })

  it('keeps commas and brackets that belong to the address', () => {
    expect(extractLinks('https://faz.example/a-1,2.html')).toEqual(['https://faz.example/a-1,2.html'])
    expect(extractLinks('https://en.example/wiki/Moor_(landscape)')).toEqual([
      'https://en.example/wiki/Moor_(landscape)',
    ])
    expect(extractLinks('- [Moor](https://a.example/moor), read it.')).toEqual(['https://a.example/moor'])
    expect(extractLinks('https://a.example/1,https://b.example/2')).toHaveLength(2)
  })
})
