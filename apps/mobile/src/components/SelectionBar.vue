<!-- What to do with the words somebody has selected in the article. -->
<template>
  <!-- Pressing a button must not end the selection. -->
  <div
    class="pointer-events-auto flex h-12 items-center rounded-full border bg-raised px-1 shadow-lg"
    role="toolbar"
    :aria-label="$t('highlight.selection')"
    @pointerdown.prevent
  >
    <button
      v-for="action in actions"
      :key="action.id"
      type="button"
      class="flex h-10 items-center gap-2 rounded-full px-3.5 text-[0.9375rem] font-semibold hover:bg-ink/6 active:bg-ink/10"
      @click="$emit(action.id)"
    >
      <AppIcon :name="action.icon" class="text-xl" />
      {{ $t(action.label) }}
    </button>
  </div>
</template>

<script>
export default {
  name: 'SelectionBar',

  emits: ['highlight', 'note', 'copy'],

  created() {
    this.actions = [
      { id: 'highlight', icon: 'highlight', label: 'highlight.add' },
      { id: 'note', icon: 'note', label: 'highlight.note' },
      { id: 'copy', icon: 'copy', label: 'highlight.copy' },
    ]
  },
}
</script>
