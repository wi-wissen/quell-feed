<!-- A label and what is typed below it. A password can be shown, but never stays that way. -->
<template>
  <label class="block py-2.5">
    <span class="text-sm font-medium">{{ label }}</span>
    <span class="relative mt-1.5 block">
      <component
        :is="lines ? 'textarea' : 'input'"
        v-bind="{
          autocapitalize: 'off',
          autocorrect: 'off',
          spellcheck: lines ? undefined : false,
          ...$attrs,
        }"
        :type="lines ? undefined : isRevealed ? 'text' : type"
        :rows="lines || undefined"
        :value="modelValue"
        :class="[
          'block w-full rounded-xl border border-transparent bg-surface px-4 placeholder:text-muted/70 focus:border-accent focus:bg-page focus:outline-none',
          lines ? 'resize-y py-3' : 'h-12',
          type === 'password' && 'pr-13',
        ]"
        @input="$emit('update:modelValue', $event.target.value)"
      />
      <IconButton
        v-if="type === 'password'"
        class="absolute top-0.5 right-1 text-muted"
        :icon="isRevealed ? 'eye-off' : 'eye'"
        :label="$t(isRevealed ? 'common.hideSecret' : 'common.showSecret')"
        :aria-pressed="isRevealed"
        @click.prevent="isRevealed = !isRevealed"
      />
    </span>
  </label>
</template>

<script>
import IconButton from './IconButton.vue'

export default {
  name: 'FormField',

  components: { IconButton },

  // Everything else (placeholder, name, autocomplete …) belongs to the field.
  inheritAttrs: false,

  props: {
    label: { type: String, required: true },
    modelValue: { type: String, default: '' },
    type: { type: String, default: 'text' },
    // More than one line: how many to begin with.
    lines: { type: Number, default: 0 },
  },

  emits: ['update:modelValue'],

  data() {
    return { isRevealed: false }
  },
}
</script>
