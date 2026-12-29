import { createApp, h } from 'vue'
import { installUi } from '../../src/components/ui/index.js'
import { router } from '../../src/router.js'

/** Mounts a component the way main.js does. `$t` echoes the key: `[[list.open]]`. */
export function mountInApp(component, { props = {}, store = {} } = {}) {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = createApp({ render: () => h(component, props) })
  app.use(router)
  installUi(app)
  app.config.globalProperties.$store = store
  app.config.globalProperties.$t = key => `[[${key}]]`
  app.mount(host)
  return host
}
