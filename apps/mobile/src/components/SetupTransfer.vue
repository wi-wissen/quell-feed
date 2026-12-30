<!-- From the computer to the phone: only the app has a use for it, not the browser. -->
<template>
  <SettingsGroup v-if="isApp" :title="$t('settings.transfer.title')" :hint="$t('settings.transfer.hint')">
    <SettingsRow icon="qrcode" :title="$t('settings.transfer.scan')" @click="ui.isScanning = true" />
  </SettingsGroup>
</template>

<script>
import { isExtension, isWebApp } from '../utils/target.js'
import { ui } from '../utils/ui.js'

export default {
  name: 'SetupTransfer',

  data() {
    return { ui, isApp: !isWebApp && !isExtension }
  },
}
</script>
