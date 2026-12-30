import { toRaw } from 'vue'
import { showToast } from './ui.js'

/**
 * Archiving and deleting make a card vanish the moment it is tapped, so a slip of the thumb
 * needs a way home right there.
 */
async function doWithUndo(store, t, article, act, text) {
  const before = { ...toRaw(article) }
  await act()
  showToast(t(text), {
    timeout: 5000,
    action: { label: t('common.undo'), run: () => store.restoreArticle(before) },
  })
}

export function toggleArchive(store, t, article) {
  const { id, isArchived } = article
  return doWithUndo(
    store,
    t,
    article,
    () => (isArchived ? store.unarchiveArticle(id) : store.archiveArticle(id)),
    isArchived ? 'archive.restored' : 'archive.archived',
  )
}

/** Off the list. A link is gone then, an article from a feed is still in its feed. */
export function deleteArticle(store, t, article) {
  return doWithUndo(store, t, article, () => store.toggleSave(article.id), 'article.deleted')
}
