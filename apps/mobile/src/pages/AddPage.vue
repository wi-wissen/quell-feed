<!-- One place to add something, whichever of the two it is. -->
<template>
  <AppPage :title="$t('add.title')" width="max-w-xl">
    <SegmentedControl
      class="mt-1"
      :model-value="kind"
      :label="$t('add.title')"
      :options="[
        { value: 'link', label: $t('add.link') },
        { value: 'feed', label: $t('add.feed') },
      ]"
      @update:model-value="$router.replace(`/add/${$event}`)"
    />
    <AddLinks v-if="kind === 'link'" />
    <AddFeed v-else :initial-url="initialUrl" />
  </AppPage>
</template>

<script>
import AddFeed from '../components/AddFeed.vue'
import AddLinks from '../components/AddLinks.vue'

export default {
  name: 'AddPage',

  components: { AddFeed, AddLinks },

  props: {
    // 'link' or 'feed'
    kind: { type: String, required: true },
    // Set when an address shared from another app looked like a feed.
    initialUrl: { type: String, default: '' },
  },
}
</script>
