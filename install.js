const dialog = document.getElementById('install-dialog')
const buttons = document.querySelectorAll('[data-install]')
const standalone = matchMedia('(display-mode: standalone)')
const installedNote = document.getElementById('installed-note')
let installPrompt = null
let installedHere = false
let prompting = false

function updateInstallState() {
  const installed = installedHere || standalone.matches || navigator.standalone === true
  for (const button of buttons) button.hidden = installed
  installedNote.hidden = !installed
}

function showInstructions() {
  const agent = navigator.userAgent
  const ios = /iPad|iPhone|iPod/.test(agent) || (/Macintosh/.test(agent) && navigator.maxTouchPoints > 1)
  const android = /Android/.test(agent)
  const macSafari = /Macintosh.*Safari/.test(agent) && !/Chrome|Chromium|Edg/.test(agent)
  const instructions = ios
    ? ['Open Sonder in Safari if you’re using another browser.', 'Tap Share, then choose Add to Home Screen.', 'Tap Add to confirm.']
    : android
      ? ['Open your browser menu (usually ⋮).', 'Choose Install app or Add to Home screen and follow the prompts.']
      : macSafari
        ? ['Open the File menu in Safari.', 'Choose Add to Dock and confirm. If the option is missing, try Chrome or Edge.']
        : ['Look for an install icon in the address bar or an Install app option in the browser menu.', 'If neither appears, try opening Sonder in Chrome or Edge.']
  const steps = instructions.map((instruction) => {
    const item = document.createElement('li')
    item.textContent = instruction
    return item
  })
  document.getElementById('install-steps').replaceChildren(...steps)
  if (!dialog.open) dialog.showModal()
}

async function install() {
  if (prompting || installedHere) return
  const prompt = installPrompt
  if (!prompt) {
    showInstructions()
    return
  }
  installPrompt = null
  prompting = true
  try {
    const { outcome } = await prompt.prompt()
    if (outcome === 'accepted') {
      installedHere = true
      updateInstallState()
    }
  } catch {
    showInstructions()
  } finally {
    prompting = false
  }
}

for (const button of buttons) button.addEventListener('click', install)
dialog.querySelector('[data-close-dialog]').addEventListener('click', () => dialog.close())
window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault()
  installPrompt = event
})
window.addEventListener('appinstalled', () => {
  installPrompt = null
  installedHere = true
  if (dialog.open) dialog.close()
  updateInstallState()
})
standalone.addEventListener('change', updateInstallState)
updateInstallState()

if ('serviceWorker' in navigator) {
  void navigator.serviceWorker.register('/service-worker.js').catch(() => {})
}
