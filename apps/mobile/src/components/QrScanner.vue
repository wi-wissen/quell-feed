<!-- Reads the QR code of quellfeed.de/setup. The pictures stay on the device. -->
<template>
  <div class="flex flex-col items-center p-6 text-center">
    <h2 class="font-semibold">{{ $t('scanner.title') }}</h2>
    <div
      class="relative mt-4 aspect-square w-full max-w-[min(24rem,55dvh)] overflow-hidden rounded-2xl bg-surface"
    >
      <video
        ref="video"
        autoplay
        muted
        playsinline
        :aria-label="$t('scanner.hint')"
        class="size-full object-cover"
      ></video>
      <div v-if="!isRunning && !error" class="absolute inset-0 grid place-items-center">
        <AppSpinner />
      </div>
    </div>
    <p class="mt-4 text-sm text-muted" role="status">
      {{ $t(`scanner.${error || (isForeign ? 'foreign' : 'hint')}`) }}
    </p>
    <AppButton class="mt-5 w-full" @click="$emit('close')">{{ $t('common.cancel') }}</AppButton>
  </div>
</template>

<script>
import AppButton from './ui/AppButton.vue'
import AppSpinner from './ui/AppSpinner.vue'
import { createFrameReader, isSetupCode, loadJsQR, openCamera } from '../utils/qrCode.js'

// Reading takes a phone a moment. The pause keeps the picture moving and the phone cool.
const PAUSE_MS = 150

export default {
  name: 'QrScanner',

  components: { AppButton, AppSpinner },

  emits: ['found', 'close'],

  data() {
    return {
      isRunning: false,
      // A QR code, but not one of ours.
      isForeign: false,
      // 'denied' or 'failed'.
      error: '',
    }
  },

  created() {
    this.stream = null
    this.timer = null
    this.isGone = false
  },

  async mounted() {
    try {
      const [stream, { default: jsQR }] = await Promise.all([this.start(), loadJsQR()])
      if (this.isGone) return
      this.read = createFrameReader(jsQR)
      this.$refs.video.srcObject = stream
      await this.$refs.video.play()
      this.isRunning = true
      this.look()
    } catch (err) {
      if (this.isGone) return
      console.warn('[scanner] no camera:', err.name, err.message)
      this.stop()
      this.error = err.name === 'NotAllowedError' ? 'denied' : 'failed'
    }
  },

  beforeUnmount() {
    this.isGone = true
    this.stop()
  },

  methods: {
    async start() {
      this.stream = await openCamera()
      // Closed while the phone was still asking.
      if (this.isGone) this.stop()
      return this.stream
    },
    stop() {
      clearTimeout(this.timer)
      this.stream?.getTracks().forEach(track => track.stop())
      this.stream = null
    },
    look() {
      if (this.isGone) return
      const text = this.read(this.$refs.video)
      if (text && isSetupCode(text)) {
        this.stop()
        this.$emit('found', text)
        return
      }
      if (text) this.isForeign = true
      this.timer = setTimeout(this.look, PAUSE_MS)
    },
  },
}
</script>
