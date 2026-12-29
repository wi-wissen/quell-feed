<template>
  <AppPage beside-list :title="$t('settings.sections.ai.title')">
    <SettingsGroup :hint="$t('settings.ai.hint')">
      <ChoiceRow
        v-for="preset in aiPresets"
        :key="preset.id"
        name="ai-preset"
        :title="$t(`settings.ai.presets.${preset.id}.title`)"
        :text="$t(`settings.ai.presets.${preset.id}.subtitle`)"
        :model-value="activePreset === preset.id"
        @update:model-value="onPresetChange(preset.id)"
      />
    </SettingsGroup>

    <form v-if="!isServer" class="mt-6" @submit.prevent>
      <!-- Editable for every preset: the presets are a starting point, not a cage. -->
      <FormField
        :label="$t('settings.ai.model')"
        :placeholder="$t('settings.ai.modelPlaceholder')"
        :model-value="ai.model"
        @update:model-value="onChange('model', $event)"
      />
      <FormField
        v-if="isCustom"
        type="url"
        :label="$t('settings.ai.baseUrl')"
        :placeholder="$t('settings.ai.baseUrlPlaceholder')"
        :model-value="ai.baseUrl"
        @update:model-value="onChange('baseUrl', $event)"
      />
      <FormField
        type="password"
        autocomplete="off"
        :label="$t('settings.ai.apiKey')"
        :placeholder="$t('settings.ai.apiKeyPlaceholder')"
        :model-value="ai.apiKey"
        @update:model-value="onChange('apiKey', $event)"
      />
      <p v-if="isCustomModel" class="mt-1 text-sm text-muted">
        {{ $t('settings.ai.customModel', { endpoint: endpointLabel }) }}
      </p>
      <p v-if="presetNote" class="mt-1 text-sm text-muted">{{ presetNote }}</p>
    </form>

    <SettingsGroup :title="$t('settings.ai.features')" :hint="$t('settings.ai.featuresHint')" />
    <!-- Not a scanner: the camera of the phone does that. This makes the way known. -->
    <SettingsGroup :title="$t('settings.ai.transfer.title')" :hint="$t('settings.ai.transfer.hint')" />
  </AppPage>
</template>

<script>
import { AI_PRESETS, SERVER_AI_PRESET, getAiProvider, getAiPreset, matchPreset } from '@quell-feed/core/ai.js'

export default {
  name: 'AiSettings',

  computed: {
    ai() {
      return this.$store.settings.ai
    },
    aiPresets() {
      const { server } = this.$store.settings
      return server.ai && server.approved ? [SERVER_AI_PRESET, ...AI_PRESETS] : AI_PRESETS
    },
    isServer() {
      return this.ai.provider === 'server'
    },
    isCustom() {
      return this.ai.provider === 'custom'
    },
    activePreset() {
      return matchPreset(this.ai)
    },
    // No preset matches → the model was hand-edited. Say so, rather than leaving a
    // radio checked that no longer describes what will actually be called.
    isCustomModel() {
      return this.activePreset === null && Boolean(this.ai.model)
    },
    endpointLabel() {
      return getAiProvider(this.ai.provider)?.label || this.ai.provider
    },
    presetNote() {
      const note = getAiPreset(this.activePreset)?.note
      return note ? this.$t(`settings.ai.notes.${note}`) : ''
    },
  },

  methods: {
    async onChange(key, value) {
      await this.$store.setAiSettings({ [key]: value })
    },
    async onPresetChange(presetId) {
      const preset = getAiPreset(presetId)
      if (!preset) return

      // Custom keeps whatever model was typed; the others carry their own, because
      // an OpenRouter slug left over on OpenAI would only fail once you use it.
      await this.$store.setAiSettings({
        provider: preset.provider,
        ...(preset.id === 'custom' ? {} : { model: preset.model }),
      })
    },
  },
}
</script>
