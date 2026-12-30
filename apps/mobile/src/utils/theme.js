import { resolveReadingPrefs } from './fonts.js'

/**
 * One palette per theme, and every palette defines the SAME keys (tests/theme.test.js): a key
 * missing from one would keep whatever the previous theme left on the root element.
 *
 * `q-accent` is the app's one primary colour: the open tab, links, the focus, a switch that is
 * on. Never a shade of `q-text`, or an open tab would look like a label. So sepia, which tints
 * the paper, has the light theme's accent; the dark themes have a light tint of the same hue.
 *
 * `q-fill` is ink, the colour of the text: the few solid buttons. They are recognisable by
 * being solid, and the accent stays rare enough to mean something.
 *
 * `q-surface` is the quiet fill (fields, chips), `q-surface-elevated` what lies above the page
 * (menus, sheets). app.css turns all of them into Tailwind's colours.
 */
const THEME_PALETTES = {
  light: {
    'q-accent': '#1f4f8f',
    'q-on-accent': '#ffffff',
    'q-fill': '#17181a',
    'q-on-fill': '#ffffff',
    'q-text': '#101113',
    'q-text-muted': '#63656b',
    'q-bg': '#ffffff',
    'q-surface': '#f3f3f5',
    'q-surface-elevated': '#ffffff',
    'q-border': '#e6e6e9',
    'q-danger': '#b42318',
    'q-warning': '#d97706',
    'q-success': '#11795a',
    'color-scheme': 'light',
  },
  dark: {
    'q-accent': '#8db8f5',
    'q-on-accent': '#101318',
    'q-fill': '#f3f3f5',
    'q-on-fill': '#17181a',
    'q-text': '#f3f3f5',
    'q-text-muted': '#9b9da4',
    'q-bg': '#000000',
    'q-surface': '#17181a',
    'q-surface-elevated': '#17181a',
    'q-border': '#232428',
    'q-danger': '#ff8f7a',
    'q-warning': '#f5a524',
    'q-success': '#67d6b3',
    'color-scheme': 'dark',
  },
  sepia: {
    'q-accent': '#1f4f8f',
    'q-on-accent': '#ffffff',
    'q-fill': '#3b2b1e',
    'q-on-fill': '#fffaf0',
    'q-text': '#3b2b1e',
    'q-text-muted': '#735c49',
    'q-bg': '#f8f1e3',
    'q-surface': '#efe4cf',
    'q-surface-elevated': '#fffaf0',
    'q-border': '#e4d6bd',
    'q-danger': '#b14a2e',
    'q-warning': '#b45309',
    'q-success': '#6c7a2a',
    'color-scheme': 'light',
  },
  slate: {
    'q-accent': '#8db8f5',
    'q-on-accent': '#101318',
    'q-fill': '#f3f3f5',
    'q-on-fill': '#17181a',
    'q-text': '#f1f1f3',
    'q-text-muted': '#a9abb2',
    'q-bg': '#1b1c1f',
    'q-surface': '#2a2c30',
    'q-surface-elevated': '#2a2c30',
    'q-border': '#33353a',
    'q-danger': '#ff9b7c',
    'q-warning': '#f0b357',
    'q-success': '#76d8b0',
    'color-scheme': 'dark',
  },
}

export const THEME_IDS = Object.keys(THEME_PALETTES)

export function getThemePalette(theme) {
  return THEME_PALETTES[theme] || null
}

export function resolveThemeChoice(choice = 'system') {
  if (choice && choice !== 'system') return choice
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark'
  }
  return 'light'
}

// The accent the phone's owner has chosen for the whole system, as { light, dark } hex
// colours, or null for our own. See systemColor.js.
let systemAccent = null

export function setSystemAccent(accent) {
  systemAccent = accent || null
}

function withSystemAccent(palette) {
  const accent = systemAccent?.[palette['color-scheme']]
  if (!/^#[0-9a-f]{6}$/i.test(accent || '')) return palette
  return { ...palette, 'q-accent': accent }
}

export function getThemeState(choice = 'system') {
  const resolved = resolveThemeChoice(choice)
  return {
    choice,
    resolved,
    palette: withSystemAccent(THEME_PALETTES[resolved] || THEME_PALETTES.light),
  }
}

export function applyTheme(choice = 'system', root = document.documentElement) {
  const state = getThemeState(choice)

  root.dataset.themeChoice = choice
  root.dataset.theme = state.resolved

  Object.entries(state.palette).forEach(([token, value]) => {
    if (token === 'color-scheme') {
      root.style.colorScheme = value
      return
    }
    root.style.setProperty(`--${token}`, value)
  })

  // For the NEXT cold start: index.html paints this synchronously before the bundle
  // even loads. localStorage, not our async storage — this must be readable in the
  // first milliseconds, which is the whole point.
  try {
    window.localStorage?.setItem('quell:lastBg', state.palette['q-bg'])
  } catch {
    // Storage full or blocked — the prefers-color-scheme fallback in index.html holds.
  }

  return state
}

/**
 * CSS for the reading view iframe: color tokens plus the chosen font.
 *
 * `readingPrefs` is optional — without it the defaults from fonts.js apply
 * (system font, factor 1), so existing callers keep working unchanged. The
 * `@font-face` rules must be emitted here too, because the iframe is a
 * `srcdoc` with no stylesheet link and does not inherit the app's fonts.
 *
 * `--q-reading-font-size` is deliberately an `em` value, not a px number: this
 * way the reading view follows the device's system font size. The value
 * already includes the font's `sizeFactor` (user factor × sizeFactor).
 *
 * `--q-reading-width` is a `ch` value for the same reason: the column is
 * measured in *characters*, not pixels, and therefore grows automatically
 * with font and font size.
 */
export function buildReadingThemeCss(choice = 'system', readingPrefs = {}) {
  const { palette } = getThemeState(choice)
  const reading = resolveReadingPrefs(readingPrefs)

  return `
    ${reading.faces}
    :root {
      --q-accent: ${palette['q-accent']};
      --q-text: ${palette['q-text']};
      --q-text-muted: ${palette['q-text-muted']};
      --q-bg: ${palette['q-bg']};
      --q-surface: ${palette['q-surface']};
      --q-border: ${palette['q-border']};
      --q-reading-font: ${reading.stack};
      --q-reading-font-size: ${reading.fontSizeEm}em;
      --q-reading-width: ${reading.widthValue};
      --q-image-width: ${reading.imageWidthValue};
      color-scheme: ${palette['color-scheme']};
    }
  `
}
