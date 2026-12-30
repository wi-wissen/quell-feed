<!-- One line with a switch at its end, or, with `name`, one of several to choose from. -->
<template>
  <div class="flex items-center gap-2">
    <label class="flex min-h-14 min-w-0 flex-1 cursor-pointer items-center gap-4 py-2.5">
      <span class="min-w-0 flex-1">
        <span class="block" :style="titleStyle">{{ title }}</span>
        <span v-if="text" class="mt-0.5 block text-sm text-pretty text-muted">{{ text }}</span>
      </span>
      <input
        :type="name ? 'radio' : 'checkbox'"
        :name="name || undefined"
        :role="name ? undefined : 'switch'"
        :checked="modelValue"
        class="peer sr-only"
        @change="$emit('update:modelValue', $event.target.checked)"
      />
      <AppIcon
        v-if="name"
        name="check"
        :class="['rounded-full text-accent peer-focus-visible:outline-2', !modelValue && 'opacity-0']"
      />
      <span
        v-else
        class="relative h-7 w-12 flex-none rounded-full bg-ink/20 transition-colors peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 after:absolute after:top-0.5 after:left-0.5 after:size-6 after:rounded-full after:bg-page after:shadow after:transition-transform peer-checked:after:translate-x-5"
        aria-hidden="true"
      ></span>
    </label>
    <!-- Beside the label: a button inside would be what the label presses. -->
    <slot></slot>
  </div>
</template>

<script>
export default {
  name: 'ChoiceRow',

  props: {
    title: { type: String, required: true },
    titleStyle: { type: Object, default: null },
    text: { type: String, default: '' },
    name: { type: String, default: '' },
    modelValue: { type: Boolean, default: false },
  },

  emits: ['update:modelValue'],
}
</script>
