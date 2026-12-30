<template>
  <AppPage :title="$t('settings.server.title')">
    <template v-if="!$store.serverConnected">
      <p class="mt-2 mb-3 text-muted">
        {{ $t(isWebApp ? 'settings.server.hintWeb' : 'settings.server.hint') }}
      </p>
      <form class="server-form" @submit.prevent="signIn">
        <FormField
          v-if="!isWebApp"
          v-model="baseUrl"
          type="url"
          name="url"
          :label="$t('settings.server.baseUrl')"
          :placeholder="$t('settings.server.baseUrlPlaceholder')"
        />
        <FormField
          v-model="email"
          type="email"
          name="email"
          autocomplete="username"
          :label="$t('settings.server.email')"
        />
        <FormField
          v-model="password"
          type="password"
          name="password"
          autocomplete="current-password"
          :label="$t('settings.server.password')"
        />
        <p v-if="notice" class="mt-2 rounded-xl bg-surface px-4 py-3" role="status">{{ notice }}</p>
        <div class="mt-5 grid grid-cols-2 gap-2">
          <AppButton type="submit" look="fill" :busy="busy" :disabled="busy || !complete">
            {{ $t('settings.server.signIn') }}
          </AppButton>
          <AppButton :disabled="busy || !complete" @click="signUp">{{
            $t('settings.server.signUp')
          }}</AppButton>
          <AppButton
            look="plain"
            class="col-span-2"
            :disabled="busy || !email || !normalizedUrl"
            @click="forgotPassword"
          >
            {{ $t('settings.server.forgot') }}
          </AppButton>
        </div>
      </form>
    </template>

    <template v-else>
      <SettingsGroup
        :hint="$t(server.approved ? 'settings.server.connectedHint' : 'settings.server.waiting')"
      >
        <SettingsRow :title="$t('settings.server.account')" :value="server.email" />
        <SettingsRow :title="$t('settings.server.address')" :value="host" />
        <SettingsRow v-if="server.approved" :title="$t('settings.server.lastSync')" :value="lastSyncLabel" />
        <ChoiceRow
          v-if="server.approved && server.ai"
          :title="$t('settings.server.useAi')"
          :model-value="usesServerAi"
          @update:model-value="setServerAi"
        />
      </SettingsGroup>
      <div class="mt-6 grid grid-cols-2 gap-2">
        <AppButton v-if="server.approved" look="fill" :busy="busy" :disabled="busy" @click="syncNow">
          {{ $t('settings.server.syncNow') }}
        </AppButton>
        <AppButton v-else look="fill" :disabled="busy" @click="checkAgain">
          {{ $t('settings.server.checkAgain') }}
        </AppButton>
        <AppButton :disabled="busy" @click="signOut">{{ $t('settings.server.signOut') }}</AppButton>
      </div>
    </template>
  </AppPage>
</template>

<script>
import { showToast } from '../../utils/ui.js'
import { askForWebAccess, isWebApp } from '../../utils/target.js'
import { getServerInfo, normalizeServerUrl, register, requestPasswordReset } from '@quell-feed/core/server.js'
import { DEFAULT_AI_SETTINGS, SERVER_AI_SETTINGS } from '@quell-feed/core/ai.js'
import { SERVER_ERROR_KEYS } from '@quell-feed/core/syncErrors.js'

export default {
  name: 'ServerSettings',

  data() {
    const { baseUrl, email } = this.$store.settings.server
    return {
      isWebApp,
      baseUrl: isWebApp ? window.location.origin : baseUrl,
      email,
      // Only here, never in the settings: what stays on the device is a token.
      password: '',
      notice: '',
      busy: false,
    }
  },

  computed: {
    server() {
      return this.$store.settings.server
    },
    normalizedUrl() {
      return normalizeServerUrl(this.baseUrl)
    },
    complete() {
      return Boolean(this.normalizedUrl && this.email.trim() && this.password)
    },
    host() {
      return this.server.baseUrl.replace(/^https?:\/\//, '')
    },
    usesServerAi() {
      return this.$store.settings.ai.provider === 'server'
    },
    lastSyncLabel() {
      if (!this.server.lastSync) return this.$t('settings.server.never')
      return new Date(this.server.lastSync).toLocaleString(undefined, {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
    },
  },

  methods: {
    /** Runs one action at a time and says what went wrong. */
    async run(action) {
      if (this.busy) return
      this.busy = true
      this.notice = ''
      try {
        await action()
      } catch (err) {
        console.error('[Server] failed:', err.message)
        this.notice = this.$t(`settings.server.errors.${SERVER_ERROR_KEYS[err.message] || 'serverError'}`)
        // The form shows it itself; once connected there is no form.
        if (this.$store.serverConnected) this.toast(this.notice)
      } finally {
        this.busy = false
      }
    },

    async signIn() {
      if (!this.complete) return
      await askForWebAccess()
      await this.run(async () => {
        await getServerInfo(this.normalizedUrl)
        const me = await this.$store.connectServer(this.normalizedUrl, this.email.trim(), this.password)
        this.password = ''
        // Nobody who has no AI yet should have to find the switch first.
        if (me.approved && me.ai && !this.$store.aiReady) await this.setServerAi(true)
        this.toast(this.$t(me.approved ? 'settings.server.signedIn' : 'settings.server.waitingShort'))
      })
    },

    async signUp() {
      await askForWebAccess()
      await this.run(async () => {
        const { signup } = await getServerInfo(this.normalizedUrl)
        if (signup === 'closed') {
          this.notice = this.$t('settings.server.closed')
          return
        }
        await register(this.normalizedUrl, this.email.trim(), this.password)
        this.notice = this.$t('settings.server.confirmMail')
      })
    },

    async forgotPassword() {
      await askForWebAccess()
      await this.run(async () => {
        await requestPasswordReset(this.normalizedUrl, this.email.trim())
        this.notice = this.$t('settings.server.resetMail')
      })
    },

    async syncNow() {
      await this.run(async () => {
        const { pushed, pulled } = await this.$store.syncWithServer()
        this.toast(this.$t('settings.server.done', { pushed, pulled }))
      })
    },

    async checkAgain() {
      await this.run(async () => {
        const { approved } = await this.$store.checkServer()
        this.toast(this.$t(approved ? 'settings.server.signedIn' : 'settings.server.waitingShort'))
        if (approved) await this.$store.syncWithServer()
      })
    },

    async signOut() {
      await this.run(() => this.$store.disconnectServer())
    },

    async setServerAi(on) {
      // Provider and model only: a key of one's own stays where it is.
      const { provider, model } = on ? SERVER_AI_SETTINGS : DEFAULT_AI_SETTINGS
      await this.$store.setAiSettings({ provider, model })
    },

    toast(text) {
      showToast(text, { timeout: 3000 })
    },
  },
}
</script>
