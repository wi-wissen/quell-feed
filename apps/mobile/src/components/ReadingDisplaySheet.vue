<template>
  <AppDialog :open="open" :label="$t('settings.appearance')" :anchor="anchor" @close="$emit('close')">
    <div class="grid gap-5 p-5">
      <div class="flex h-12 items-center rounded-xl bg-ink/6">
        <button
          type="button"
          class="h-full w-16 text-sm font-semibold disabled:opacity-30"
          :disabled="scaleIndex <= 0"
          :aria-label="$t('settings.fontSmaller')"
          @click="stepScale(-1)"
        >
          A
        </button>
        <div
          class="flex flex-1 justify-center gap-2"
          role="img"
          :aria-label="`${scales[scaleIndex]?.percent} %`"
        >
          <span
            v-for="(step, i) in scales"
            :key="step.value"
            :class="['size-1.5 rounded-full', i === scaleIndex ? 'scale-150 bg-accent' : 'bg-ink/25']"
          ></span>
        </div>
        <button
          type="button"
          class="h-full w-16 text-2xl font-semibold disabled:opacity-30"
          :disabled="scaleIndex >= scales.length - 1"
          :aria-label="$t('settings.fontLarger')"
          @click="stepScale(1)"
        >
          A
        </button>
      </div>

      <div class="grid grid-cols-5 gap-2">
        <button
          v-for="theme in themes"
          :key="theme.id"
          type="button"
          :aria-pressed="$store.settings.theme === theme.id"
          :aria-label="$t(`settings.themeOptions.${theme.id}`)"
          :title="$t(`settings.themeOptions.${theme.id}`)"
          :class="[
            'flex h-12 overflow-hidden rounded-xl border text-lg font-semibold',
            $store.settings.theme === theme.id && 'outline-2 outline-offset-2 outline-accent',
          ]"
          @click="$store.setTheme(theme.id)"
        >
          <!-- "System" is both papers, half and half. -->
          <span
            v-for="paper in theme.papers"
            :key="paper.background"
            class="grid h-full flex-1 place-items-center"
            :style="paper"
            >{{ theme.papers.length > 1 ? 'A' : 'Aa' }}</span
          >
        </button>
      </div>

      <SegmentedControl
        :label="$t('settings.readingWidth')"
        :model-value="prefs.width"
        :options="
          widths.map(({ id }) => ({
            value: id,
            label: $t(`settings.readingWidths.${id}`),
            style: { paddingInline: 0 },
          }))
        "
        @update:model-value="$store.setReadingWidth($event)"
      />

      <div class="grid grid-cols-2 gap-x-2">
        <button
          v-for="font in fonts"
          :key="font.id"
          type="button"
          :aria-pressed="prefs.font === font.id"
          :class="[
            'h-11 truncate rounded-xl px-3 text-left',
            prefs.font === font.id ? 'bg-ink/6 font-semibold' : 'hover:bg-ink/6',
          ]"
          :style="{ fontFamily: font.stack, fontSize: `calc(0.9375rem * ${font.sizeFactor})` }"
          @click="$store.setReadingFont(font.id)"
        >
          {{ font.label }}
        </button>
      </div>
    </div>
  </AppDialog>
</template>

<script>
import { READING_FONTS, READING_FONT_SCALES, READING_WIDTHS, injectReadingFonts } from '../utils/fonts.js'
import { getThemePalette } from '../utils/theme.js'

export default {
  name: 'ReadingDisplaySheet',

  props: {
    open: { type: Boolean, default: false },
    anchor: { type: Object, default: null },
  },

  emits: ['close'],

  data() {
    return {
      fonts: READING_FONTS,
      scales: READING_FONT_SCALES,
      widths: READING_WIDTHS,
      themes: ['system', 'light', 'sepia', 'slate', 'dark'].map(id => ({
        id,
        papers: (id === 'system' ? ['light', 'dark'] : [id]).map(paper => {
          const palette = getThemePalette(paper)
          return { background: palette['q-bg'], color: palette['q-text'] }
        }),
      })),
    }
  },

  computed: {
    prefs() {
      return this.$store.readingPrefs
    },
    scaleIndex() {
      return this.scales.findIndex(step => step.value === this.prefs.fontScale)
    },
  },

  mounted() {
    injectReadingFonts()
  },

  methods: {
    stepScale(direction) {
      const step = this.scales[this.scaleIndex + direction]
      if (step) this.$store.setReadingFontSize(step.value)
    },
  },
}
</script>
