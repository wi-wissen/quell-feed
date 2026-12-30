<template>
  <AppPage is-root :title="$t('settings.title')">
    <SettingsGroup>
      <SettingsRow
        v-for="section in sections"
        :key="section.id"
        :to="`/settings/${section.id}`"
        :icon="section.icon"
        :is-nav="layout.wide"
        :title="$t(`settings.sections.${section.id}.title`)"
        :text="$t(`settings.sections.${section.id}.subtitle`)"
      />
    </SettingsGroup>
    <AppVersion v-if="!layout.wide" class="mt-10" />
  </AppPage>
</template>

<script>
import AppVersion from '../../components/AppVersion.vue'
import { isPaywallSupported } from '../../utils/paywall.js'
import { layout } from '../../utils/layout.js'

export default {
  name: 'SettingsPage',

  components: { AppVersion },

  data() {
    return {
      layout,
      sections: [
        { id: 'ai', icon: 'sparkles' },
        { id: 'speech', icon: 'headphones' },
        { id: 'appearance', icon: 'letter-case' },
        { id: 'feeds', icon: 'rss' },
        { id: 'sync', icon: 'cloud' },
        // A browser is signed in to newspapers already.
        ...(isPaywallSupported() ? [{ id: 'paywall', icon: 'lock-open' }] : []),
        { id: 'data', icon: 'transfer' },
        { id: 'advanced', icon: 'tool' },
      ],
    }
  },
}
</script>
