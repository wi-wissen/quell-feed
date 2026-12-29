<!--
  Swiping a row to either side shows what will happen, and does it once the finger is far
  enough. Let go earlier, and nothing has happened.

  `left` and `right`: `{ icon, tone, run }`, for the finger moving that way.
-->
<template>
  <div
    class="relative touch-pan-y overflow-hidden"
    @pointerdown="onDown"
    @pointermove="onMove"
    @pointerup="onUp"
    @pointercancel="reset"
    @click.capture="onClick"
  >
    <div
      v-if="side"
      :class="[
        'absolute inset-0 flex items-center px-7 transition-colors duration-150',
        offset > 0 ? 'justify-start' : 'justify-end',
        isFar ? side.tone : 'bg-surface text-muted',
      ]"
      aria-hidden="true"
    >
      <AppIcon :name="side.icon" :class="['text-2xl transition-transform', isFar && 'scale-120']" />
    </div>
    <div
      :class="['relative bg-page', !isDragging && 'transition-transform duration-200']"
      :style="offset ? { transform: `translateX(${offset}px)` } : null"
    >
      <slot></slot>
    </div>
  </div>
</template>

<script>
const START_PX = 12
const FAR_PX = 88

export default {
  name: 'SwipeRow',

  props: {
    left: { type: Object, default: null },
    right: { type: Object, default: null },
  },

  data() {
    return { offset: 0, isDragging: false }
  },

  computed: {
    side() {
      if (!this.offset) return null
      return this.offset > 0 ? this.right : this.left
    },
    isFar() {
      return Math.abs(this.offset) >= FAR_PX
    },
  },

  created() {
    this.start = null
    this.justSwiped = false
  },

  methods: {
    onDown(event) {
      this.justSwiped = false
      this.start = event.pointerType === 'mouse' ? null : { x: event.clientX, y: event.clientY }
    },
    onMove(event) {
      if (!this.start) return
      const moved = event.clientX - this.start.x
      if (!this.isDragging) {
        if (Math.abs(event.clientY - this.start.y) > START_PX) this.start = null
        if (!this.start || Math.abs(moved) < START_PX) return
        this.isDragging = true
        event.currentTarget.setPointerCapture?.(event.pointerId)
      }
      const isAllowed = moved > 0 ? this.right : this.left
      // Past the point where it counts the row holds back.
      const beyond = Math.max(0, Math.abs(moved) - FAR_PX * 1.3)
      this.offset = isAllowed ? moved - Math.sign(moved) * beyond * 0.7 : 0
    },
    onUp() {
      const action = this.isDragging && this.isFar ? this.side : null
      this.justSwiped = this.isDragging
      this.reset()
      action?.run()
    },
    reset() {
      this.start = null
      this.isDragging = false
      this.offset = 0
    },
    onClick(event) {
      if (!this.justSwiped) return
      this.justSwiped = false
      event.stopPropagation()
      event.preventDefault()
    },
  },
}
</script>
