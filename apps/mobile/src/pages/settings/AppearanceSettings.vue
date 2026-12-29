<template>
  <AppPage beside-list :title="$t('settings.sections.appearance.title')">
    <SettingsGroup :title="$t('settings.theme')">
      <div
        class="grid grid-cols-3 gap-3 pt-2 pb-1 wide:grid-cols-5"
        role="radiogroup"
        :aria-label="$t('settings.theme')"
      >
        <button
          v-for="id in ['system', 'light', 'sepia', 'slate', 'dark']"
          :key="id"
          type="button"
          role="radio"
          :aria-checked="$store.settings.theme === id"
          class="group text-center text-sm"
          @click="$store.setTheme(id)"
        >
          <span
            :class="[
              'mb-1.5 flex h-16 overflow-hidden rounded-2xl border',
              $store.settings.theme === id && 'outline-2 outline-offset-2 outline-accent',
            ]"
            aria-hidden="true"
          >
            <span
              v-for="paper in papersOf(id)"
              :key="paper"
              class="grid flex-1 place-items-center text-lg font-semibold"
              :style="{ background: getThemePalette(paper)['q-bg'], color: getThemePalette(paper)['q-text'] }"
              >Aa</span
            >
          </span>
          {{ $t(`settings.themeOptions.${id}`) }}
        </button>
      </div>
    </SettingsGroup>

    <SettingsGroup v-if="$store.systemAccent" :hint="$t('settings.systemColorHint')">
      <ChoiceRow
        :title="$t('settings.systemColor')"
        :model-value="$store.settings.systemColor"
        @update:model-value="$store.setSystemColor($event)"
      />
    </SettingsGroup>

    <SettingsGroup
      :title="$t('settings.readingFontSize')"
      :hint="$t('settings.readingFontSizeHint', { percent: Math.round($store.readingPrefs.fontScale * 100) })"
    >
      <SegmentedControl
        class="mt-2"
        :label="$t('settings.readingFontSize')"
        :model-value="$store.readingPrefs.fontScale"
        :options="sizes"
        @update:model-value="$store.setReadingFontSize($event)"
      />
    </SettingsGroup>

    <SettingsGroup :title="$t('settings.readingWidth')">
      <SegmentedControl
        class="mt-2"
        :label="$t('settings.readingWidth')"
        :model-value="$store.readingPrefs.width"
        :options="READING_WIDTHS.map(({ id }) => ({ value: id, label: $t(`settings.readingWidths.${id}`) }))"
        @update:model-value="$store.setReadingWidth($event)"
      />
    </SettingsGroup>

    <!-- Every font in itself: a name set in the system font tells nothing. -->
    <SettingsGroup :title="$t('settings.readingFont')">
      <ChoiceRow
        v-for="font in READING_FONTS"
        :key="font.id"
        name="reading-font"
        :title="font.label"
        :title-style="{
          fontFamily: font.stack,
          fontSize: `calc(1rem * ${font.sizeFactor})`,
          lineHeight: 1.4,
        }"
        :model-value="$store.readingPrefs.font === font.id"
        @update:model-value="$store.setReadingFont(font.id)"
      />
    </SettingsGroup>
  </AppPage>
</template>

<script>
import { READING_FONTS, READING_FONT_SCALES, READING_WIDTHS, injectReadingFonts } from '../../utils/fonts.js'
import { getThemePalette } from '../../utils/theme.js'

export default {
  name: 'AppearanceSettings',

  created() {
    this.READING_FONTS = READING_FONTS
    this.READING_WIDTHS = READING_WIDTHS
    this.sizes = READING_FONT_SCALES.map(({ value, percent }) => ({
      value,
      label: 'A',
      name: `${percent} %`,
      style: { fontSize: `calc(0.55rem + ${value} * 0.6rem)`, paddingInline: 0 },
    }))
  },

  mounted() {
    // The fonts are only known inside the reading view otherwise. Local, no network.
    injectReadingFonts()
  },

  methods: {
    getThemePalette,
    /** "Like the system" is one of two. */
    papersOf(id) {
      return id === 'system' ? ['light', 'dark'] : [id]
    },
  },
}
</script>
