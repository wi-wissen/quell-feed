// The copy button of every code block.
document.addEventListener('click', async event => {
  const button = event.target.closest('button[data-copy]')
  if (!button) return
  try {
    await navigator.clipboard.writeText(button.parentElement.querySelector('code').textContent)
  } catch {
    return // The text can still be selected.
  }
  const label = button.textContent
  button.textContent = button.dataset.copy
  setTimeout(() => (button.textContent = label), 1600)
})
