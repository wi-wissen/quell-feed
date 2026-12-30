<!-- Draws what ui.js is asked for. Once, in App.vue. -->
<template>
  <AppDialog
    :open="Boolean(ui.menu)"
    :label="menu.title || $t('article.more')"
    :anchor="menu.anchor"
    @close="ui.menu = null"
  >
    <p v-if="menu.title" class="mx-5 mt-4 mb-2 line-clamp-2 text-sm text-muted">{{ menu.title }}</p>
    <div class="p-2" role="menu">
      <template v-for="(item, index) in menu.items" :key="index">
        <hr v-if="!item" class="mx-3 my-1.5" />
        <button
          v-else
          type="button"
          role="menuitem"
          :class="[
            'flex min-h-12 w-full items-center gap-3.5 rounded-xl px-3 text-left hover:bg-ink/6 active:bg-ink/10 wide:min-h-10 wide:text-[0.9375rem]',
            item.danger && 'text-danger',
            item.isActive && 'font-semibold',
          ]"
          @click="choose(item)"
        >
          <AppIcon :name="item.icon" :class="item.danger ? '' : 'text-muted'" />
          <span class="flex-1">{{ item.label }}</span>
          <AppIcon v-if="item.isActive" name="check" class="text-accent" />
        </button>
      </template>
    </div>
  </AppDialog>

  <AppDialog :open="Boolean(ui.question)" :label="question.title" centered @close="answer(false)">
    <div class="p-6">
      <h2 class="text-lg font-semibold">{{ question.title }}</h2>
      <p class="mt-2 break-words whitespace-pre-line text-muted">{{ question.text }}</p>
      <textarea
        v-if="question.value !== undefined"
        v-model="answerText"
        autofocus
        rows="4"
        :aria-label="question.title"
        class="mt-4 block w-full resize-y rounded-xl border border-transparent bg-surface px-4 py-3 focus:border-accent focus:bg-page focus:outline-none"
      ></textarea>
      <div class="mt-6 flex justify-end gap-2">
        <AppButton @click="answer(false)">{{ $t('common.cancel') }}</AppButton>
        <AppButton
          :look="question.danger ? 'soft' : 'fill'"
          :class="question.danger && 'text-danger'"
          @click="answer(true)"
        >
          {{ question.confirmLabel || question.title }}
        </AppButton>
      </div>
    </div>
  </AppDialog>

  <AppDialog :open="Boolean(ui.share)" :label="$t('share.title')" @close="ui.share = null">
    <div class="flex flex-col items-center p-6 text-center">
      <h2 class="font-semibold">{{ $t('share.title') }}</h2>
      <!-- White in every theme: a scanner needs dark on light. -->
      <img
        v-if="share.qr"
        :src="share.qr"
        :alt="$t('share.scanHint')"
        class="mt-4 aspect-square w-full max-w-60 rounded-2xl bg-[#fff] p-3"
      />
      <p class="mt-3 text-sm text-muted">{{ $t('share.scanHint') }}</p>
      <p class="is-readable mt-3 text-sm break-all">{{ share.url }}</p>
      <div class="mt-5 grid w-full gap-2">
        <AppButton look="fill" @click="copyLink(share.url, $t)">{{ $t('share.copy') }}</AppButton>
        <AppButton @click="ui.share = null">{{ $t('share.close') }}</AppButton>
      </div>
    </div>
  </AppDialog>

  <!-- A popover, because only that can lie above an open dialog. -->
  <div
    ref="toast"
    popover="manual"
    role="status"
    class="fixed inset-x-0 top-auto bottom-[calc(5.5rem+env(safe-area-inset-bottom))] m-0 mx-auto w-fit max-w-[calc(100vw-2rem)] rounded-2xl bg-fill text-on-fill shadow-xl wide:bottom-8"
  >
    <div v-if="ui.toast" class="flex min-h-12 items-center gap-2 px-5 text-[0.9375rem]">
      <span class="py-3 whitespace-pre-line">{{ ui.toast.text }}</span>
      <button
        v-if="ui.toast.action"
        type="button"
        class="-mr-3 min-h-11 px-3 font-semibold underline"
        @click="undo"
      >
        {{ ui.toast.action.label }}
      </button>
    </div>
  </div>
</template>

<script>
import AppButton from './AppButton.vue'
import AppDialog from './AppDialog.vue'
import { copyLink } from '../../utils/share.js'
import { hideToast, ui } from '../../utils/ui.js'

export default {
  name: 'AppOverlays',

  components: { AppButton, AppDialog },

  data() {
    // The last contents stay while a dialog fades out.
    return { ui, menu: {}, question: {}, share: {}, answerText: '' }
  },

  watch: {
    'ui.menu'(menu) {
      if (menu) this.menu = menu
    },
    'ui.question'(question) {
      if (!question) return
      this.question = question
      this.answerText = question.value || ''
    },
    'ui.share'(share) {
      if (share) this.share = share
    },
    'ui.toast'(toast) {
      const el = this.$refs.toast
      if (el.matches(':popover-open')) el.hidePopover()
      if (toast) el.showPopover()
    },
  },

  methods: {
    copyLink,
    choose(item) {
      this.ui.menu = null
      item.run()
    },
    answer(yes) {
      const isText = this.question.value !== undefined
      this.question.resolve?.(isText ? (yes ? this.answerText.trim() : null) : yes)
      this.ui.question = null
    },
    undo() {
      const { action } = this.ui.toast
      hideToast()
      action.run()
    },
  },
}
</script>
