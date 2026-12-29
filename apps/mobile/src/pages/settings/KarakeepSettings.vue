<template>
  <AppPage :title="$t('settings.karakeep.title')">
    <p class="mt-2 text-muted">{{ $t('settings.karakeep.hint') }}</p>
    <!-- Said up front: KaraKeep keeps the archive, but not what has been read. -->
    <div class="mt-4 grid gap-2 rounded-xl bg-warning/10 px-4 py-3 text-sm">
      <p>{{ $t('settings.karakeep.noReadState') }}</p>
    </div>
    <form class="mt-4" @submit.prevent>
      <FormField
        type="url"
        :placeholder="$t('settings.karakeep.baseUrlPlaceholder')"
        :label="$t('settings.karakeep.baseUrl')"
        :model-value="settings.baseUrl"
        @update:model-value="onChange('baseUrl', $event)"
      />
      <FormField
        type="password"
        autocomplete="off"
        :label="$t('settings.karakeep.apiKey')"
        :model-value="settings.apiKey"
        @update:model-value="onChange('apiKey', $event)"
      />
    </form>
    <div class="mt-2 grid gap-2 text-sm text-muted">
      <p>{{ $t('settings.karakeep.apiKeyHint') }}</p>
    </div>

    <SettingsGroup>
      <ChoiceRow
        :title="$t('settings.karakeep.favouritesOnly')"
        :text="$t('settings.karakeep.favouritesOnlyHint')"
        :model-value="settings.favouritesOnly"
        @update:model-value="onChange('favouritesOnly', $event)"
      />
      <ChoiceRow
        :title="$t('settings.karakeep.enabled')"
        :model-value="settings.enabled"
        @update:model-value="onChange('enabled', $event)"
      />
      <SettingsRow :title="$t('settings.karakeep.lastSync')" :value="lastSyncLabel" />
    </SettingsGroup>

    <div class="mt-6 grid grid-cols-2 gap-2">
      <AppButton :disabled="busy || !configured" @click="test">{{ $t('settings.karakeep.test') }}</AppButton>
      <AppButton look="fill" :busy="syncing" :disabled="busy || !configured" @click="syncNow">
        {{ $t('settings.karakeep.syncNow') }}
      </AppButton>
    </div>
    <p v-if="!configured" class="mt-3 text-sm text-muted">{{ $t('settings.karakeep.notConfigured') }}</p>
  </AppPage>
</template>

<script>
import { showToast } from '../../utils/ui.js'
import { isKarakeepConfigured, testKarakeepConnection } from '../../utils/karakeep.js'
import { SYNC_ERROR_KEYS } from '@quell-feed/core/syncErrors.js'

export default {
  name: 'KarakeepSettings',

  data() {
    return { testing: false, syncing: false }
  },

  computed: {
    settings() {
      return this.$store.settings.karakeep
    },
    configured() {
      return isKarakeepConfigured(this.settings)
    },
    busy() {
      return this.testing || this.syncing
    },
    lastSyncLabel() {
      const iso = this.settings.lastSync
      if (!iso) return this.$t('settings.karakeep.never')
      return new Date(iso).toLocaleString(undefined, {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
    },
  },

  methods: {
    async onChange(key, value) {
      await this.$store.setKarakeepSettings({ [key]: value })
    },
    async test() {
      this.testing = true
      try {
        await testKarakeepConnection(this.settings)
        this.toast(this.$t('settings.karakeep.testOk'))
      } catch (err) {
        this.reportError(err)
      } finally {
        this.testing = false
      }
    },
    async syncNow() {
      this.syncing = true
      try {
        const { pushed, pulled } = await this.$store.syncWithKarakeep()
        this.toast(this.$t('settings.karakeep.done', { pushed, pulled }))
      } catch (err) {
        this.reportError(err)
      } finally {
        this.syncing = false
      }
    },
    reportError(err) {
      console.error('[KaraKeep] failed:', err.message)
      this.toast(this.$t(`settings.karakeep.errors.${SYNC_ERROR_KEYS[err.message] || 'serverError'}`))
    },
    toast(text) {
      showToast(text, { timeout: 3000 })
    },
  },
}
</script>
