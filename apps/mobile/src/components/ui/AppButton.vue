<template>
  <button
    :type="type"
    :class="[
      'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-5 py-2 text-[0.9375rem] font-semibold transition-opacity active:opacity-70 disabled:opacity-40',
      LOOKS[look],
    ]"
  >
    <AppSpinner v-if="busy" />
    <slot v-else></slot>
  </button>
</template>

<script>
import AppSpinner from './AppSpinner.vue'

const LOOKS = {
  fill: 'bg-fill text-on-fill',
  soft: 'bg-surface text-ink',
  plain: 'text-accent',
  danger: 'text-danger',
}

export default {
  name: 'AppButton',

  components: { AppSpinner },

  props: {
    // One `fill` per page: what most people came for.
    look: { type: String, default: 'soft' },
    type: { type: String, default: 'button' },
    busy: { type: Boolean, default: false },
  },

  created() {
    this.LOOKS = LOOKS
  },
}
</script>
