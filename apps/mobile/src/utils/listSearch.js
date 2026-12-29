/** Case-insensitive match over what a card shows: the title and the source. */
export function matchesQuery(article, sourceLabel, query) {
  const needle = String(query || '')
    .trim()
    .toLowerCase()
  if (!needle) return true
  return `${article.title || ''} ${sourceLabel || ''}`.toLowerCase().includes(needle)
}
