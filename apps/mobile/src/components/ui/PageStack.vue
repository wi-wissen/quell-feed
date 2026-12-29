<!-- Shows the page of the current address, on a phone sliding in the direction of the way. -->
<template>
  <RouterView v-slot="{ Component, route }">
    <Transition :name="motion">
      <KeepAlive :include="keep">
        <component :is="Component" :key="keyOf(route)" />
      </KeepAlive>
    </Transition>
  </RouterView>
</template>

<script>
import { layout } from '../../utils/layout.js'

export default {
  name: 'PageStack',

  props: {
    // Names of the pages that stay as they were left: position, search, chosen feed.
    keep: { type: Array, default: () => [] },
    keyOf: { type: Function, default: route => route.path },
  },

  data() {
    return { motion: '' }
  },

  created() {
    this.stopWatching = this.$router.afterEach((to, from) => {
      const steps = (to.meta.depth ?? 0) - (from.meta.depth ?? 0)
      this.motion = layout.wide || !steps || !from.matched.length ? 'none' : steps > 0 ? 'push' : 'pop'
    })
  },

  beforeUnmount() {
    this.stopWatching()
  },
}
</script>
