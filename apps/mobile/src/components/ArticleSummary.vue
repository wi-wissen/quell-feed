<!--
  One button in the middle of a line under the headline. Asked for a summary, the line opens
  into a frame and the text appears in it; the button stays where it was and closes it again.
-->
<template>
  <section :class="['summary', isOpen && 'summary--open']" :aria-busy="busy">
    <button type="button" class="summary__pill" :aria-expanded="isEmpty ? undefined : isOpen" @click="onPill">
      <AppIcon name="sparkles" />
      {{ label }}
      <AppIcon v-if="!isEmpty && !busy" name="chevron-down" class="summary__chevron" />
    </button>

    <div v-if="isOpen" class="summary__body">
      <div v-if="!text" class="summary__waiting" aria-hidden="true"><i></i><i></i><i></i></div>
      <!-- The reader's own typeface: a summary is something to read, not part of the controls. -->
      <div v-else class="summary__text" aria-live="polite" :style="textStyle">
        <p>{{ parts.lead }}</p>
        <ul v-if="parts.points.length">
          <li v-for="(point, index) in parts.points" :key="index">{{ point }}</li>
        </ul>
      </div>

      <footer class="summary__foot">
        <button v-if="busy" type="button" class="summary__stop" @click="$emit('stop')">
          {{ $t('common.cancel') }}
        </button>
        <template v-else>
          <small>{{ $t('article.summaryNote') }}</small>
          <button
            type="button"
            class="summary__tool"
            :title="$t('article.summaryCopy')"
            @click="$emit('copy')"
          >
            <AppIcon name="copy" :label="$t('article.summaryCopy')" />
          </button>
          <button
            type="button"
            class="summary__tool"
            :title="$t('article.summaryAgain')"
            @click="$emit('start')"
          >
            <AppIcon name="refresh" :label="$t('article.summaryAgain')" />
          </button>
        </template>
      </footer>
    </div>
  </section>
</template>

<script>
import { summaryParts } from '@quell-feed/core/summary.js'

export default {
  name: 'ArticleSummary',

  props: {
    text: { type: String, default: '' },
    busy: { type: Boolean, default: false },
    textStyle: { type: Object, default: null },
  },

  emits: ['start', 'stop', 'copy'],

  data() {
    return { open: true }
  },

  computed: {
    isEmpty() {
      return !this.text && !this.busy
    },
    isOpen() {
      return !this.isEmpty && this.open
    },
    label() {
      if (this.busy) return this.$t('article.summarizing')
      return this.$t(this.isEmpty ? 'article.summarize' : 'article.summary')
    },
    parts() {
      return summaryParts(this.text)
    },
  },

  methods: {
    onPill() {
      if (!this.isEmpty) this.open = !this.open
      else {
        this.open = true
        this.$emit('start')
      }
    },
  },
}
</script>

<style>
.summary {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  font-family: system-ui, sans-serif;
}

/* The line the button sits on. */
.summary::before {
  content: '';
  position: absolute;
  top: 20px;
  right: 0;
  left: 0;
  border-top: 1px solid var(--q-border);
}

.summary--open::before {
  content: none;
}

.summary button {
  width: auto;
  margin: 0;
  border: 0;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.summary button:focus-visible {
  outline: 2px solid var(--q-accent);
  outline-offset: 2px;
}

.summary .summary__pill {
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 40px;
  padding: 0 18px 0 14px;
  border-radius: 20px;
  background: var(--q-surface);
  /* Space between the line and the button. */
  box-shadow: 0 0 0 8px var(--q-bg);
  font-size: 0.9375rem;
  font-weight: 600;
}

.summary__pill .app-icon:first-child {
  color: var(--q-accent);
  font-size: 1.25rem;
}

.summary__pill .summary__chevron {
  margin-right: -4px;
  color: var(--q-text-muted);
  font-size: 1.1rem;
  transition: transform 160ms ease;
}

.summary--open .summary__chevron {
  transform: rotate(180deg);
}

.summary__body {
  box-sizing: border-box;
  width: 100%;
  margin-top: -20px;
  padding: 38px 20px 8px;
  border: 1px solid var(--q-border);
  border-radius: 20px;
}

.summary__text {
  line-height: 1.5;
}

.summary__text p {
  margin: 0;
  font-weight: 600;
  text-wrap: pretty;
}

.summary__text ul {
  list-style: disc;
  display: grid;
  gap: 8px;
  margin: 12px 0 0;
  padding: 0 0 0 1.15em;
}

.summary__text li::marker {
  color: var(--q-accent);
}

.summary__foot {
  display: flex;
  align-items: center;
  min-height: 44px;
  margin: 6px -10px 0 0;
}

.summary__foot small {
  margin-right: auto;
  color: var(--q-text-muted);
  font-size: 0.8125rem;
}

.summary .summary__tool {
  display: grid;
  flex: none;
  place-items: center;
  width: 40px;
  height: 40px;
  padding: 0;
  border-radius: 20px;
  background: none;
  color: var(--q-text-muted);
}

.summary .summary__tool:hover {
  background: var(--q-surface);
}

.summary__tool .app-icon {
  font-size: 1.2rem;
}

.summary .summary__stop {
  margin: 0 auto;
  padding: 8px 14px;
  background: none;
  color: var(--q-text-muted);
  font-size: 0.875rem;
}

/* Three grey lines where the text will be, so nothing jumps when it starts. */
.summary__waiting {
  display: grid;
  gap: 12px;
  padding: 4px 0 6px;
}

.summary__waiting i {
  height: 11px;
  border-radius: 6px;
  background: color-mix(in srgb, var(--q-text) 11%, transparent);
  animation: summary-wait 1.3s ease-in-out infinite alternate;
}

.summary__waiting i:nth-child(2) {
  width: 92%;
  animation-delay: 0.15s;
}

.summary__waiting i:nth-child(3) {
  width: 64%;
  animation-delay: 0.3s;
}

@keyframes summary-wait {
  to {
    opacity: 0.35;
  }
}
</style>
