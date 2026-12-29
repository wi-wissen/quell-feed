<!--
  Everything that opens over a page: on a phone a sheet from below, in a big window beside the
  button it belongs to, or in the middle. The browser's own <dialog>: it keeps the focus inside,
  closes with Escape and lies above everything else.
-->
<template>
  <dialog
    ref="dialog"
    :class="[
      'app-dialog fixed m-0 max-h-[85dvh] border bg-raised p-0 text-ink shadow-2xl',
      place === 'sheet' &&
        'app-dialog--sheet inset-x-0 top-auto bottom-0 w-full max-w-none rounded-t-3xl border-x-0 border-b-0 pb-safe',
      place === 'center' && 'inset-0 m-auto h-fit w-[min(26rem,calc(100vw-2.5rem))] rounded-3xl',
      place === 'beside' && 'w-72 rounded-2xl',
      place !== 'beside' && 'app-dialog--dimmed',
    ]"
    :style="style"
    :aria-label="label || undefined"
    @cancel.prevent="$emit('close')"
    @pointerdown="isPressed = true"
    @click="onClick"
    @touchstart.passive="onTouchStart"
    @touchmove.passive="onTouchMove"
    @touchend.passive="onTouchEnd"
  >
    <template v-if="open">
      <div
        v-if="place === 'sheet'"
        class="mx-auto mt-2.5 h-1 w-9 rounded-full bg-ink/20"
        aria-hidden="true"
      ></div>
      <slot></slot>
    </template>
  </dialog>
</template>

<script>
import { layout } from '../../utils/layout.js'

const GAP = 6
const MARGIN = 10
const DRAG_FAR = 80

export default {
  name: 'AppDialog',

  props: {
    open: { type: Boolean, default: false },
    label: { type: String, default: '' },
    // See anchorOf() in ui.js.
    anchor: { type: Object, default: null },
    // A question stands in the middle on every screen.
    centered: { type: Boolean, default: false },
  },

  emits: ['close'],

  data() {
    return { style: null, drag: null }
  },

  computed: {
    place() {
      if (this.centered) return 'center'
      if (!layout.wide) return 'sheet'
      return this.anchor ? 'beside' : 'center'
    },
  },

  watch: {
    open: 'update',
  },

  mounted() {
    this.update()
  },

  created() {
    this.isPressed = false
  },

  methods: {
    async update() {
      this.isPressed = false
      this.style = null
      await this.$nextTick()
      const { dialog } = this.$refs
      if (!dialog || dialog.open === this.open) return
      if (!this.open) {
        dialog.close?.()
        return
      }
      dialog.showModal?.()
      if (this.place === 'beside') this.placeBeside(dialog)
    },

    /** Below its button, along the right edge of it, but never out of the window. */
    placeBeside({ offsetWidth: width, offsetHeight: height }) {
      const { left, right, top, bottom } = this.anchor
      const x = left === right ? left : right - width
      const isBelow = bottom + GAP + height + MARGIN < window.innerHeight
      const y = isBelow ? bottom + GAP : top - GAP - height
      this.style = {
        left: `${Math.min(Math.max(MARGIN, x), window.innerWidth - width - MARGIN)}px`,
        top: `${Math.max(MARGIN, y)}px`,
      }
    },

    /**
     * A click beside it hits the dialog itself, though outside its box. The finger whose long
     * press opened it also ends in a click here, and that one does not count.
     */
    onClick(event) {
      if (!this.isPressed || event.target !== this.$refs.dialog) return
      const { left, right, top, bottom } = this.$refs.dialog.getBoundingClientRect()
      const { clientX: x, clientY: y } = event
      if (x < left || x > right || y < top || y > bottom) this.$emit('close')
    },

    onTouchStart(event) {
      const isAtTop = this.$refs.dialog.scrollTop <= 0
      this.drag = this.place === 'sheet' && isAtTop ? { from: event.touches[0].clientY, by: 0 } : null
    },
    onTouchMove(event) {
      if (!this.drag) return
      this.drag.by = Math.max(0, event.touches[0].clientY - this.drag.from)
      this.style = { transform: `translateY(${this.drag.by}px)`, transition: 'none' }
    },
    onTouchEnd() {
      if (!this.drag) return
      if (this.drag.by > DRAG_FAR) this.$emit('close')
      this.style = null
      this.drag = null
    },
  },
}
</script>
