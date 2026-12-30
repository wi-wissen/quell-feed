<template>
  <AppPage beside-list :title="$t('settings.sections.speech.title')">
    <!-- First who speaks and what that costs, then which of the voices. -->
    <SettingsGroup>
      <ChoiceRow
        name="provider"
        :title="$t('settings.speech.device')"
        :text="$t('settings.speech.deviceText')"
        :model-value="!provider"
        @update:model-value="choose('device')"
      />
      <ChoiceRow
        v-for="(item, id) in PROVIDERS"
        :key="id"
        name="provider"
        :title="item.name"
        :text="priceOf(item)"
        :model-value="provider === id"
        @update:model-value="choose(voicesOf(id)[0])"
      />
    </SettingsGroup>

    <SettingsGroup v-if="provider" :title="$t('settings.speech.voice')">
      <ChoiceRow
        v-for="id in voicesOf(provider)"
        :key="id"
        name="voice"
        :title="VOICES[id].name || $t(`settings.speech.names.${id}`)"
        :text="$t(`settings.speech.${VOICES[id].kind}`)"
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
      <template #hint>
        <p>{{ $t('settings.speech.cloudHint', { maker: PROVIDERS[provider].name }) }}</p>
        <p v-if="!PROVIDERS[provider].cents">{{ $t('settings.speech.limitHint') }}</p>
      </template>
    </SettingsGroup>

    <form v-if="provider && !usesAiKey" class="mt-6" @submit.prevent>
      <FormField
        type="password"
        autocomplete="off"
        :label="$t('settings.speech.apiKey')"
        :model-value="speech.apiKey"
        @update:model-value="$store.setSpeechSettings({ apiKey: $event.trim() })"
      />
      <p class="mt-1 text-sm text-muted">{{ $t('settings.speech.apiKeyHint') }}</p>
    </form>
  </AppPage>
</template>

<script>
import { PROVIDERS, VOICES, sampleUrl, voicesOf } from '../../utils/voices.js'

export default {
  name: 'SpeechSettings',

  data() {
    // `sample` is the id of the voice that is being tried out.
    return { PROVIDERS, VOICES, sample: '' }
  },

  computed: {
    speech() {
      return this.$store.settings.speech
    },
    /** Whose voice it is, or undefined for the one of the device. */
    provider() {
      return VOICES[this.speech.voice]?.provider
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
    voicesOf,

    priceOf({ cents }) {
      if (!cents) return this.$t('settings.speech.free')
      const amount = cents.toLocaleString(this.$store.settings.language)
      return this.$t('settings.speech.price', { cents: amount })
    },

    choose(voice) {
      this.stopSample()
      return this.$store.setSpeechSettings({ voice })
    },

    stopSample() {
      this.audio?.pause()
      this.sample = ''
    },

    toggleSample(id) {
      const isPlaying = this.sample === id
      this.stopSample()
      if (isPlaying) return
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
