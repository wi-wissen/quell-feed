// ai.js throws snake_case codes; i18n uses camelCase keys.
const AI_ERROR_KEYS = {
  not_configured: 'notConfigured',
  no_content: 'noContent',
  unauthorized: 'unauthorized',
  insufficient_credits: 'insufficientCredits',
  rate_limited: 'rateLimited',
  server_error: 'serverError',
  request_failed: 'requestFailed',
  network_error: 'networkError',
  aborted: 'aborted',
  empty_response: 'emptyResponse',
}

/** The i18n key for an error of ai.js. */
export function aiErrorKey(err) {
  return `settings.ai.errors.${AI_ERROR_KEYS[err.message] || 'requestFailed'}`
}
