<template>
  <AppPage :title="$t('settings.instapaper.title')">
    <p class="mt-2 text-muted">{{ $t('settings.instapaper.hint') }}</p>

    <template v-if="!$store.instapaperConnected">
      <AppButton v-if="canSignIn" look="fill" class="mt-5 w-full" :disabled="busy" @click="signIn">
        {{ $t('settings.instapaper.signIn') }}
      </AppButton>

      <SettingsGroup :title="canSignIn ? $t('settings.instapaper.ownToken') : ''">
        <ol class="mt-2 grid list-decimal gap-1.5 pl-5 text-[0.9375rem]">
          <li>
            <a class="text-accent underline" :href="links.createApp" target="_blank" rel="noreferrer">{{
              $t('settings.instapaper.createApp')
            }}</a>
          </li>
          <li>{{ $t('settings.instapaper.generateToken') }}</li>
          <li>{{ $t('settings.instapaper.pasteToken') }}</li>
        </ol>
        <p class="mt-2 text-sm">
          <a class="text-accent underline" :href="links.help" target="_blank" rel="noreferrer">{{
            $t('settings.instapaper.help')
          }}</a>
        </p>
        <form class="mt-2" @submit.prevent="connect">
          <FormField
            v-model="token"
            type="password"
            name="token"
            autocomplete="off"
            :label="$t('settings.instapaper.token')"
          />
          <AppButton
            type="submit"
            class="mt-3 w-full"
            :look="canSignIn ? 'soft' : 'fill'"
            :busy="busy"
            :disabled="busy || !token.trim()"
          >
            {{ $t('settings.instapaper.connect') }}
          </AppButton>
        </form>
      </SettingsGroup>
    </template>

    <template v-else>
      <SettingsGroup :hint="$t('settings.instapaper.connectedHint')">
        <SettingsRow :title="$t('settings.instapaper.account')" :value="settings.username" />
        <SettingsRow :title="$t('settings.instapaper.lastSync')" :value="lastSyncLabel" />
      </SettingsGroup>
      <div class="mt-6 grid grid-cols-2 gap-2">
        <AppButton look="fill" :busy="busy" :disabled="busy" @click="syncNow">
          {{ $t('settings.instapaper.syncNow') }}
        </AppButton>
        <AppButton :disabled="busy" @click="disconnect">{{ $t('settings.instapaper.disconnect') }}</AppButton>
      </div>
    </template>
  </AppPage>
</template>

<script>
import { showToast } from '../../utils/ui.js'
import { askForWebAccess } from '../../utils/target.js'
import { INSTAPAPER_LINKS, canSignIn } from '../../utils/instapaper.js'
import { finishSignIn, startSignIn } from '../../utils/instapaperSignIn.js'
import { SYNC_ERROR_KEYS } from '@quell-feed/core/syncErrors.js'

export default {
  name: 'InstapaperSettings',

  data() {
    return { canSignIn, links: INSTAPAPER_LINKS, token: '', busy: false }
  },

  computed: {
    settings() {
      return this.$store.settings.instapaper
    },
    lastSyncLabel() {
      const iso = this.settings.lastSync
      if (!iso) return this.$t('settings.instapaper.never')
      return new Date(iso).toLocaleString(undefined, {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      })
    },
  },

  methods: {
    /** Runs one action at a time and says how it went. */
    async run(action) {
      if (this.busy) return
      this.busy = true
      try {
        const { pushed, pulled } = await action()
        this.toast(this.$t('settings.instapaper.done', { pushed, pulled }))
      } catch (err) {
        console.error('[Instapaper] failed:', err.message)
        this.toast(this.$t(`settings.instapaper.errors.${SYNC_ERROR_KEYS[err.message] || 'signInFailed'}`))
      } finally {
        this.busy = false
      }
    },

    async signIn() {
      await askForWebAccess()
      await startSignIn(url => this.run(async () => this.$store.signInToInstapaper(await finishSignIn(url))))
    },
    async connect() {
      await askForWebAccess()
      await this.run(async () => {
        const result = await this.$store.connectInstapaper(this.token.trim())
        this.token = ''
        return result
      })
    },
    async syncNow() {
      await askForWebAccess()
      await this.run(() => this.$store.syncWithInstapaper())
    },
    disconnect() {
      return this.$store.disconnectInstapaper()
    },
    toast(text) {
      showToast(text, { timeout: 4000 })
    },
  },
}
</script>
