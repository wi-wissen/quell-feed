<template>
  <f7-page name="settings">
    <f7-navbar class="root-navbar" inner-class="navbar-inner-left-title">
      <f7-nav-title>{{ $t('settings.title') }}</f7-nav-title>
    </f7-navbar>

    <f7-list v-for="(group, index) in groups" :key="index" strong inset dividers-ios class="settings-index">
      <f7-list-item
        v-for="section in group"
        :key="section.route"
        :link="section.route"
        reload-detail
        :title="$t(`settings.sections.${section.id}.title`)"
        :footer="$t(`settings.sections.${section.id}.subtitle`)"
      >
        <template #media>
          <AppIcon :name="section.icon" />
        </template>
      </f7-list-item>
    </f7-list>

    <f7-block-footer class="settings-about">
      <strong>Quell Feed</strong> · {{ appVersion }}<br />
      {{ $t('settings.tagline') }}
    </f7-block-footer>
  </f7-page>
</template>

<script>
import { f7, f7ready } from 'framework7-vue'
import { isPaywallSupported } from '../../utils/paywall.js'
import { layout } from '../../utils/layout.js'

export default {
  name: 'SettingsPage',

  props: {
    f7router: Object,
  },

  data() {
    return {
      appVersion: __APP_VERSION__,
      groups: [
        [
          { id: 'ai', route: '/settings/ai/', icon: 'sparkles' },
          { id: 'appearance', route: '/settings/appearance/', icon: 'letter-case' },
          { id: 'feeds', route: '/settings/feeds/', icon: 'rss' },
        ],
        [
          { id: 'sync', route: '/settings/sync/', icon: 'cloud' },
          // A browser is signed in to newspapers already.
          ...(isPaywallSupported()
            ? [{ id: 'paywall', route: '/settings/paywall/', icon: 'lock-open' }]
            : []),
          { id: 'data', route: '/settings/data/', icon: 'transfer' },
          { id: 'advanced', route: '/settings/advanced/', icon: 'tool' },
        ],
      ],
    }
  },

  mounted() {
    f7ready(() => f7.on('tabShow', this.fillDetail))
  },

  beforeUnmount() {
    f7.off('tabShow', this.fillDetail)
  },

  methods: {
    /** Two columns with an empty second one would look broken, so the first topic opens. */
    fillDetail(tab) {
      if (tab?.id !== 'view-settings' || !layout.wide || this.f7router.history.length > 1) return
      this.f7router.navigate('/settings/appearance/', { animate: false, reloadDetail: true })
    },
  },
}
</script>
