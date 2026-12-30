<!--
  One article in a list. Swiping left does what the list is for: save in the feeds, archive in
  the reading list, take back in the archive. Swiping right shares, in every list. Nothing here
  deletes by gesture: that takes a button, and can be taken back.
-->
<template>
  <SwipeRow
    :left="{ icon: quickAction.icon, tone: 'bg-success text-page', run: quickAction.run }"
    :right="{ icon: 'share-2', tone: 'bg-accent text-on-accent', run: onShare }"
  >
    <article
      ref="card"
      :class="[
        'article-card group relative px-4 py-3 roomy:px-5 roomy:py-4',
        !article.isRead && 'is-unread',
        isOpen ? 'bg-surface' : 'hover:bg-ink/3 active:bg-ink/5',
        quelled && 'opacity-55',
      ]"
    >
      <div class="flex gap-3 roomy:gap-5">
        <div class="min-w-0 flex-1">
          <div class="flex items-center text-[0.8125rem] text-muted">
            <AppIcon v-if="isLink" name="link" class="mr-1.5 text-base" />
            <span
              v-else
              class="mr-1.5 grid size-4 flex-none place-items-center rounded text-[0.625rem] font-bold text-[#fff]"
              :style="{ background: sourceColor }"
              aria-hidden="true"
              >{{ sourceInitial }}</span
            >
            <span class="truncate">{{ sourceLabel }}</span>
            <span class="flex-none whitespace-pre">
              · {{ timeAgo
              }}<span v-if="minutes" class="in-data-beside:hidden">
                · {{ $t('article.minutesShort', { n: minutes }) }}</span
              ><template v-if="quelled"> · {{ $t('article.quelled') }}</template></span
            >
            <AppIcon
              v-if="article.isFavorite"
              name="star-filled"
              :label="$t('article.isFavorite')"
              class="ml-1.5 hidden text-sm text-star mouse:block"
            />
          </div>
          <h2
            :class="[
              'mt-1 truncate text-base leading-snug roomy:text-xl',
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
          <!-- Always two lines high, so that all cards are equally high. -->
          <p
            class="mt-1 line-clamp-2 hidden min-h-[2lh] text-[0.9375rem] text-pretty text-muted roomy:[display:-webkit-box]"
          >
            {{ article.description }}
          </p>
          <!-- With a mouse they appear over the card it points at and cost no room. A finger
               points at nothing, so there they have a line of their own. -->
          <div
            class="relative z-1 -mb-2 -ml-3 flex text-muted mouse:absolute mouse:top-1 mouse:right-2 mouse:m-0 mouse:rounded-full mouse:border mouse:bg-raised mouse:px-0.5 mouse:text-ink mouse:opacity-0 mouse:shadow-sm mouse:transition-opacity mouse:group-focus-within:opacity-100 mouse:group-hover:opacity-100"
          >
            <IconButton
              v-for="action in quickActions"
              :key="action.icon"
              :class="['mouse:size-8!', action.class]"
              :icon="action.icon"
              :label="action.label"
              :aria-pressed="action.pressed"
              @click="action.run"
            />
            <IconButton
              icon="dots"
              :label="$t('article.more')"
              class="mouse:size-8!"
              @click="openActionMenu"
            />
          </div>
        </div>
        <img
          v-if="article.image && !imageFailed"
          :src="article.image"
          alt=""
          loading="lazy"
          class="h-16 w-20 flex-none rounded-lg mouse:h-11 mouse:w-14 bg-surface object-cover roomy:h-24! roomy:w-36! roomy:rounded-xl"
          @error="imageFailed = true"
        />
      </div>
    </article>
  </SwipeRow>
</template>

<script>
import { relativeTime } from '@quell-feed/core/time.js'
import { layout } from '../utils/layout.js'
import { shareArticle } from '../utils/share.js'
import { bindLongPress } from '../utils/longPress.js'
import { deleteArticle, toggleArchive } from '../utils/articleActions.js'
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
    /** What lies on the card itself, in the same order everywhere. */
    quickActions() {
      const { isFavorite, isSaved } = this.article
      return [
        {
          icon: isFavorite ? 'star-filled' : 'star',
          label: this.$t(isFavorite ? 'article.unfavorite' : 'article.favorite'),
          pressed: Boolean(isFavorite),
          class: isFavorite && 'text-star',
          run: () => this.$store.toggleFavorite(this.article.id),
        },
        { ...this.quickAction, class: this.quickAction.pressed && 'text-accent' },
        // In a feed there is nothing to delete, the next refresh would bring it back.
        this.context !== 'feed' &&
          isSaved && {
            icon: 'trash',
            label: this.$t(this.isLink ? 'article.delete' : 'article.removeFromList'),
            run: this.onDelete,
          },
      ].filter(Boolean)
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
      return toggleArchive(this.$store, this.$t.bind(this), this.article)
    },
    onDelete() {
      return deleteArticle(this.$store, this.$t.bind(this), this.article)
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
          run: this.onDelete,
        })
      } else if (article.isSaved) {
        items.push(null, {
          label: this.$t('article.removeFromList'),
          icon: 'trash',
          danger: true,
          run: this.onDelete,
        })
      }
      // From its button the menu opens beside it, from a click with the right button there.
      const button = event.type === 'click' ? event.currentTarget : null
      openMenu({ title: article.title, items, anchor: button || event })
    },
  },
}
</script>
