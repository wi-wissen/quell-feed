<!-- Name, version and slogan: at the foot of the navigation in a wide window, on the settings
     page on a phone. -->
<template>
  <p class="text-sm text-muted">
    <strong>Quell Feed</strong> · {{ version }}<br />
    {{ $t('settings.tagline') }}
  </p>
</template>

<script>
export default {
  name: 'AppVersion',

  created() {
    this.version = __APP_VERSION__
  },
}
</script>
