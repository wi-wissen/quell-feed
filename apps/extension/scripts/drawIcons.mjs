// Draws the PNGs of Chrome's button from the Tabler icons, in a grey that shows on a light and
// a dark toolbar. Only needed when an icon changes: node scripts/drawIcons.mjs

import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const ICONS = { unsaved: 'outline/bookmark', saved: 'filled/bookmark' }

const browser = await chromium.launch()
for (const [name, icon] of Object.entries(ICONS)) {
  const svg = fs.readFileSync(fileURLToPath(import.meta.resolve(`@tabler/icons/${icon}.svg`)), 'utf8')
  for (const size of [16, 32, 64]) {
    const page = await browser.newPage({ viewport: { width: size, height: size } })
    await page.setContent(
      `<style>body{margin:0;color:#7a7d85}svg{display:block;width:100vw;height:100vh}</style>${svg}`,
    )
    const path = fileURLToPath(new URL(`../src/icons/${name}-${size}.png`, import.meta.url))
    await page.screenshot({ path, omitBackground: true })
    await page.close()
  }
}
await browser.close()
