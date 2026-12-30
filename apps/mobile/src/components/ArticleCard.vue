<!--
  One article in a list. Swiping left does what the list is for: save in the feeds, archive in
  the reading list, take back in the archive. Swiping right shares, in every list. Nothing here
  deletes by gesture: that would remove a link from every device, and there is no undo.
-->
<template>
  <SwipeRow
    :left="{ icon: quickAction.icon, tone: 'bg-success text-page', run: quickAction.run }"
    :right="{ icon: 'share-2', tone: 'bg-accent text-on-accent', run: onShare }"
  >
    <article
      ref="card"
      :class="[
        'article-card group relative flex gap-4 px-5 py-4',
        !article.isRead && 'is-unread',
        isOpen ? 'bg-surface' : 'hover:bg-ink/3 active:bg-ink/5',
        quelled && 'opacity-55',
      ]"
    >
      <div class="flex min-w-0 flex-1 flex-col">
        <div class="flex items-center gap-2 text-sm text-muted">
          <AppIcon v-if="isLink" name="link" class="text-lg" />
          <span
            v-else
            class="grid size-5 flex-none place-items-center rounded-md text-[0.6875rem] font-bold text-[#fff]"
            :style="{ background: sourceColor }"
            aria-hidden="true"
            >{{ sourceInitial }}</span
          >
          <span class="truncate">{{ sourceLabel }}</span>
        </div>
        <h2
          :class="[
            'mt-1.5 line-clamp-3 text-[1.0625rem] leading-snug text-pretty wrap-break-word roomy:text-xl',
            article.isRead ? 'text-muted' : 'font-semibold',
          ]"
        >
          <!-- The link covers the whole card; the buttons lie above it. -->
          <RouterLink
            :to="path"
            :replace="layout.listBeside && Boolean($route.params.articleId)"
            :aria-current="isOpen ? 'page' : undefined"
            class="after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-accent"
            >{{ article.title }}</RouterLink
          >
        </h2>
        <p
          v-if="article.description"
          class="mt-1 line-clamp-2 hidden text-[0.9375rem] text-pretty text-muted wide:[display:-webkit-box]"
        >
          {{ article.description }}
        </p>
        <div class="mt-auto flex h-10 items-center text-sm text-muted">
          <span class="mr-auto truncate">
            {{ timeAgo }}<template v-if="minutes"> · {{ $t('article.minutes', { n: minutes }) }}</template
            ><template v-if="quelled"> · {{ $t('article.quelled') }}</template>
          </span>
        </div>
      </div>

      <div class="flex flex-none flex-col items-end justify-between">
        <img
          v-if="article.image && !imageFailed"
          :src="article.image"
          alt=""
          loading="lazy"
          class="h-20 w-28 rounded-xl bg-surface object-cover roomy:h-28 roomy:w-44"
          @error="imageFailed = true"
        />
        <!-- The swipe's verb, as a button: nobody has to discover the gesture. -->
        <div class="relative -mr-2.5 -mb-1.5 flex text-muted">
          <IconButton
            :class="quickAction.pressed && 'text-accent'"
            :icon="quickAction.icon"
            :label="quickAction.label"
            :aria-pressed="quickAction.pressed"
            class="size-10"
            @click="quickAction.run"
          />
          <IconButton icon="dots" :label="$t('article.more')" class="size-10" @click="openActionMenu" />
        </div>
      </div>
    </article>
  </SwipeRow>
</template>

<script>
import { relativeTime } from '@quell-feed/core/time.js'
import { layout } from '../utils/layout.js'
import { shareArticle } from '../utils/share.js'
import { bindLongPress } from '../utils/longPress.js'
import { toggleArchiveWithUndo } from '../utils/archiveUndo.js'
import { openMenu } from '../utils/ui.js'
import SwipeRow from './ui/SwipeRow.vue'
import { readingMinutes } from '@quell-feed/core/readingTime.js'

// Every one of them carries white text at 4.5:1 or better.
const SOURCE_COLORS = ['#3f6f6c', '#b3261e', '#33588a', '#8a4b1c', '#7a3b4e', '#5b4b9a', '#4d6b2f']

export default {
  name: 'ArticleCard',

  components: { SwipeRow },

  props: {
    article: {
      type: Object,
      required: true,
    },
    sourceLabel: {
      type: String,
      default: '',
    },
    // True when the list shows this article although the AI filter quelled it — the
    // card renders dimmed, tagged, and offers "unquell" in the hold menu. A prop, not
    // read off the article, because only the Feed tab renders quelled state at all.
    quelled: {
      type: Boolean,
      default: false,
    },
    // Which list the card sits in: 'feed', 'saved' or 'archive'.
    context: {
      type: String,
      default: 'feed',
    },
  },

  data() {
    return { layout, imageFailed: false }
  },

  computed: {
    isLink() {
      return !this.article.feedId
    },
    path() {
      return `/article/${encodeURIComponent(this.article.id)}`
    },
    /** Open right beside this list. */
    isOpen() {
      return this.layout.listBeside && this.$route.params.articleId === this.article.id
    },
    sourceInitial() {
      return Array.from(this.sourceLabel.trim())[0]?.toUpperCase() || '?'
    },
    // Derived from the name, so a source keeps its colour everywhere and forever.
    sourceColor() {
      let hash = 0
      for (const char of this.sourceLabel) hash = (hash * 31 + char.codePointAt(0)) % 9973
      return SOURCE_COLORS[hash % SOURCE_COLORS.length]
    },
    // Known only for articles whose text is on the device.
    minutes() {
      return readingMinutes(this.article.cachedHtml)
    },
    quickAction() {
      if (this.context === 'feed') {
        return {
          icon: this.article.isSaved ? 'bookmark-filled' : 'bookmark',
          label: this.$t(this.article.isSaved ? 'article.unsave' : 'article.save'),
          pressed: this.article.isSaved,
          run: this.onToggleSave,
        }
      }
      const archived = this.context === 'archive'
      return {
        icon: archived ? 'arrow-back-up' : 'archive',
        label: this.$t(archived ? 'article.unarchive' : 'article.archive'),
        run: this.onToggleArchive,
      }
    },
    timeAgo() {
      return relativeTime(this.article.publishedAt, this.$t.bind(this))
    },
  },

  watch: {
    // The cards get smaller when the list steps aside, so the opened one has moved.
    async isOpen(isOpen) {
      if (!isOpen) return
      await this.$nextTick()
      this.$refs.card.scrollIntoView?.({ block: 'nearest' })
    },
  },

  created() {
    this.unbindLongPress = null
  },

  mounted() {
    this.unbindLongPress = bindLongPress(this.$refs.card, this.openActionMenu)
  },

  beforeUnmount() {
    this.unbindLongPress?.()
  },

  methods: {
    onToggleSave() {
      return this.$store.toggleSave(this.article.id)
    },
    onToggleRead() {
      const { id, isRead } = this.article
      return isRead ? this.$store.markUnread(id) : this.$store.markRead(id)
    },
    onToggleArchive() {
      return toggleArchiveWithUndo(this.$store, this.$t.bind(this), this.article)
    },
    onShare() {
      return shareArticle(this.article)
    },

    /**
     * Everything one can do with the article, for those who do not know that a card can be
     * swiped. A link has no "remove from list": it is always on it, so removing is deleting.
     */
    openActionMenu(event) {
      const { article } = this
      const items = [
        !this.isLink &&
          !article.isSaved && { label: this.$t('article.save'), icon: 'bookmark', run: this.onToggleSave },
        {
          label: this.$t(article.isArchived ? 'article.unarchive' : 'article.archive'),
          icon: article.isArchived ? 'arrow-back-up' : 'archive',
          run: this.onToggleArchive,
        },
        {
          label: this.$t(article.isRead ? 'article.markUnread' : 'article.markRead'),
          icon: article.isRead ? 'circle-dot' : 'check',
          run: this.onToggleRead,
        },
        { label: this.$t('article.share'), icon: 'share-2', run: this.onShare },
        {
          label: this.$t('article.openInBrowser'),
          icon: 'external-link',
          run: () => window.open(article.url, '_blank'),
        },
        this.quelled && {
          label: this.$t('article.unquell'),
          icon: 'eye',
          run: () => this.$store.unquellArticle(article.id),
        },
      ].filter(Boolean)
      if (this.isLink) {
        items.push(null, {
          label: this.$t('article.delete'),
          icon: 'trash',
          danger: true,
          run: () => this.$store.removeArticle(article.id),
        })
      } else if (article.isSaved) {
        items.push(null, {
          label: this.$t('article.removeFromList'),
          icon: 'trash',
          danger: true,
          run: this.onToggleSave,
        })
      }
      // From its button the menu opens beside it, from a click with the right button there.
      const button = event.type === 'click' ? event.currentTarget : null
      openMenu({ title: article.title, items, anchor: button || event })
    },
  },
}
</script>
