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

    <SettingsGroup :title="$t('settings.speech.cloud')" :hint="$t('settings.speech.cloudHint')">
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
        :text="$t('settings.speech.price', { maker: voice.maker, cents: voice.cents })"
        :model-value="speech.voice === id"
        @update:model-value="choose(id)"
      >
        <!-- Inside the label, so it has to say that it is not the choice. -->
        <IconButton
          :label="$t(sample === id ? 'settings.speech.stopSample' : 'settings.speech.playSample')"
          :disabled="!hasKey"
          @click.prevent="toggleSample(id)"
        >
          <AppSpinner v-if="sample === id && isWaiting" />
          <AppIcon v-else :name="sample === id ? 'player-pause-filled' : 'player-play-filled'" />
        </IconButton>
      </ChoiceRow>
    </SettingsGroup>
  </AppPage>
</template>

<script>
import { createCloudPlayer } from '../../utils/cloudPlayer.js'
import { VOICES, getVoiceKey } from '../../utils/voices.js'
import { speechErrorKey } from '../../utils/speechErrors.js'
import { showToast } from '../../utils/ui.js'

export default {
  name: 'SpeechSettings',

  data() {
    return { VOICES, sample: '', isWaiting: false }
  },

  computed: {
    speech() {
      return this.$store.settings.speech
    },
    hasKey() {
      return Boolean(getVoiceKey(this.$store.settings))
    },
    usesAiKey() {
      const { provider, apiKey } = this.$store.settings.ai
      return provider === 'openrouter' && Boolean(apiKey) && !this.speech.apiKey
    },
  },

  beforeUnmount() {
    this.player?.stop()
  },

  methods: {
    choose(voice) {
      return this.$store.setSpeechSettings({ voice })
    },

    async toggleSample(id) {
      const isPlaying = this.sample === id
      this.sample = ''
      this.player?.stop()
      if (isPlaying) return

      this.sample = id
      const done = () => {
        if (this.sample === id) this.sample = ''
      }
      const voice = { ...VOICES[id], apiKey: getVoiceKey(this.$store.settings) }
      const handlers = {
        onStateChange: ({ waiting }) => (this.isWaiting = waiting),
        onEnd: done,
        onError: error => {
          done()
          console.error('[Speech] sample failed:', error.message)
          showToast(this.$t(speechErrorKey(error)), { timeout: 4000 })
        },
      }
      // Nobody waits minutes for a sample.
      this.player = createCloudPlayer(handlers, voice, { pauses: [1000] })
      await this.player.speak(
        { units: [this.$t('settings.speech.sample')] },
        { language: this.$store.settings.language },
      )
    },
  },
}
</script>
