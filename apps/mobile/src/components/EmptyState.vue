<!-- Fills the page when there is nothing to list yet, or something is on its way. -->
<template>
  <div class="flex min-h-[55dvh] flex-col items-center justify-center gap-3 px-6 text-center">
    <slot v-if="!icon"></slot>
    <AppIcon v-else :name="icon" class="text-4xl text-muted/70" />
    <p class="max-w-sm text-pretty">{{ text }}</p>
    <p v-if="hint" class="max-w-sm text-sm text-pretty text-muted">{{ hint }}</p>
    <slot v-if="icon"></slot>
  </div>
</template>

<script>
export default {
  name: 'EmptyState',

  props: {
    text: { type: String, required: true },
    hint: { type: String, default: '' },
    icon: { type: String, default: '' },
  },
}
</script>
