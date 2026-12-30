<template>
  <button
    type="button"
    :class="[
      'grid size-11 flex-none place-items-center rounded-full disabled:opacity-40',
      filled
        ? 'bg-fill text-on-fill transition-opacity hover:opacity-85 active:opacity-70'
        : 'transition-colors hover:bg-ink/6 active:bg-ink/10',
    ]"
    :title="label"
  >
    <slot><AppIcon :name="icon" :label="label" /></slot>
  </button>
</template>

<script>
export default {
  name: 'IconButton',

  props: {
    icon: { type: String, default: '' },
    label: { type: String, required: true },
    filled: { type: Boolean, default: false },
  },
}
</script>
