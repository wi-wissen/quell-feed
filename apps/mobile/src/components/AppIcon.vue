<template>
  <span
    class="app-icon"
    :role="label ? 'img' : undefined"
    :aria-label="label || undefined"
    :aria-hidden="label ? undefined : 'true'"
    v-html="svg"
  ></span>
</template>

<script>
import { getIconSvg } from '@quell-feed/core/icons.js'

/** One of the Tabler icons listed in icons.js. Its size is the text size: `text-lg` and so on. */
export default {
  name: 'AppIcon',

  props: {
    name: { type: String, required: true },
    label: { type: String, default: '' },
  },

  computed: {
    // v-html with a constant of our own bundle, never with foreign data.
    svg() {
      return getIconSvg(this.name)
    },
  },
}
</script>
