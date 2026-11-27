const select = (id) => document.getElementById(id)
const dialog = select('account-dialog')
const accountButton = select('account-button')
const form = select('account-form')
const email = select('account-email')
const password = select('account-password')
const submit = select('account-submit')
const switchButton = select('account-switch')
const forgotButton = select('account-forgot')
const notice = select('account-message')

const modes = {
  login: ['Sign in', 'Sign in with your email and password.', 'Sign in', 'Signing in…'],
  signup: ['Create an account', 'Use your email and choose a password.', 'Create account', 'Creating account…'],
  forgot: ['Reset your password', 'Enter your email to get a password reset link.', 'Send reset link', 'Sending link…'],
  recovery: ['Choose a new password', 'Set a new password for your Sonder account.', 'Update password', 'Updating password…'],
  invite: ['Accept your invitation', 'Choose a password to finish setting up your account.', 'Accept invitation', 'Accepting invitation…'],
  account: ['Your account', '', 'Sign out', 'Signing out…'],
}

let mode = 'login'
let currentUser = null
let invitation
let busy = false
let signupDisabled = false
const identity = import('./vendor/identity.js')

function showMessage(message = '', isError = false) {
  notice.textContent = message
  notice.hidden = !message
  notice.toggleAttribute('data-error', isError)
}

function render() {
  const [title, description, action, pending] = modes[mode]
  const needsEmail = ['login', 'signup', 'forgot'].includes(mode)
  const needsPassword = ['login', 'signup', 'recovery', 'invite'].includes(mode)
  select('account-title').textContent = title
  select('account-description').textContent = mode === 'account'
    ? currentUser?.email ? `Signed in as ${currentUser.email}.` : 'You’re signed in.'
    : description
  select('account-email-field').hidden = !needsEmail
  select('account-password-field').hidden = !needsPassword
  email.disabled = !needsEmail || busy
  password.disabled = !needsPassword || busy
  password.autocomplete = mode === 'login' ? 'current-password' : 'new-password'
  password.minLength = mode === 'login' ? 0 : 8
  submit.textContent = busy ? pending : action
  submit.disabled = busy
  switchButton.hidden = ['account', 'recovery', 'invite'].includes(mode) || (mode === 'login' && signupDisabled)
  switchButton.textContent = mode === 'login' ? 'Create an account' : 'Back to sign in'
  forgotButton.hidden = mode !== 'login'
  switchButton.disabled = forgotButton.disabled = busy
  form.setAttribute('aria-busy', String(busy))
}

function setMode(next) {
  mode = next
  password.value = ''
  showMessage()
  render()
}

function setUser(user) {
  currentUser = user
  select('account-label').textContent = user ? 'Account' : 'Sign in'
  if (!busy && ['login', 'account'].includes(mode)) {
    const next = user ? 'account' : 'login'
    if (mode !== next) setMode(next)
    else render()
  }
}

function openDialog() {
  if (!dialog.open) dialog.showModal()
  if (['invite', 'recovery'].includes(mode)) password.focus()
}

function authError(error) {
  const status = error?.status ?? error?.cause?.status
  if (status === 429) return 'Too many attempts. Wait a moment and try again.'
  if (mode === 'login' && /confirm/i.test(error?.message ?? '')) return 'Confirm your email before signing in.'
  if (mode === 'login' && [400, 401].includes(status)) return 'That email and password didn’t match. Try again.'
  if (mode === 'signup' && status === 403) return 'This workspace isn’t accepting new accounts.'
  if (['recovery', 'invite'].includes(mode) && [400, 401, 403].includes(status)) return 'Couldn’t use this link or password. Try a different password or request a new link.'
  return 'Couldn’t complete that account action. Try again in a moment.'
}

accountButton.addEventListener('click', () => {
  if (!busy && !['recovery', 'invite'].includes(mode)) setMode(currentUser ? 'account' : 'login')
  openDialog()
})
switchButton.addEventListener('click', () => {
  setMode(mode === 'login' ? 'signup' : 'login')
  email.focus()
})
forgotButton.addEventListener('click', () => {
  setMode('forgot')
  email.focus()
})
dialog.querySelector('[data-close-dialog]').addEventListener('click', () => dialog.close())
dialog.addEventListener('close', () => {
  password.value = ''
  if (!busy && !['recovery', 'invite'].includes(mode)) email.value = ''
})

form.addEventListener('submit', async (event) => {
  event.preventDefault()
  if (busy) return
  const address = email.value.trim()
  const secret = password.value
  busy = true
  showMessage()
  render()
  try {
    const auth = await identity
    if (mode === 'login') {
      setUser(await auth.login(address, secret))
      dialog.close()
    } else if (mode === 'signup') {
      const user = await auth.signup(address, secret)
      if (user.confirmedAt) {
        setUser(await auth.getUser() ?? await auth.login(address, secret))
        dialog.close()
      } else {
        setMode('login')
        showMessage('Check your email for a confirmation link, then sign in.')
      }
    } else if (mode === 'forgot') {
      await auth.requestPasswordRecovery(address).catch((error) => {
        if ((error?.status ?? error?.cause?.status) !== 404) throw error
      })
      setMode('login')
      showMessage('If an account exists for that address, you’ll get a reset link by email.')
    } else if (mode === 'recovery' || mode === 'invite') {
      setUser(mode === 'recovery' ? await auth.updateUser({ password: secret }) : await auth.acceptInvite(invitation, secret))
      invitation = undefined
      setMode('account')
      showMessage('Your password is set.')
    } else {
      await auth.logout()
      setUser(null)
      dialog.close()
    }
  } catch (error) {
    showMessage(authError(error), true)
  } finally {
    busy = false
    password.value = ''
    if (!dialog.open && !['recovery', 'invite'].includes(mode)) setMode(currentUser ? 'account' : 'login')
    render()
  }
})

async function initialize() {
  const callback = /(?:^#|&)(?:confirmation_token|recovery_token|invite_token|email_change_token|access_token)=/.test(location.hash)
  try {
    const auth = await identity
    const result = callback ? await auth.handleAuthCallback() : null
    setUser(result?.user ?? await auth.getUser())
    if (result) {
      if (result.type === 'recovery') setMode('recovery')
      else if (result.type === 'invite') {
        invitation = result.token
        setMode('invite')
      } else if (currentUser) {
        setMode('account')
        if (result.type === 'confirmation') showMessage('Email confirmed. You’re signed in.')
      }
      openDialog()
    }
    auth.onAuthChange((event, user) => setUser(user))
    void auth.getSettings().then((settings) => {
      signupDisabled = settings.disableSignup
      render()
    }).catch(() => {})
  } catch {
    if (callback) {
      history.replaceState(null, '', location.pathname + location.search)
      showMessage('This account link couldn’t be verified. It may have expired.', true)
      openDialog()
    }
  }
}

void initialize()
