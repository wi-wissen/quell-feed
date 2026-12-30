const KEYS = {
  unsupported: 'speakUnsupported',
  no_content: 'speakNoContent',
  unauthorized: 'speakUnauthorized',
  no_credit: 'speakNoCredit',
  daily_limit: 'speakDailyLimit',
  rate_limited: 'speakOffline',
  network_error: 'speakOffline',
  server_error: 'speakOffline',
}

/** The message for whatever kept an article from being read aloud. */
export function speechErrorKey(error) {
  return `article.${KEYS[error?.message] || 'speakFailed'}`
}
