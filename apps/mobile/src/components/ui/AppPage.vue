<!--
  A page: its bar at the top, its own scrolling, and the two gestures of a phone (pull down to
  refresh, on iOS pull from the edge to go back).
-->
<template>
  <section
    ref="page"
    :class="[
      'absolute inset-0 overflow-x-hidden overflow-y-auto overscroll-contain bg-page',
      isRoot ? 'z-0' : 'z-20',
    ]"
    @scroll.passive="onScroll"
    @touchstart.passive="onTouchStart"
    @touchmove.passive="onTouchMove"
    @touchend.passive="onTouchEnd"
    @touchcancel.passive="onTouchEnd"
  >
    <header
      :class="[
        'sticky top-0 z-10 bg-page pt-safe transition-transform duration-200',
        isScrolled && 'border-b',
        isHeadHidden && '-translate-y-full',
      ]"
    >
      <slot name="head">
        <div
          :class="[
            'mx-auto flex items-center gap-1 px-2',
            isRoot ? 'h-16 wide:h-20' : 'h-14 wide:h-20',
            width,
          ]"
        >
          <IconButton
            v-if="showsBack"
            :icon="layout.listBeside ? 'x' : 'arrow-left'"
            :label="$t(layout.listBeside ? 'article.close' : 'common.back')"
            @click="back"
          />
          <slot name="start"></slot>
          <h1
            :class="[
              'min-w-0 flex-1 truncate',
              showsBack ? 'text-lg font-semibold' : 'px-3 text-2xl font-bold tracking-tight',
              isRoot && 'wide:text-3xl',
            ]"
          >
            {{ title }}
          </h1>
          <slot name="actions"></slot>
        </div>
      </slot>
    </header>

    <div
      v-if="pull > 0 || refreshing"
      class="pointer-events-none absolute inset-x-0 z-10 flex justify-center"
      :style="{ top: `${(refreshing ? PULL_FAR : pull) + 24}px`, opacity: refreshing ? 1 : pull / PULL_FAR }"
    >
      <span class="grid size-10 place-items-center rounded-full border bg-raised text-accent shadow-md">
        <AppSpinner v-if="refreshing" />
        <AppIcon v-else name="refresh" :style="{ rotate: `${pull * 3}deg` }" />
      </span>
    </div>

    <div
      :class="[
        'mx-auto w-full',
        width,
        !isBare && 'px-5',
        isRoot
          ? 'pb-[calc(5rem+env(safe-area-inset-bottom))]'
          : 'pb-[calc(3rem+env(safe-area-inset-bottom))]',
      ]"
    >
      <slot></slot>
    </div>
    <slot name="fixed"></slot>
    <span
      v-if="isIos && showsBack"
      class="fixed inset-y-0 left-0 z-20 w-4 touch-none"
      @touchmove.passive="onEdgeMove"
    ></span>
  </section>
</template>

<script>
import { Capacitor } from '@capacitor/core'
import AppSpinner from './AppSpinner.vue'
import IconButton from './IconButton.vue'
import { goBack } from '../../router.js'
import { layout } from '../../utils/layout.js'

const PULL_FAR = 64
// Nobody means the bar when the thumb slips by a few pixels.
const SCROLL_JITTER = 6
const HEAD_HEIGHT = 56

export default {
  name: 'AppPage',

  components: { AppSpinner, IconButton },

  props: {
    title: { type: String, default: '' },
    // One of the tabs: it has the tab bar below and nothing to go back to.
    isRoot: { type: Boolean, default: false },
    // Beside its list, in a wide window, the way back is not needed.
    besideList: { type: Boolean, default: false },
    // Gives pulling down a meaning. A promise: the arrow turns until it is settled.
    refresh: { type: Function, default: null },
    // For reading: the bar leaves on the way down and is back on the way up.
    hidesHead: { type: Boolean, default: false },
    width: { type: String, default: 'max-w-2xl' },
    // Contents that reach from edge to edge bring their own margins.
    isBare: { type: Boolean, default: false },
  },

  data() {
    return {
      layout,
      isScrolled: false,
      isHeadHidden: false,
      pull: 0,
      refreshing: false,
      isIos: Capacitor.getPlatform() === 'ios',
    }
  },

  computed: {
    showsBack() {
      return !this.isRoot && !(this.besideList && this.layout.wide)
    },
  },

  created() {
    this.PULL_FAR = PULL_FAR
    this.top = 0
    this.pullStart = null
  },

  // The lists stay alive behind an article, but a browser forgets how far they were scrolled.
  activated() {
    this.$refs.page.scrollTop = this.top
  },

  methods: {
    back() {
      goBack()
    },

    onScroll() {
      const top = Math.max(0, this.$refs.page.scrollTop)
      const moved = top - this.top
      if (this.hidesHead && Math.abs(moved) > SCROLL_JITTER) {
        this.isHeadHidden = moved > 0 && top > HEAD_HEIGHT
      }
      this.isScrolled = top > 4
      this.top = top
    },

    onTouchStart(event) {
      const isAtTop = this.$refs.page.scrollTop <= 0
      this.pullStart = this.refresh && isAtTop && !this.refreshing ? event.touches[0].clientY : null
    },
    onTouchMove(event) {
      if (this.pullStart === null) return
      // Half as fast as the finger: it should feel like pulling.
      const pull = (event.touches[0].clientY - this.pullStart) / 2
      this.pull = this.$refs.page.scrollTop <= 0 ? Math.min(Math.max(0, pull), PULL_FAR * 1.4) : 0
    },
    async onTouchEnd() {
      const isFar = this.pull >= PULL_FAR
      this.pull = 0
      this.pullStart = null
      if (!isFar) return
      this.refreshing = true
      try {
        await this.refresh()
      } finally {
        this.refreshing = false
      }
    },

    onEdgeMove(event) {
      if (event.touches[0].clientX < 60 || this.isLeaving) return
      this.isLeaving = true
      this.back()
    },

    /** For the reading view, which follows the voice. */
    scrollTo(top) {
      this.$refs.page.scrollTo({ top, behavior: 'smooth' })
    },
  },
}
</script>
