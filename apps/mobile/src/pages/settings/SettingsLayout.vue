<!-- In a wide window the topics stay on the left, and what is behind one opens beside them. -->
<template>
  <div class="absolute inset-0 flex">
    <div v-if="layout.wide" class="relative w-88 flex-none border-r"><SettingsPage /></div>
    <div class="relative flex-1"><PageStack /></div>
  </div>
</template>

<script>
import PageStack from '../../components/ui/PageStack.vue'
import SettingsPage from './SettingsPage.vue'
import { layout } from '../../utils/layout.js'

export default {
  name: 'SettingsLayout',

  components: { PageStack, SettingsPage },

  data() {
    return { layout }
  },

  watch: {
    // The window grew while the topics were the whole page: the first one opens.
    'layout.wide'(isWide) {
      if (isWide && this.$route.path === '/settings') this.$router.replace('/settings/appearance')
    },
  },
}
</script>
