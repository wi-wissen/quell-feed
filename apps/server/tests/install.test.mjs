// The way without Docker: docs/install.sh with the bundle of this checkout and the real
// TrailBase from GitHub.

import { execFileSync, spawn } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'
import { getServerInfo } from '@quell-feed/core/server.js'
import { freePort, signInAdmin, until } from './harness.mjs'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')
const IMAGE = process.env.SERVER_IMAGE

// The bundle is taken out of the image.
it.runIf(IMAGE)(
  'installs with one command, starts, and keeps the data over an update',
  async () => {
    const home = fs.mkdtempSync(path.join(os.tmpdir(), 'quell-home-'))
    const bundle = path.join(home, 'bundle.tar.gz')
    execFileSync(path.join(REPO, 'apps/server/bundle.sh'), [IMAGE, bundle])
    const port = await freePort()
    const env = { ...process.env, HOME: home, QUELL_BUNDLE: `file://${bundle}`, ADDRESS: `127.0.0.1:${port}` }
    const install = () => execFileSync('sh', [path.join(REPO, 'docs/install.sh')], { env, encoding: 'utf8' })

    const run = async check => {
      let log = ''
      const child = spawn(path.join(home, '.local/bin/quell-feed-server'), { env })
      child.stdout.on('data', text => (log += text))
      child.stderr.on('data', text => (log += text))
      const exited = new Promise(resolve => child.on('exit', resolve))
      const server = { baseUrl: `http://127.0.0.1:${port}`, readLog: () => log }
      try {
        await until(() => getServerInfo(server.baseUrl).catch(() => null), 'the server')
        await check(server)
      } finally {
        child.kill()
        await exited
      }
    }

    try {
      expect(install()).toContain('.local/bin/quell-feed-server')
      let admin
      await run(async server => {
        admin = await signInAdmin(server)
        expect((await admin.createUser('mia@example.com')).ok).toBe(true)
        expect(await (await fetch(server.baseUrl)).text()).toContain('<title>Quell Feed')
      })

      install()
      await run(async server => {
        expect(server.readLog()).not.toContain('password:')
        const again = await signInAdmin({ ...server, readLog: () => `password: '${admin.password}'` })
        expect((await again.createUser('mia@example.com')).ok).toBe(false)
      })
    } finally {
      fs.rmSync(home, { recursive: true, force: true })
    }
  },
  180000,
)
