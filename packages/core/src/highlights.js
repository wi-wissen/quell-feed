// Passages somebody marked in an article, some with a note. They live in the article as
//
//   { id, text, position, note, createdAt, updatedAt }
//
// `position` counts how many times the same words stand further up in the text. That is enough
// to find a passage again, also on another device whose copy of the page looks different.
//
// Deleted ones stay as `{ id, isDeleted, updatedAt }`, or the next sync would bring them back.

const toText = value => (typeof value === 'string' ? value : '')
const timeOf = highlight => Date.parse(highlight.updatedAt) || 0

/** The ones there are to see, in the order they were made. */
export function getHighlights(article) {
  return (article?.highlights || []).filter(highlight => !highlight.isDeleted)
}

/** From a sync file, so nothing in it can be relied on. */
export function parseHighlights(raw) {
  if (!Array.isArray(raw)) return undefined
  return raw
    .filter(item => item && typeof item.id === 'string' && Date.parse(item.updatedAt))
    .filter(item => item.isDeleted || toText(item.text))
    .map(({ id, text, position, note, createdAt, updatedAt, isDeleted }) =>
      isDeleted
        ? { id, isDeleted: true, updatedAt }
        : {
            id,
            text,
            position: Number.isInteger(position) ? position : 0,
            note: toText(note),
            createdAt: Date.parse(createdAt) ? createdAt : updatedAt,
            updatedAt,
          },
    )
}

/** Each passage on its own: the later change wins, and at the same time the deletion. */
export function mergeHighlights(local, remote) {
  const merged = new Map()
  for (const highlight of [...(local || []), ...(remote || [])]) {
    const other = merged.get(highlight.id)
    const isNewer =
      !other ||
      timeOf(highlight) > timeOf(other) ||
      (timeOf(highlight) === timeOf(other) && highlight.isDeleted)
    if (isNewer) merged.set(highlight.id, highlight)
  }
  const order = highlight => `${highlight.createdAt || ''} ${highlight.id}`
  return [...merged.values()].sort((a, b) => (order(a) < order(b) ? -1 : 1))
}

/** For comparing two devices: equal if and only if there is nothing to carry over. */
export function highlightsKey(article) {
  return JSON.stringify(
    mergeHighlights(article.highlights).map(({ id, updatedAt, isDeleted }) => [
      id,
      updatedAt,
      Boolean(isDeleted),
    ]),
  )
}
