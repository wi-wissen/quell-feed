// A comma belongs to many newspaper addresses, but in a CSV export it ends the column.
const COLUMN_END = /,(?=https?:|\d{9,}(?:,|$)|(?:unread|archive)?$).*$/i
const BARE_ADDRESS = /^(?:[a-z0-9-]+\.)+[a-z]{2,}(?:[:/?#]\S*)?$/i

/**
 * Every web address in a pasted text, each one once: a plain list, one per line, but also a
 * mail, a Markdown list or the CSV another reading app exports. Addresses without `https://`
 * count only if the text has none with it, otherwise words from titles would slip in.
 */
export function extractLinks(text) {
  const words = String(text || '')
    // "a,https://b" are two.
    .replace(/,(?=https?:\/\/)/gi, '\n')
    .split(/[\s"'<>;|\\]+/)
  const full = words.map(word => word.match(/https?:\/\/.+/i)?.[0]).filter(Boolean)
  const found = full.length ? full : words.filter(word => BARE_ADDRESS.test(word))

  const links = new Set()
  for (const word of found) {
    // Punctuation of the text around it; a closing bracket only if none was opened.
    let link = word.replace(COLUMN_END, '').replace(/[.,!?:]+$/, '')
    if (!link.includes('(')) link = link.replace(/[)\]]+.*$/, '')
    try {
      links.add(new URL(/^https?:/i.test(link) ? link : `https://${link}`).href)
    } catch {
      // Looked like an address, but is none.
    }
  }
  return [...links]
}

/**
 * What two addresses of the same page have in common: without the part behind #, a slash at
 * the end or `www.`. For comparing only.
 */
export function urlKey(url) {
  const text = String(url ?? '').trim()
  try {
    const { protocol, hostname, port, pathname, search } = new URL(text)
    const host = hostname.toLowerCase().replace(/^www\./, '')
    return `${protocol}//${host}${port && `:${port}`}${pathname.replace(/\/+$/, '')}${search}`
  } catch {
    return text.toLowerCase()
  }
}
