<!-- The translation of a selected word or passage. -->
<template>
  <AppDialog :open="Boolean(passage)" :label="$t('highlight.translation')" :anchor="anchor" @close="close">
    <div class="p-5" aria-live="polite">
      <!-- The word stands out in its sentence; a passage speaks for itself. -->
      <p class="is-readable text-sm text-pretty text-muted">
        {{ parts[0] }}<strong class="font-semibold text-ink">{{ parts[1] }}</strong
        >{{ parts[2] }}
      </p>
      <hr class="my-4" />
      <AppSpinner v-if="!result && !error" class="text-2xl" />
      <p v-else-if="error" class="text-muted">{{ error }}</p>
      <template v-else>
        <p :class="['is-readable text-pretty', result.sentence && 'text-xl font-semibold']">
          {{ result.text }}
        </p>
        <p v-if="result.sentence" class="is-readable mt-2 text-pretty">{{ result.sentence }}</p>
      </template>
    </div>
  </AppDialog>
</template>

<script>
import { translatePassage } from '@quell-feed/core/ai.js'
import { aiErrorKey } from '../utils/aiErrors.js'

export default {
  name: 'PassageTranslation',

  props: {
    // `{ text, sentence }`, or null for closed.
    passage: { type: Object, default: null },
    anchor: { type: Object, default: null },
  },

  emits: ['close'],

  data() {
    // What is shown stays while the dialog fades out.
    return { shown: { text: '', sentence: '' }, result: null, error: '' }
  },

  computed: {
    parts() {
      const { text, sentence } = this.shown
      const word = text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      // The whole word: "die" also stands in "diese".
      const at = sentence.search(new RegExp(`(?<![\\p{L}\\p{N}])${word}(?![\\p{L}\\p{N}])`, 'u'))
      if (/\s/.test(text) || at < 0) return [text, '', '']
      return [sentence.slice(0, at), text, sentence.slice(at + text.length)]
    },
  },

  watch: {
    async passage(passage) {
      this.request?.abort()
      if (!passage) return
      this.shown = passage
      this.result = null
      this.error = ''
      const request = (this.request = new AbortController())
      try {
        const { settings, aiSettings } = this.$store
        const result = await translatePassage(passage, aiSettings, {
          targetLanguage: settings.language,
          signal: request.signal,
        })
        if (!request.signal.aborted) this.result = result
      } catch (err) {
        if (request.signal.aborted) return
        console.error('[PassageTranslation] failed:', err.message)
        this.error = this.$t(aiErrorKey(err))
      }
    },
  },

  beforeUnmount() {
    this.request?.abort()
  },

  methods: {
    close() {
      this.$emit('close')
    },
  },
}
</script>
