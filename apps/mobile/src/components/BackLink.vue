<template>
  <f7-link back :class="['nav-icon-link', toSettings && 'back-to-settings']">
    <AppIcon :name="material ? 'arrow-left' : 'chevron-left'" :label="$t('common.back')" />
  </f7-link>
</template>

<script>
import { isMaterial } from '../utils/platform.js'

export default {
  name: 'BackLink',

  props: {
    // Beside the list of settings, in a wide window, the way back is not needed. See app.css.
    toSettings: { type: Boolean, default: false },
  },

  data() {
    return { material: isMaterial() }
  },
}
</script>
