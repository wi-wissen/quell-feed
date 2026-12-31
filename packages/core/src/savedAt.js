// When an article was put on the reading list. That is what the list is sorted by; when the
// article was published may be years earlier.

const timeOf = iso => Date.parse(iso || '') || 0

/**
 * Articles saved before the app kept `savedAt` were touched last no earlier than they were
 * saved, so that is the closest guess.
 */
export const guessSavedAt = article => article.savedAt || article.updatedAt || article.publishedAt || null

/** A sorted copy. The one saved last comes first; of those saved together, the one published last. */
export function sortByTimeSaved(articles) {
  return articles
    .map(article => ({
      article,
      saved: timeOf(guessSavedAt(article)),
      published: timeOf(article.publishedAt),
    }))
    .sort((a, b) => b.saved - a.saved || b.published - a.published)
    .map(({ article }) => article)
}
