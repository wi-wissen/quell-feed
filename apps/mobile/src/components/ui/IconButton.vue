<template>
  <button
    type="button"
    class="grid size-11 flex-none place-items-center rounded-full transition-colors hover:bg-ink/6 active:bg-ink/10 disabled:opacity-40"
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
  },
}
</script>
