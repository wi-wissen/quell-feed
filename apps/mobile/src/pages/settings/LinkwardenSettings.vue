<template>
  <AppPage :title="$t('settings.linkwarden.title')">
    <p class="mt-2 text-muted">{{ $t('settings.linkwarden.hint') }}</p>
    <!-- Said up front, not buried: finding that out after 300 articles would be worse. -->
    <div class="mt-4 grid gap-2 rounded-xl bg-warning/10 px-4 py-3 text-sm">
      <p>{{ $t('settings.linkwarden.noDate') }}</p>
      <p>{{ $t('settings.linkwarden.noReadState') }}</p>
      <p>{{ $t('settings.linkwarden.cloudPlan') }}</p>
    </div>
    <form class="mt-4" @submit.prevent>
      <FormField
        type="url"
        :placeholder="$t('settings.linkwarden.baseUrlPlaceholder')"
        :label="$t('settings.linkwarden.baseUrl')"
        :model-value="settings.baseUrl"
        @update:model-value="onChange('baseUrl', $event)"
      />
      <FormField
        type="password"
        autocomplete="off"
        :label="$t('settings.linkwarden.apiKey')"
        :model-value="settings.apiKey"
        @update:model-value="onChange('apiKey', $event)"
      />
      <FormField
        :label="$t('settings.linkwarden.collection')"
        :model-value="settings.collectionName"
        @update:model-value="onChange('collectionName', $event)"
      />
    </form>
    <div class="mt-2 grid gap-2 text-sm text-muted">
      <p>{{ $t('settings.linkwarden.apiKeyHint') }}</p>
      <p>{{ $t('settings.linkwarden.collectionHint') }}</p>
      <p>
        {{ $t('settings.linkwarden.archiveCollection', { name: settings.collectionName || 'Quell Feed' }) }}
      </p>
    </div>

    <SettingsGroup>
      <ChoiceRow
        :title="$t('settings.linkwarden.enabled')"
        :model-value="settings.enabled"
        @update:model-value="onChange('enabled', $event)"
      />
      <SettingsRow :title="$t('settings.linkwarden.lastSync')" :value="lastSyncLabel" />
    </SettingsGroup>

    <div class="mt-6 grid grid-cols-2 gap-2">
      <AppButton :disabled="busy || !configured" @click="test">{{
        $t('settings.linkwarden.test')
      }}</AppButton>
      <AppButton look="fill" :busy="syncing" :disabled="busy || !configured" @click="syncNow">
        {{ $t('settings.linkwarden.syncNow') }}
      </AppButton>
    </div>
    <p v-if="!configured" class="mt-3 text-sm text-muted">{{ $t('settings.linkwarden.notConfigured') }}</p>
  </AppPage>
</template>

<script>
import { showToast } from '../../utils/ui.js'
import { isLinkwardenConfigured, testLinkwardenConnection } from '../../utils/linkwarden.js'
import { SYNC_ERROR_KEYS } from '@quell-feed/core/syncErrors.js'

export default {
  name: 'LinkwardenSettings',

  data() {
    return { testing: false, syncing: false }
  },

  computed: {
    settings() {
      return this.$store.settings.linkwarden
    },
    configured() {
      return isLinkwardenConfigured(this.settings)
    },
    busy() {
      return this.testing || this.syncing
    },
    lastSyncLabel() {
      const iso = this.settings.lastSync
      if (!iso) return this.$t('settings.linkwarden.never')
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
      await this.$store.setLinkwardenSettings({ [key]: value })
    },
    async test() {
      this.testing = true
      try {
        await testLinkwardenConnection(this.settings)
        this.toast(this.$t('settings.linkwarden.testOk'))
      } catch (err) {
        this.reportError(err)
      } finally {
        this.testing = false
      }
    },
    async syncNow() {
      this.syncing = true
      try {
        const { pushed, pulled } = await this.$store.syncWithLinkwarden()
        this.toast(this.$t('settings.linkwarden.done', { pushed, pulled }))
      } catch (err) {
        this.reportError(err)
      } finally {
        this.syncing = false
      }
    },
    reportError(err) {
      console.error('[Linkwarden] failed:', err.message)
      this.toast(this.$t(`settings.linkwarden.errors.${SYNC_ERROR_KEYS[err.message] || 'serverError'}`))
    },
    toast(text) {
      showToast(text, { timeout: 3000 })
    },
  },
}
</script>
