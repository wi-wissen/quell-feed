<template>
  <AppPage beside-list :title="$t('settings.sections.paywall.title')">
    <p class="mt-2 text-muted">{{ $t('settings.paywall.hint') }}</p>
    <EmptyState v-if="!supported" icon="lock-open" :text="$t('settings.paywall.unsupported')" />

    <template v-else>
      <form class="mt-4" @submit.prevent="addSite">
        <FormField
          v-model="loginUrl"
          type="url"
          :label="$t('settings.paywall.loginUrl')"
          :placeholder="$t('settings.paywall.loginUrlPlaceholder')"
        />
        <p class="mt-2 rounded-xl bg-warning/10 px-4 py-3 text-sm">
          {{ $t('settings.paywall.stayLoggedIn') }}
        </p>
        <AppButton type="submit" look="fill" class="mt-4 w-full" :disabled="!loginUrl.trim()">
          {{ $t('settings.paywall.add') }}
        </AppButton>
      </form>

      <SettingsGroup
        :title="$t('settings.paywall.sites')"
        :hint="sites.length ? '' : $t('settings.paywall.noSites')"
      >
        <SettingsRow
          v-for="site in sites"
          :key="site.domain"
          icon="lock-open"
          :title="site.domain"
          :text="lastLoginLabel(site)"
        >
          <IconButton icon="login" :label="$t('settings.paywall.signIn')" @click="openLogin(site)" />
          <IconButton
            icon="trash"
            class="text-danger"
            :label="$t('settings.paywall.remove')"
            @click="removeSite(site)"
          />
        </SettingsRow>
      </SettingsGroup>
    </template>
  </AppPage>
</template>

<script>
import EmptyState from '../../components/EmptyState.vue'
import { askUser, showToast } from '../../utils/ui.js'
import {
  isPaywallSupported,
  createPaywallSite,
  openLoginBrowser,
  clearSessionFor,
} from '../../utils/paywall.js'

export default {
  name: 'PaywallSettings',

  components: { EmptyState },

  data() {
    return {
      loginUrl: '',
      supported: isPaywallSupported(),
    }
  },

  computed: {
    sites() {
      return this.$store.settings.paywall.sites
    },
  },

  methods: {
    // Deliberately NOT a "logged in" state: a newspaper sets cookies for anonymous
    // visitors too, so there is no honest way to verify a subscription session from
    // here. This list is what the user told us, and it says so.
    lastLoginLabel(site) {
      if (!site.lastLoginAt) return this.$t('settings.paywall.neverSignedIn')
      return this.$t('settings.paywall.lastSignIn', {
        date: new Date(site.lastLoginAt).toLocaleDateString(),
      })
    },

    async addSite() {
      const input = this.loginUrl.trim()
      if (!input) return

      let site
      try {
        site = createPaywallSite({ loginUrl: input })
      } catch {
        this.toast(this.$t('settings.paywall.invalidUrl'))
        return
      }

      if (this.sites.some(s => s.domain === site.domain)) {
        this.toast(this.$t('settings.paywall.alreadyAdded'))
        return
      }

      await this.$store.setPaywallSites([...this.sites, site])
      this.loginUrl = ''
      await this.openLogin(site)
    },

    async openLogin(site) {
      try {
        await openLoginBrowser({
          url: site.loginUrl,
          title: site.domain,
          onClose: () => this.markSignedIn(site),
        })
      } catch (err) {
        console.error('[Paywall] login browser failed:', err?.message)
        this.toast(this.$t('settings.paywall.unsupported'))
      }
    },

    async markSignedIn(site) {
      const sites = this.sites.map(s => (s.domain === site.domain ? { ...s, lastLoginAt: Date.now() } : s))
      await this.$store.setPaywallSites(sites)
    },

    async removeSite(site) {
      const confirmed = await askUser({
        title: this.$t('settings.paywall.remove'),
        text: this.$t('settings.paywall.removeConfirm', { domain: site.domain }),
        danger: true,
      })
      if (!confirmed) return

      // Removing the entry must also drop the cookies — otherwise the session
      // silently outlives the thing the user just deleted.
      await clearSessionFor(site.domain)
      await this.$store.setPaywallSites(this.sites.filter(s => s.domain !== site.domain))
    },

    toast(text) {
      showToast(text, { timeout: 3000 })
    },
  },
}
</script>
