import { afterEach, expect, it, vi } from 'vitest'
import QrScanner from '../src/components/QrScanner.vue'
import { mountInApp } from './setup/mount.js'

const withCamera = getUserMedia => vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } })
const refuse = name => async () => {
  throw Object.assign(new Error('no'), { name })
}

afterEach(() => {
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

it.each([
  ['NotAllowedError', 'denied'],
  ['NotFoundError', 'failed'],
])('says why there is no picture: %s', async (name, key) => {
  withCamera(refuse(name))
  const host = mountInApp(QrScanner)
  await vi.waitFor(() => expect(host.textContent).toContain(`[[scanner.${key}]]`))
})

it('leaves the camera alone when it was closed while the phone was still asking', async () => {
  let allow
  withCamera(() => new Promise(resolve => (allow = resolve)))
  const host = mountInApp(QrScanner)
  await vi.waitFor(() => expect(allow).toBeTypeOf('function'))
  host.__vue_app__.unmount()

  const stop = vi.fn()
  allow({ getTracks: () => [{ stop }] })
  await vi.waitFor(() => expect(stop).toHaveBeenCalled())
})
