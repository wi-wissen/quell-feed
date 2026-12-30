<!-- What to do with the words somebody has selected in the article. -->
<template>
  <!-- Pressing a button must not end the selection. -->
  <div
    class="pointer-events-auto flex items-center rounded-2xl border bg-raised p-1 shadow-lg wide:rounded-full"
    role="toolbar"
    :aria-label="$t('highlight.selection')"
    @pointerdown.prevent
  >
    <button
      v-for="action in actions"
      :key="action.id"
      type="button"
      class="flex min-w-20 flex-col items-center gap-1 rounded-xl px-2 py-1.5 text-xs font-semibold hover:bg-ink/6 active:bg-ink/10 wide:h-10 wide:min-w-0 wide:flex-row wide:gap-2 wide:rounded-full wide:px-3.5 wide:text-[0.9375rem]"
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

  props: {
    canTranslate: { type: Boolean, default: false },
  },

  emits: ['highlight', 'note', 'translate', 'copy'],

  computed: {
    actions() {
      return [
        { id: 'highlight', icon: 'highlight', label: 'highlight.add' },
        { id: 'note', icon: 'note', label: 'highlight.note' },
        this.canTranslate && { id: 'translate', icon: 'language', label: 'highlight.translate' },
        { id: 'copy', icon: 'copy', label: 'highlight.copy' },
      ].filter(Boolean)
    },
  },
}
</script>
