// Puts the extension together: the app (built before, see package.json), the background
// script, the page script and one manifest per browser.

import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const at = (...parts) => path.join(root, ...parts)
const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'))

const RELEASES = 'https://github.com/wi-wissen/quell-feed/releases'
const { version } = readJson(at('package.json'))
const common = { ...readJson(at('src/manifest.json')), version }
const icons = name => Object.fromEntries([16, 32, 64].map(size => [size, `icons/${name}-${size}.png`]))
// Firefox keeps showing a drawing it knows by its address, even after an update brought another
// one. So the address changes with every version. The same in background.js.
const firefoxIcons = `icons/${version}`
const appIcons = { 32: 'icons/app-32.png', 48: 'icons/app-48.png', 128: 'icons/app-128.png' }

const manifests = {
  firefox: {
    ...common,
    icons: appIcons,
    background: { scripts: ['background.js'] },
    // In the address bar, on every page: a bookmark, outline or filled.
    page_action: {
      default_icon: `${firefoxIcons}/unsaved.svg`,
      default_title: '__MSG_save__',
      default_popup: 'popup.html',
      show_matches: ['http://*/*', 'https://*/*'],
    },
    action: { default_icon: `${firefoxIcons}/open.svg`, default_title: '__MSG_open__' },
    browser_specific_settings: {
      gecko: {
        id: 'quell-feed@quellfeed.de',
        strict_min_version: '140.0',
        // We host it ourselves, so Firefox asks us for updates. Every release has this file,
        // see sign.mjs.
        update_url: `${RELEASES}/latest/download/firefox-updates.json`,
        // Nothing goes to us. Pages only go to a server its user has signed in to.
        data_collection_permissions: { required: ['none'] },
      },
    },
  },
  chrome: {
    ...common,
    icons: appIcons,
    minimum_chrome_version: '120',
    background: { service_worker: 'background.js' },
    action: { default_icon: icons('unsaved'), default_title: '__MSG_save__', default_popup: 'popup.html' },
  },
}

/**
 * Icons that look like Firefox's own next to them. Those have lines of 1.5 px at 16 px,
 * Tabler's would be 1.33 px. The bookmark gets there by filling the square, which also makes it
 * as tall as the star. In the toolbar stands our Q, drawn as a line of that weight. The address bar
 * is darker than the toolbar. For Chrome the same drawings are PNGs, see drawIcons.mjs.
 */
const IN_ADDRESS_BAR = { color: '#2a292e', viewBox: '1.5 1.5 21 21' }
const IN_TOOLBAR = { color: '#5b5b66', strokeWidth: 2.25 }
const Q = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor"
  stroke-width="2" stroke-linecap="round"><path d="M11.5 20.1a8.3 8.3 0 1 1 7.4-4.6M15.6 20.1h5.4"/></svg>`
const FIREFOX_ICONS = {
  unsaved: { drawing: 'outline/bookmark', ...IN_ADDRESS_BAR },
  saved: { drawing: 'filled/bookmark', ...IN_ADDRESS_BAR },
  open: { svg: Q, ...IN_TOOLBAR },
}
const tablerIcon = drawing =>
  fs.readFileSync(fileURLToPath(import.meta.resolve(`@tabler/icons/${drawing}.svg`)), 'utf8')

function firefoxIcon({ drawing, svg = tablerIcon(drawing), color, viewBox = '0 0 24 24', strokeWidth = 2 }) {
  const style = `<style>svg{color:${color}}@media(prefers-color-scheme:dark){svg{color:#fbfbfe}}</style>`
  return svg
    .replace('viewBox="0 0 24 24"', `viewBox="${viewBox}"`)
    .replace('stroke-width="2"', `stroke-width="${strokeWidth}"`)
    .replace(/(<svg[^>]*>)/, `$1${style}`)
}

async function bundle(name) {
  await build({
    configFile: false,
    logLevel: 'warn',
    root,
    publicDir: false,
    build: {
      outDir: at('.build/scripts'),
      emptyOutDir: false,
      // Readable on purpose: the stores review this code.
      minify: false,
      lib: {
        entry: at(`src/${name}.js`),
        formats: ['iife'],
        name: 'quellFeed',
        fileName: () => `${name}.js`,
      },
    },
  })
}

if (!fs.existsSync(at('.build/app/index.html'))) throw new Error('Build the app first: npm run build')
await bundle('background')
await bundle('capture')

for (const [browser, manifest] of Object.entries(manifests)) {
  const out = at('dist', browser)
  fs.rmSync(out, { recursive: true, force: true })
  fs.cpSync(at('.build/app'), out, { recursive: true })
  fs.cpSync(at('.build/scripts'), out, { recursive: true })
  fs.cpSync(at('src/_locales'), path.join(out, '_locales'), { recursive: true })
  fs.cpSync(at('src/icons'), path.join(out, 'icons'), { recursive: true })
  if (browser === 'firefox') {
    fs.mkdirSync(path.join(out, firefoxIcons))
    for (const [name, icon] of Object.entries(FIREFOX_ICONS)) {
      fs.writeFileSync(path.join(out, `${firefoxIcons}/${name}.svg`), firefoxIcon(icon))
    }
  }
  fs.writeFileSync(path.join(out, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)
}
console.log('dist/firefox and dist/chrome are ready')
