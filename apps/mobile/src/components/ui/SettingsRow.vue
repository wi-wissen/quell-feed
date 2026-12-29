<!-- One line of a settings page: leads somewhere (`to`), does something (@click) or says something. -->
<template>
  <component
    :is="tag"
    :to="to || undefined"
    :type="tag === 'button' ? 'button' : undefined"
    :class="[
      'flex min-h-14 w-full items-center gap-4 py-2.5 text-left',
      tag !== 'div' && '-mx-3 box-content rounded-xl px-3 hover:bg-ink/4 active:bg-ink/8',
      danger && 'text-danger',
    ]"
    :active-class="to && isNav ? 'bg-surface' : ''"
  >
    <AppIcon v-if="icon" :name="icon" :class="iconClass || (danger ? '' : 'text-muted')" />
    <span class="min-w-0 flex-1">
      <span class="block" :style="titleStyle">{{ title }}</span>
      <span v-if="text" class="mt-0.5 block text-sm text-pretty text-muted [overflow-wrap:anywhere]">{{
        text
      }}</span>
    </span>
    <span v-if="value" class="max-w-1/2 truncate text-muted">{{ value }}</span>
    <slot></slot>
    <AppIcon v-if="to && !isNav" name="chevron-right" class="text-lg text-muted/70" />
  </component>
</template>

<script>
export default {
  name: 'SettingsRow',

  props: {
    title: { type: String, required: true },
    titleStyle: { type: Object, default: null },
    text: { type: String, default: '' },
    value: { type: String, default: '' },
    icon: { type: String, default: '' },
    iconClass: { type: String, default: '' },
    to: { type: String, default: '' },
    danger: { type: Boolean, default: false },
    // Its page stands right beside it, in a wide window.
    isNav: { type: Boolean, default: false },
  },

  computed: {
    tag() {
      if (this.to) return 'RouterLink'
      return this.$attrs.onClick ? 'button' : 'div'
    },
  },
}
</script>
