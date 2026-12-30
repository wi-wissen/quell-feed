<template>
  <AppPage beside-list :title="$t('settings.sections.sync.title')">
    <!-- The text of each row is the point of this page: they are not interchangeable, and
         each says in one sentence what it does and what it cannot do. -->
    <SettingsGroup>
      <SettingsRow
        v-for="target in targets"
        :key="target.id"
        :to="target.route"
        :icon="target.icon"
        :icon-class="target.enabled ? 'text-success' : 'text-muted'"
        :title="$t(`settings.syncIndex.${target.id}.title`)"
        :text="$t(`settings.syncIndex.${target.id}.subtitle`)"
        :value="target.enabled ? $t('settings.syncIndex.on') : ''"
      />
      <template v-if="!isWebApp" #hint>
        <p>{{ $t('settings.syncIndex.difference') }}</p>
        <p>{{ $t('settings.syncIndex.hint') }}</p>
      </template>
    </SettingsGroup>
    <SettingsGroup
      v-if="!isWebApp"
      :title="$t('settings.transfer.title')"
      :hint="$t('settings.transfer.hint')"
    />
  </AppPage>
</template>

<script>
import { isWebApp } from '../../utils/target.js'

export default {
  name: 'SyncSettings',

  data() {
    return { isWebApp }
  },

  computed: {
    targets() {
      const server = {
        id: 'server',
        route: '/settings/sync/server',
        icon: 'server-2',
        enabled: this.$store.serverConnected,
      }
      // A website may not talk to other servers; there the own one is the only choice.
      if (isWebApp) return [server]
      return [
        server,
        {
          id: 'webdav',
          route: '/settings/sync/webdav',
          icon: 'cloud',
          enabled: this.$store.settings.webdav.enabled,
        },
        {
          id: 'instapaper',
          route: '/settings/sync/instapaper',
          icon: 'instapaper',
          enabled: this.$store.instapaperConnected,
        },
        {
          id: 'karakeep',
          route: '/settings/sync/karakeep',
          icon: 'karakeep',
          enabled: this.$store.settings.karakeep.enabled,
        },
        {
          id: 'linkwarden',
          route: '/settings/sync/linkwarden',
          icon: 'linkwarden',
          enabled: this.$store.settings.linkwarden.enabled,
        },
      ]
    },
  },
}
</script>
