<!--
  The top of a list: its name, the search, adding something. All in one line. On a phone the
  search field takes that line over while it is open.
-->
<template>
  <div
    class="mx-auto flex h-14 w-full max-w-3xl items-center gap-1 pr-3 pl-4 roomy:h-20 roomy:gap-2 roomy:px-5"
  >
    <h1
      v-if="isRoomy || !isSearching"
      class="mr-auto truncate text-xl font-bold tracking-tight roomy:text-3xl"
    >
      <button v-if="menu" type="button" class="flex h-11 items-center gap-1" @click="menu">
        {{ title }}
        <AppIcon name="chevron-down" class="mt-0.5 text-xl text-muted" />
      </button>
      <template v-else>{{ title }}</template>
    </h1>
    <label
      v-if="isRoomy || isSearching"
      class="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-full bg-surface px-4 roomy:max-w-64 focus-within:outline-2 focus-within:outline-accent"
    >
      <AppIcon name="search" class="text-xl text-muted" />
      <input
        ref="input"
        type="search"
        enterkeyhint="search"
        autocomplete="off"
        class="h-full min-w-0 flex-1 outline-none placeholder:text-muted"
        :value="query"
        :placeholder="placeholder"
        :aria-label="placeholder"
        @input="$emit('update:query', $event.target.value)"
        @keydown.enter="$event.target.blur()"
        @keydown.esc="closeSearch"
      />
    </label>
    <IconButton
      v-if="!isRoomy && !isSearching"
      icon="search"
      :label="$t('list.search')"
      @click="openSearch"
    />
    <IconButton
      v-if="isSearching && (query || !isRoomy)"
      icon="x"
      :label="$t('list.clearSearch')"
      @click="closeSearch"
    />
    <slot></slot>
    <RouterLink
      v-if="addPath"
      :to="addPath"
      class="ml-1 flex h-9 flex-none items-center gap-1.5 rounded-full bg-fill px-2 font-semibold text-on-fill transition-opacity hover:opacity-85 active:opacity-70 roomy:h-10 roomy:pr-4.5 roomy:pl-3"
      :title="$t('add.title')"
    >
      <AppIcon name="plus" class="text-xl" />
      <span class="sr-only text-[0.9375rem] roomy:not-sr-only">{{ $t('add.title') }}</span>
    </RouterLink>
  </div>
</template>

<script>
import { layout } from '../utils/layout.js'

export default {
  name: 'ListHead',

  props: {
    title: { type: String, required: true },
    query: { type: String, default: '' },
    placeholder: { type: String, required: true },
    addPath: { type: String, default: '' },
    // Opens the other lists; then the title is a button.
    menu: { type: Function, default: null },
  },

  emits: ['update:query'],

  data() {
    return { layout, isOpen: false }
  },

  computed: {
    isRoomy() {
      return this.layout.wide && !this.layout.listBeside
    },
    isSearching() {
      return this.isOpen || Boolean(this.query)
    },
  },

  methods: {
    async openSearch() {
      this.isOpen = true
      await this.$nextTick()
      this.$refs.input.focus()
    },
    /** With its text: a filter nobody sees would hide articles. */
    closeSearch() {
      this.isOpen = false
      this.$emit('update:query', '')
    },
  },
}
</script>
