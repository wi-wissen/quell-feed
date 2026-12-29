import { createApp } from 'vue'

import App from './App.vue'
import { installUi } from './components/ui/index.js'
import { i18n } from './i18n/index.js'
import { router } from './router.js'
import { pinia, store } from './store/index.js'
import './css/app.css'

const app = createApp(App)

app.use(i18n)
app.use(pinia)
app.use(router)
installUi(app)

// Pinia's own way would be mapState/mapActions per component; `$store` keeps every
// template and method unchanged and is the same store instance Pinia DevTools shows.
app.config.globalProperties.$store = store

app.mount('#app')
