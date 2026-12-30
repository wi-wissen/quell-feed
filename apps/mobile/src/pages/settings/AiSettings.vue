<template>
  <AppPage beside-list :title="$t('settings.sections.ai.title')">
    <!-- As with the voices: first the provider, then one of its models. -->
    <SettingsGroup :hint="$t('settings.ai.hint')">
      <ChoiceRow
        v-for="provider in providers"
        :key="provider.id"
        name="ai-provider"
        :title="$t(`settings.ai.providers.${provider.id}.title`)"
        :text="$t(`settings.ai.providers.${provider.id}.text`)"
        :model-value="ai.provider === provider.id"
        @update:model-value="chooseProvider(provider)"
      />
    </SettingsGroup>

    <SettingsGroup v-if="models.length" :title="$t('settings.ai.model')">
      <ChoiceRow
        v-for="preset in models"
        :key="preset.id"
        name="ai-model"
        :title="$t(`settings.ai.presets.${preset.id}.title`)"
        :text="textOf(preset)"
        :model-value="chosen === preset"
        @update:model-value="change({ model: preset.model })"
      />
      <ChoiceRow
        name="ai-model"
        :title="$t('settings.ai.otherModel')"
        :text="$t('settings.ai.otherModelText')"
        :model-value="!chosen"
        @update:model-value="change({ model: '' })"
      />
      <template v-if="chosen?.cents === 0" #hint>{{ $t('settings.ai.freeHint') }}</template>
    </SettingsGroup>

    <form v-if="ai.provider !== 'server'" class="mt-6" @submit.prevent>
      <FormField
        v-if="!chosen"
        :label="$t('settings.ai.modelName')"
        :placeholder="$t('settings.ai.modelPlaceholder')"
        :model-value="ai.model"
        @update:model-value="change({ model: $event })"
      />
      <FormField
        v-if="ai.provider === 'custom'"
        type="url"
        :label="$t('settings.ai.baseUrl')"
        :placeholder="$t('settings.ai.baseUrlPlaceholder')"
        :model-value="ai.baseUrl"
        @update:model-value="change({ baseUrl: $event })"
      />
      <FormField
        type="password"
        autocomplete="off"
        :label="$t('settings.ai.apiKey')"
        :placeholder="$t('settings.ai.apiKeyPlaceholder')"
        :model-value="ai.apiKey"
        @update:model-value="change({ apiKey: $event })"
      />
    </form>

    <SettingsGroup :title="$t('settings.ai.features')" :hint="$t('settings.ai.featuresHint')" />
    <!-- Not a scanner: the camera of the phone does that. This makes the way known. -->
    <SettingsGroup :title="$t('settings.transfer.title')" :hint="$t('settings.transfer.hint')" />
  </AppPage>
</template>

<script>
import { AI_PRESETS, AI_PROVIDERS, SERVER_AI_SETTINGS, matchPreset } from '@quell-feed/core/ai.js'

export default {
  name: 'AiSettings',

  computed: {
    ai() {
      return this.$store.settings.ai
    },
    providers() {
      const { server } = this.$store.settings
      const { provider: id, model } = SERVER_AI_SETTINGS
      return server.ai && server.approved ? [{ id, model }, ...AI_PROVIDERS] : AI_PROVIDERS
    },
    models() {
      return AI_PRESETS.filter(preset => preset.provider === this.ai.provider)
    },
    /** Null if it is none of the offered ones: then its name can be typed in. */
    chosen() {
      return matchPreset(this.ai)
    },
  },

  methods: {
    change(patch) {
      return this.$store.setAiSettings(patch)
    },

    /** With the model we recommend there: that of another provider would only fail later. */
    chooseProvider({ id, model }) {
      return this.change({ provider: id, model })
    },

    textOf({ id, cents }) {
      const text = this.$t(`settings.ai.presets.${id}.text`)
      return `${cents ? this.$t('settings.ai.price', { cents }) : this.$t('settings.ai.free')} ${text}`
    },
  },
}
</script>
