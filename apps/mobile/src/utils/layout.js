import { reactive } from 'vue'

/** From here on the tabs are a sidebar and the settings two columns. The same as `wide:` in app.css. */
export const WIDE_FROM = 960

const query = globalThis.matchMedia?.(`(min-width: ${WIDE_FROM}px)`)

/** For what a wide window places differently. Looks belong into the classes. */
export const layout = reactive({ wide: Boolean(query?.matches) })

query?.addEventListener?.('change', event => {
  layout.wide = event.matches
})
