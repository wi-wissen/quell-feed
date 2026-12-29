<template>
  <AppPage :title="$t('settings.sync.title')">
    <p class="mt-2 text-muted">{{ $t('settings.sync.hint') }}</p>
    <form class="mt-4" @submit.prevent>
      <FormField
        type="url"
        :placeholder="$t('settings.sync.serverUrlPlaceholder')"
        :label="$t('settings.sync.serverUrl')"
        :model-value="webdav.baseUrl"
        @update:model-value="onChange('baseUrl', $event)"
      />
      <FormField
        :label="$t('settings.sync.username')"
        :model-value="webdav.username"
        @update:model-value="onChange('username', $event)"
      />
      <FormField
        type="password"
        autocomplete="off"
        :label="$t('settings.sync.password')"
        :model-value="webdav.password"
        @update:model-value="onChange('password', $event)"
      />
      <FormField
        :label="$t('settings.sync.path')"
        :model-value="webdav.path"
        @update:model-value="onChange('path', $event)"
      />
    </form>
    <div class="mt-2 grid gap-2 text-sm text-muted">
      <p>{{ $t('settings.sync.pathHint') }}</p>
    </div>
    <div class="mt-4 grid gap-2 rounded-xl bg-warning/10 px-4 py-3 text-sm">
      <p>{{ $t('settings.sync.passwordHint') }}</p>
    </div>

    <SettingsGroup>
      <ChoiceRow
        :title="$t('settings.sync.enabled')"
        :model-value="webdav.enabled"
        @update:model-value="onChange('enabled', $event)"
      />
      <SettingsRow :title="$t('settings.sync.lastSync')" :value="lastSyncLabel" />
    </SettingsGroup>

    <div class="mt-6 grid grid-cols-2 gap-2">
      <AppButton :disabled="busy" @click="testConnection">{{ $t('settings.sync.test') }}</AppButton>
      <AppButton look="fill" :busy="syncing" :disabled="busy || !configured" @click="syncNow">
        {{ $t('settings.sync.syncNow') }}
      </AppButton>
    </div>
    <p v-if="!configured" class="mt-3 text-sm text-muted">{{ $t('settings.sync.notConfigured') }}</p>
  </AppPage>
</template>

<script>
import { showToast } from '../../utils/ui.js'
import { isWebdavConfigured, testWebdavConnection } from '../../utils/sync.js'
import { SYNC_ERROR_KEYS as ERROR_KEYS } from '@quell-feed/core/syncErrors.js'

export default {
  name: 'WebdavSettings',

  data() {
    return {
      testing: false,
      syncing: false,
    }
  },

  computed: {
    webdav() {
      return this.$store.settings.webdav
    },
    configured() {
      return isWebdavConfigured(this.webdav)
    },
    busy() {
      return this.testing || this.syncing
    },
    lastSyncLabel() {
      const iso = this.webdav.lastSync
      if (!iso) return this.$t('settings.sync.never')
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
      await this.$store.setWebdavSettings({ [key]: value })
    },

    async testConnection() {
      this.testing = true
      try {
        await testWebdavConnection(this.webdav)
        this.toast(this.$t('settings.sync.testOk'))
      } catch (err) {
        this.reportError(err)
      } finally {
        this.testing = false
      }
    },

    async syncNow() {
      this.syncing = true
      try {
        const { pushed, pulled } = await this.$store.syncWithWebdav()
        this.toast(this.$t('settings.sync.done', { pushed, pulled }))
      } catch (err) {
        this.reportError(err)
      } finally {
        this.syncing = false
      }
    },

    reportError(err) {
      console.error('[Sync] failed:', err.message)
      const key = ERROR_KEYS[err.message] || 'serverError'
      this.toast(this.$t(`settings.sync.errors.${key}`))
    },
    toast(text) {
      showToast(text, { timeout: 3000 })
    },
  },
}
</script>
