import { describe, expect, it } from 'vitest'
import ReadingDisplaySheet from '../src/components/ReadingDisplaySheet.vue'
import { resolveReadingPrefs } from '../src/utils/fonts.js'
import { mountInApp } from './setup/mount.js'

function chosenTheme(theme) {
  const host = mountInApp(ReadingDisplaySheet, {
    props: { open: true },
    store: { settings: { theme }, resolvedTheme: 'light', readingPrefs: resolveReadingPrefs() },
  })
  const themes = [...host.querySelectorAll('button[aria-label^="[[settings.themeOptions."]')]
  return themes
    .filter(button => button.getAttribute('aria-pressed') === 'true')
    .map(button => button.getAttribute('aria-label'))
}

describe('the theme in the reading menu', () => {
  it('is "System" as long as nobody has chosen one, whatever colour that is right now', () => {
    expect(chosenTheme('system')).toEqual(['[[settings.themeOptions.system]]'])
  })

  it('is the one that was chosen', () => {
    expect(chosenTheme('light')).toEqual(['[[settings.themeOptions.light]]'])
  })
})
