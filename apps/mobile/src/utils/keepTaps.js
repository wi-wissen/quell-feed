/**
 * A sync works on the articles as they were when it began. Whoever kept tapping in the
 * meantime must not find that undone by its result.
 *
 * @param {object[]} before shallow copies of the articles, made when the sync began
 * @param {object[]} now what the store holds by now
 * @param {object[]} synced what the sync made of `before`
 */
export function keepTaps(before, now, synced) {
  const beforeById = new Map(before.map(article => [article.id, article]))
  const nowById = new Map(now.map(article => [article.id, article]))
  const syncedUrls = new Set(synced.map(({ url }) => url))

  const added = now.filter(({ id, url }) => !beforeById.has(id) && !syncedUrls.has(url))
  const kept = synced
    .filter(({ id }) => !beforeById.has(id) || nowById.has(id))
    .map(article => {
      const old = beforeById.get(article.id)
      const current = nowById.get(article.id)
      if (!old || !current) return article
      const tapped = Object.entries(current).filter(([key, value]) => value !== old[key])
      return tapped.length ? { ...article, ...Object.fromEntries(tapped) } : article
    })
  return [...added, ...kept]
}
