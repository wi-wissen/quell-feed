// Everything below runs locally. What is typed becomes base64url JSON in the FRAGMENT of a
// link, the part after # that a browser never sends to any server, and the link becomes a
// QR code. The app reads it in packages/core/src/setupLink.js; keep the two in step.
(() => {
  const byId = id => document.getElementById(id)
  const read = id => byId(id).value.trim()
  const show = (element, isShown) => {
    element.hidden = !isShown
  }

  // Mirrors AI_PRESETS in the app (packages/core/src/ai.js) — keep in step.
  const PRESETS = {
    'openrouter-deepseek': { provider: 'openrouter', model: 'deepseek/deepseek-v4.1-flash' },
    'openrouter-free': { provider: 'openrouter', model: 'openrouter/free' },
    'openrouter-glm-free': { provider: 'openrouter', model: '~z-ai/glm-latest:free' },
    'openrouter-gemma-free': { provider: 'openrouter', model: 'google/gemma-4-31b-it:free' },
    'openai-luna': { provider: 'openai', model: 'gpt-6-luna' },
  }

  // The fields of each service, named as in the settings of the app.
  const SERVICES = {
    server: { required: ['baseUrl', 'email', 'password'], optional: [] },
    webdav: { required: ['baseUrl', 'username', 'password'], optional: ['path'] },
    instapaper: { required: ['accessToken'], optional: [] },
    karakeep: { required: ['baseUrl', 'apiKey'], optional: [] },
    linkwarden: { required: ['baseUrl', 'apiKey'], optional: ['collectionName'] },
  }

  function isAddress(value) {
    try {
      const url = new URL(value)
      return /^https?:$/.test(url.protocol) && !url.username && !url.password
    } catch {
      return false
    }
  }

  /** Every section is empty (null), begun (undefined), or complete (its settings). */
  function readAi() {
    const apiKey = read('apiKey')
    const preset = PRESETS[byId('preset').value]
    if (preset) return apiKey ? { ...preset, apiKey } : null
    const ai = { provider: 'custom', baseUrl: read('baseUrl'), model: read('model'), apiKey }
    if (!ai.baseUrl && !ai.model && !apiKey) return null
    return isAddress(ai.baseUrl) && ai.model && apiKey ? ai : undefined
  }

  function readService(name) {
    const { required, optional } = SERVICES[name]
    const filled = [...required, ...optional]
      .map(field => [field, read(`${name}-${field}`)])
      .filter(([, value]) => value)
    if (!filled.length) return null
    const settings = Object.fromEntries(filled)
    // Instapaper has no address to fill in.
    const isReachable = !required.includes('baseUrl') || isAddress(settings.baseUrl)
    return isReachable && required.every(field => settings[field]) ? settings : undefined
  }

  function encodePayload(payload) {
    let binary = ''
    for (const byte of new TextEncoder().encode(JSON.stringify(payload))) binary += String.fromCharCode(byte)
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  }

  const titleOf = name => document.querySelector(`[data-section="${name}"] summary b`).textContent

  function render() {
    show(byId('custom-fields'), byId('preset').value === 'custom')

    const all = { ai: readAi() }
    for (const name of Object.keys(SERVICES)) all[name] = readService(name)
    const complete = Object.keys(all).filter(name => all[name])
    const begun = Object.keys(all).filter(name => all[name] === undefined)
    for (const section of document.querySelectorAll('[data-section]')) {
      section.classList.toggle('done', complete.includes(section.dataset.section))
    }

    const partial = byId('qr-partial')
    partial.textContent = `${partial.dataset.partial} ${begun.map(titleOf).join(', ')}`
    show(partial, begun.length > 0)
    const included = byId('qr-included')
    included.textContent = `${included.dataset.included} ${complete.map(titleOf).join(', ')}`
    for (const id of ['qr', 'qr-hint', 'qr-included']) show(byId(id), complete.length > 0)
    show(byId('qr-empty'), complete.length === 0)
    if (!complete.length) return

    // Version 1 is the AI alone, which every version of the app can read.
    const v = complete.every(name => name === 'ai') ? 1 : 2
    const payload = { v, ...Object.fromEntries(complete.map(name => [name, all[name]])) }
    // The QR carries the app scheme DIRECTLY. The https detour (camera -> browser ->
    // tap-through) was tried first and failed in the field: the browser does not
    // reliably forward to the app. Camera apps do offer custom-scheme links.
    // Drawn larger than shown, and with the least redundancy: it can hold a lot, on a clean screen.
    const link = `de.quellfeed://setup#${encodePayload(payload)}`
    QRCode.toCanvas(byId('qr'), link, { width: 900, margin: 4, errorCorrectionLevel: 'L' }, () => {
      byId('qr').removeAttribute('style')
    })
  }

  const form = document.querySelector('form')
  form.addEventListener('input', render)
  form.addEventListener('submit', event => event.preventDefault())

  // The reveal eye, masked by default — same behaviour as the key fields in the app.
  for (const toggle of document.querySelectorAll('.key-toggle')) {
    toggle.addEventListener('click', () => {
      const input = toggle.previousElementSibling
      const isShown = input.type === 'password'
      input.type = isShown ? 'text' : 'password'
      toggle.setAttribute('aria-pressed', String(isShown))
      toggle.setAttribute('aria-label', isShown ? toggle.dataset.hide : toggle.dataset.show)
      toggle.querySelector('.eye').toggleAttribute('hidden', isShown)
      toggle.querySelector('.eye-off').toggleAttribute('hidden', !isShown)
    })
  }

  render()
})()
