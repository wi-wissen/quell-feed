<template>
  <AppPage beside-list :title="$t('settings.sections.speech.title')">
    <SettingsGroup>
      <ChoiceRow
        name="voice"
        :title="$t('settings.speech.device')"
        :text="$t('settings.speech.deviceText')"
        :model-value="speech.voice === 'device'"
        @update:model-value="choose('device')"
      />
    </SettingsGroup>

    <SettingsGroup
      :title="$t('settings.speech.cloud')"
      :hint="$t('settings.speech.cloudHint', { cents: CENTS_PER_10_MINUTES })"
    >
      <form v-if="!usesAiKey" class="mb-2" @submit.prevent>
        <FormField
          type="password"
          autocomplete="off"
          :label="$t('settings.speech.apiKey')"
          :model-value="speech.apiKey"
          @update:model-value="$store.setSpeechSettings({ apiKey: $event.trim() })"
        />
        <p class="mt-1 text-sm text-muted">{{ $t('settings.speech.apiKeyHint') }}</p>
      </form>
      <ChoiceRow
        v-for="(voice, id) in VOICES"
        :key="id"
        name="voice"
        :title="voice.name"
        :text="$t(`settings.speech.${voice.kind}`)"
        :model-value="speech.voice === id"
        @update:model-value="choose(id)"
      >
        <IconButton
          :label="$t(sample === id ? 'settings.speech.stopSample' : 'settings.speech.playSample')"
          @click="toggleSample(id)"
        >
          <AppIcon :name="sample === id ? 'player-pause-filled' : 'player-play-filled'" />
        </IconButton>
      </ChoiceRow>
    </SettingsGroup>
  </AppPage>
</template>

<script>
import { CENTS_PER_10_MINUTES, VOICES, sampleUrl } from '../../utils/voices.js'

export default {
  name: 'SpeechSettings',

  data() {
    // `sample` is the id of the voice that is being tried out.
    return { CENTS_PER_10_MINUTES, VOICES, sample: '' }
  },

  computed: {
    speech() {
      return this.$store.settings.speech
    },
    usesAiKey() {
      const { provider, apiKey } = this.$store.settings.ai
      return provider === 'openrouter' && Boolean(apiKey) && !this.speech.apiKey
    },
  },

  beforeUnmount() {
    this.audio?.pause()
  },

  methods: {
    choose(voice) {
      return this.$store.setSpeechSettings({ voice })
    },

    toggleSample(id) {
      this.audio?.pause()
      if (this.sample === id) {
        this.sample = ''
        return
      }
      const stop = () => {
        if (this.sample === id) this.sample = ''
      }
      this.sample = id
      this.audio = new Audio(sampleUrl(id, this.$store.settings.language))
      this.audio.addEventListener('ended', stop)
      this.audio.play().catch(stop)
    },
  },
}
</script>
