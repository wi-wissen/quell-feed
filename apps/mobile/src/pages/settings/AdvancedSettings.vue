<template>
  <AppPage beside-list :title="$t('settings.sections.advanced.title')">
    <SettingsGroup v-if="canAcceptConsent" :hint="$t('settings.acceptCookiesHint')">
      <ChoiceRow
        :title="$t('settings.acceptCookies')"
        :model-value="$store.settings.acceptCookies"
        @update:model-value="$store.setAcceptCookies($event)"
      />
    </SettingsGroup>

    <SettingsGroup :title="$t('settings.domainConfigs')" :hint="$t('settings.domainConfigHint')">
      <FormField
        v-model="domainConfigBaseUrl"
        type="url"
        :label="$t('settings.domainConfigBaseUrl')"
        :placeholder="$t('settings.domainConfigPlaceholder')"
        @keyup.enter="saveDomainConfigBaseUrl"
        @blur="saveDomainConfigBaseUrl"
      />
      <!-- Without an address there are no rules at all (a feature), so the way back is
           needed: nobody knows the default address by heart. -->
      <SettingsRow
        v-if="showReset"
        icon="refresh"
        :title="$t('settings.domainConfigReset')"
        :text="defaultConfigBaseUrl"
        @click="resetDomainConfigBaseUrl"
      />
    </SettingsGroup>

    <SettingsGroup :title="$t('settings.cache')" :hint="$t('settings.cacheHint')">
      <SettingsRow icon="trash" :title="$t('settings.clearCache')" @click="clearCaches" />
    </SettingsGroup>
  </AppPage>
</template>

<script>
import { canAcceptConsent } from '../../utils/acceptConsent.js'
import { askUser, showToast } from '../../utils/ui.js'
import { getDefaultConfigBaseUrl } from '../../utils/domainConfig.js'

export default {
  name: 'AdvancedSettings',

  data() {
    return {
      canAcceptConsent: canAcceptConsent(),
      domainConfigBaseUrl: this.$store.settings.domainConfigBaseUrl,
    }
  },

  computed: {
    defaultConfigBaseUrl() {
      return getDefaultConfigBaseUrl()
    },
    showReset() {
      return (
        Boolean(this.defaultConfigBaseUrl) &&
        String(this.domainConfigBaseUrl || '')
          .trim()
          .replace(/\/+$/, '') !== this.defaultConfigBaseUrl
      )
    },
  },

  beforeUnmount() {
    this.saveDomainConfigBaseUrl()
  },

  methods: {
    async saveDomainConfigBaseUrl() {
      const normalized = String(this.domainConfigBaseUrl || '')
        .trim()
        .replace(/\/+$/, '')
      if (normalized === this.$store.settings.domainConfigBaseUrl) return

      this.domainConfigBaseUrl = normalized
      await this.$store.setDomainConfigBaseUrl(normalized)
    },
    async resetDomainConfigBaseUrl() {
      this.domainConfigBaseUrl = this.defaultConfigBaseUrl
      await this.saveDomainConfigBaseUrl()
    },
    async clearCaches() {
      const confirmed = await askUser({
        title: this.$t('settings.clearCache'),
        text: this.$t('settings.clearCacheConfirm'),
        danger: true,
      })
      if (!confirmed) return

      const { clearedArticleCount, clearedDomainConfigCount } = await this.$store.clearCaches()
      showToast(
        this.$t('settings.clearCacheDone', {
          articles: clearedArticleCount,
          configs: clearedDomainConfigCount,
        }),
      )
    },
  },
}
</script>
