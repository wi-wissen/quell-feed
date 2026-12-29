<template>
  <AppPage is-root :title="$t('settings.title')">
    <SettingsGroup v-for="(group, index) in groups" :key="index">
      <SettingsRow
        v-for="section in group"
        :key="section.id"
        :to="`/settings/${section.id}`"
        :icon="section.icon"
        :is-nav="layout.wide"
        :title="$t(`settings.sections.${section.id}.title`)"
        :text="$t(`settings.sections.${section.id}.subtitle`)"
      />
    </SettingsGroup>
    <p class="mt-10 text-sm text-muted">
      <strong>Quell Feed</strong> · {{ appVersion }}<br />
      {{ $t('settings.tagline') }}
    </p>
  </AppPage>
</template>

<script>
import { isPaywallSupported } from '../../utils/paywall.js'
import { layout } from '../../utils/layout.js'

export default {
  name: 'SettingsPage',

  data() {
    return {
      layout,
      appVersion: __APP_VERSION__,
      groups: [
        [
          { id: 'ai', icon: 'sparkles' },
          { id: 'appearance', icon: 'letter-case' },
          { id: 'feeds', icon: 'rss' },
        ],
        [
          { id: 'sync', icon: 'cloud' },
          // A browser is signed in to newspapers already.
          ...(isPaywallSupported() ? [{ id: 'paywall', icon: 'lock-open' }] : []),
          { id: 'data', icon: 'transfer' },
          { id: 'advanced', icon: 'tool' },
        ],
      ],
    }
  },
}
</script>
