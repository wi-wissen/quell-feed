<!-- Belongs together, says a heading and some space. No box around it. -->
<template>
  <section class="mt-8 first:mt-3">
    <h2 v-if="title" class="mb-1 text-sm font-semibold text-muted">{{ title }}</h2>
    <slot></slot>
    <div v-if="hint || $slots.hint" class="mt-2 grid gap-2 text-sm text-muted">
      <slot name="hint">
        <p>{{ hint }}</p>
      </slot>
    </div>
  </section>
</template>

<script>
export default {
  name: 'SettingsGroup',

  props: {
    title: { type: String, default: '' },
    hint: { type: String, default: '' },
  },
}
</script>
