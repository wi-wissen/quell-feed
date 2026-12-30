import { SERVER_ERROR_KEYS } from '@quell-feed/core/syncErrors.js'

/** What went wrong with which service: "WebDAV: The server cannot be reached." */
export function syncErrorText(t, { service, error }) {
  const section = { webdav: 'sync' }[service] || service
  const name = t(`settings.syncIndex.${service}.title`)
  const reason = t(`settings.${section}.errors.${SERVER_ERROR_KEYS[error] || 'serverError'}`)
  // Some reasons name the service themselves.
  return reason.includes(name) ? reason : `${name}: ${reason}`
}
