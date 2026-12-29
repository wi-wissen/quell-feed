import { createApp } from 'vue'
import AppIcon from '../components/AppIcon.vue'
import { i18n } from '../i18n/index.js'
import PopupPanel from './PopupPanel.vue'
import './popup.css'

document.documentElement.lang = i18n.global.locale.value
createApp(PopupPanel).use(i18n).component('AppIcon', AppIcon).mount('#popup')
