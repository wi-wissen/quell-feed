import { reactive } from 'vue'

/** From here on the tabs are a sidebar and the settings two columns. The same as `wide:` in app.css. */
export const WIDE_FROM = 960
/** From here on an article has enough room with its list beside it. */
export const SPLIT_FROM = 1200

const from = width => globalThis.matchMedia?.(`(min-width: ${width}px)`)
const queries = { wide: from(WIDE_FROM), split: from(SPLIT_FROM) }

/** For what a wide window places differently. Looks belong into the classes. */
export const layout = reactive({
  wide: Boolean(queries.wide?.matches),
  split: Boolean(queries.split?.matches),
  // The article has the window to itself, because someone wanted it so.
  listHidden: false,
  // The list is a column, with room for an article beside it (App.vue). The same as not `roomy:` in app.css.
  listBeside: false,
})

for (const [name, query] of Object.entries(queries)) {
  query?.addEventListener?.('change', event => {
    layout[name] = event.matches
  })
}
