<template>
  <div class="flex rounded-xl bg-ink/6 p-1" role="group" :aria-label="label">
    <button
      v-for="option in options"
      :key="option.value"
      type="button"
      :aria-pressed="modelValue === option.value"
      :aria-label="option.name"
      :style="option.style"
      :class="[
        'min-h-9 flex-1 rounded-lg px-3 text-[0.9375rem] whitespace-nowrap transition-colors',
        modelValue === option.value ? 'bg-page font-semibold text-ink shadow-sm' : 'text-muted',
      ]"
      @click="$emit('update:modelValue', option.value)"
    >
      {{ option.label }}
    </button>
  </div>
</template>

<script>
export default {
  name: 'SegmentedControl',

  props: {
    modelValue: { type: [String, Number], default: null },
    // `{ value, label, name, style }`; `name` for a screen reader, if the label is only a sign.
    options: { type: Array, required: true },
    label: { type: String, required: true },
  },

  emits: ['update:modelValue'],
}
</script>
