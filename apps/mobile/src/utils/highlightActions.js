import { Clipboard } from '@capacitor/clipboard'
import { askForText, openMenu, showToast } from './ui.js'

export async function copyQuote(t, text) {
  try {
    await Clipboard.write({ string: text })
    showToast(t('article.copied'))
  } catch {
    showToast(t('article.copyFailed'))
  }
}

/** The text of a note, or null if somebody thought better of it. */
export function askForNote(t, { text, note = '' }) {
  return askForText({
    title: t('highlight.note'),
    text: text.length > 160 ? `${text.slice(0, 160)}…` : text,
    value: note,
    confirmLabel: t('common.save'),
  })
}

/** What can be done with a marked passage, in the article and in the list. */
export function openHighlightMenu(store, t, articleId, highlight, anchor) {
  openMenu({
    title: highlight.text,
    anchor,
    items: [
      {
        label: t(highlight.note ? 'highlight.editNote' : 'highlight.addNote'),
        icon: 'note',
        run: async () => {
          const note = await askForNote(t, highlight)
          if (note !== null) await store.updateHighlight(articleId, highlight.id, { note })
        },
      },
      { label: t('highlight.copy'), icon: 'copy', run: () => copyQuote(t, highlight.text) },
      null,
      {
        label: t('highlight.remove'),
        icon: 'trash',
        danger: true,
        run: async () => {
          await store.updateHighlight(articleId, highlight.id, { isDeleted: true })
          showToast(t('highlight.removed'), {
            timeout: 5000,
            action: {
              label: t('common.undo'),
              run: () => store.updateHighlight(articleId, highlight.id, { isDeleted: false }),
            },
          })
        },
      },
    ],
  })
}
