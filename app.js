import { formatAnswer } from './markdown.js'

const prompts = [
  { title: 'Learn something', detail: 'Get a clear, simple explanation', icon: 'bulb', tone: 'rose', text: 'Explain how memory works using a simple everyday analogy.' },
  { title: 'Find the right words', detail: 'Draft, rewrite, or polish your writing', icon: 'pen', tone: 'ochre', text: 'Give me three warm but professional ways to say no to a request without overexplaining.' },
  { title: 'Make a plan', detail: 'Turn a big task into small steps', icon: 'calendar', tone: 'olive', text: 'Help me plan a productive but restful Sunday. Start by asking me what I need to get done.' },
  { title: 'Work through code', detail: 'Understand a concept or fix a bug', icon: 'code', tone: 'stone', text: 'Explain async and await in JavaScript with a short example and a common mistake to avoid.' },
  { title: 'Brainstorm ideas', detail: 'See a familiar problem a different way', icon: 'spark', tone: 'ochre', text: 'Suggest five low-cost ways to make an ordinary weeknight feel special.' },
  { title: 'Practice a conversation', detail: 'Try out what you want to say', icon: 'chat', tone: 'rose', text: 'Role-play a friendly conversation where I ask a colleague for feedback on my work. Start as the colleague.' },
]

const select = (id) => document.getElementById(id)
const form = select('composer')
const question = select('question')
const sendButton = select('send')
const surpriseButton = select('surprise')
const transcript = select('transcript')
const messages = select('messages')
const dialog = select('library-dialog')
const mobile = matchMedia('(max-width: 760px)')
const chats = []
let chat = createChat()
let activeRequest = null
let lastPrompt = -1
let renderedTurns = new WeakMap()

function createChat() {
  return { turns: [], title: '', draft: '' }
}

function node(tag, className = '', text = '') {
  const element = document.createElement(tag)
  if (className) element.className = className
  if (text) element.textContent = text
  return element
}

function icon(name) {
  const namespace = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(namespace, 'svg')
  const use = document.createElementNS(namespace, 'use')
  svg.setAttribute('class', 'icon')
  svg.setAttribute('aria-hidden', 'true')
  use.setAttribute('href', `#${name}`)
  svg.append(use)
  return svg
}

function buttonWithIcon(className, name, text) {
  const button = node('button', className)
  button.type = 'button'
  button.append(icon(name), node('span', '', text))
  return button
}

function promptButton(prompt) {
  const button = node('button', 'prompt')
  button.type = 'button'
  button.dataset.tone = prompt.tone
  const badge = node('span', 'prompt-icon')
  badge.append(icon(prompt.icon))
  const copy = node('span')
  copy.append(node('strong', '', prompt.title), node('small', '', prompt.detail))
  button.append(badge, copy, icon('diagonal'))
  button.addEventListener('click', () => insertPrompt(prompt.text))
  return button
}

function insertPrompt(text) {
  if (dialog.open) dialog.close()
  const draft = question.value.trim()
  const next = draft ? `${draft}\n\n${text}` : text
  if (next.length > question.maxLength) {
    showFormError('There isn’t room to add this prompt. Shorten your draft first.')
  } else {
    question.value = next
    syncDraft()
    question.setSelectionRange(next.length, next.length)
  }
  question.focus()
}

function showFormError(message = '') {
  const error = select('form-error')
  error.textContent = message
  error.hidden = !message
}

function syncDraft() {
  chat.draft = question.value
  showFormError()
  updateControls()
}

function updateControls() {
  const busy = activeRequest?.chat === chat
  const label = busy ? 'Stop response' : 'Send message'
  sendButton.type = busy ? 'button' : 'submit'
  sendButton.disabled = !busy && !question.value.trim()
  sendButton.title = label
  sendButton.setAttribute('aria-label', label)
  select('send-icon').setAttribute('href', busy ? '#stop' : '#arrow-up')
  surpriseButton.disabled = busy
  select('keyboard-hint').hidden = busy
}

function setSidebar(open, focusMenu = false) {
  const enabled = open && mobile.matches
  document.body.classList.toggle('nav-open', enabled)
  const menu = select('menu')
  menu.setAttribute('aria-expanded', String(enabled))
  menu.setAttribute('aria-label', enabled ? 'Close sidebar' : 'Open sidebar')
  select('backdrop').hidden = !enabled
  select('main').inert = enabled
  document.querySelector('.skip').inert = enabled
  if (enabled) select('new-chat').focus()
  else if (focusMenu) menu.focus()
}

function updateHistory() {
  select('empty-history').hidden = chats.length > 0
  select('chat-count').textContent = chats.length
  select('chat-count-label').textContent = chats.length === 1 ? 'chat started' : 'chats started'
  select('history').replaceChildren(...chats.map((entry) => {
    const row = node('li')
    const button = buttonWithIcon('history-button', 'chat', entry.title)
    button.title = entry.title
    if (chat === entry) button.setAttribute('aria-current', 'true')
    button.addEventListener('click', () => openChat(entry))
    row.append(button)
    return row
  }))
}

function showChat() {
  const hasTurns = chat.turns.length > 0
  select('view').classList.toggle('has-chat', hasTurns)
  select('intro').hidden = hasTurns
  select('suggestions').hidden = hasTurns
  select('dashboard-rail').hidden = hasTurns
  select('workspace-link').classList.toggle('current', !hasTurns)
  if (hasTurns) select('workspace-link').removeAttribute('aria-current')
  else select('workspace-link').setAttribute('aria-current', 'page')
  transcript.hidden = !hasTurns
  select('breadcrumb-title').textContent = hasTurns ? chat.title : 'Dashboard'
  updateHistory()
  renderConversation()
  updateControls()
}

function openChat(next) {
  if (chat !== next) {
    stopReply()
    chat = next
    question.value = chat.draft
    showFormError()
    showChat()
    select('chat-status').textContent = ''
    select('view').scrollTop = 0
  }
  setSidebar(false)
  question.focus()
}

function renderConversation() {
  renderedTurns = new WeakMap()
  const fragment = document.createDocumentFragment()
  for (const turn of chat.turns) {
    const user = node('article', 'message user')
    user.setAttribute('aria-label', 'Your message')
    const bubble = node('div', 'message-inner')
    bubble.append(node('p', '', turn.question))
    user.append(bubble)

    const assistant = node('article', 'message assistant')
    const avatar = node('img', 'avatar')
    avatar.src = '/sonder.svg'
    avatar.alt = ''
    const content = node('div', 'message-inner')
    const label = node('span', 'speaker', 'Sonder')
    const answer = node('div', 'answer')
    const notice = node('p', 'answer-notice')
    const actions = node('div', 'message-actions')
    content.append(label, answer, notice, actions)
    assistant.append(avatar, content)
    renderedTurns.set(turn, { answer, notice, actions })
    refreshAnswer(turn)
    fragment.append(user, assistant)
  }
  messages.replaceChildren(fragment)
  followConversation()
}

function refreshAnswer(turn) {
  const elements = renderedTurns.get(turn)
  if (!elements) return
  const { answer, notice, actions } = elements
  const pending = turn.state === 'pending'
  answer.classList.toggle('streaming', pending)
  if (pending) {
    if (turn.answer) {
      answer.textContent = turn.answer
    } else if (!answer.firstElementChild?.classList.contains('loading')) {
      const loading = node('div', 'loading')
      loading.setAttribute('aria-hidden', 'true')
      loading.append(node('span'), node('span'))
      answer.replaceChildren(loading)
    }
  } else {
    answer.replaceChildren(formatAnswer(turn.answer))
  }
  notice.textContent = turn.notice
  notice.hidden = !turn.notice
  actions.replaceChildren()
  if (pending) return
  if (turn.answer.trim()) {
    const copy = buttonWithIcon('', 'copy', 'Copy')
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(turn.answer)
        copy.replaceChildren(icon('check'), node('span', '', 'Copied'))
      } catch {
        copy.replaceChildren(icon('copy'), node('span', '', 'Couldn’t copy'))
      }
      setTimeout(() => copy.replaceChildren(icon('copy'), node('span', '', 'Copy')), 1700)
    })
    actions.append(copy)
  }
  if (turn.state !== 'done' && chat.turns.at(-1) === turn) {
    const retry = buttonWithIcon('', 'retry', 'Try again')
    retry.addEventListener('click', () => {
      if (activeRequest) return
      question.focus()
      void getReply(turn)
    })
    actions.append(retry)
  }
}

function nearBottom() {
  return transcript.scrollHeight - transcript.scrollTop - transcript.clientHeight < 95
}

function followConversation() {
  transcript.scrollTop = transcript.scrollHeight
}

function updateAnswerAndScroll(turn) {
  const shouldFollow = nearBottom()
  refreshAnswer(turn)
  if (shouldFollow) followConversation()
}

function stopReply() {
  if (!activeRequest) return
  const { controller, turn } = activeRequest
  activeRequest = null
  controller.abort()
  turn.state = 'stopped'
  turn.notice = 'Response stopped.'
  select('chat-status').textContent = turn.notice
  updateAnswerAndScroll(turn)
  updateControls()
}

function requestBody(turn) {
  const prior = chat.turns.filter((entry) => entry.state === 'done').slice(-8)
  const history = prior.flatMap((entry) => [
    { role: 'user', content: entry.question },
    { role: 'assistant', content: entry.answer.slice(0, 16000) },
  ])
  history.push({ role: 'user', content: turn.question })
  const encoder = new TextEncoder()
  let body = JSON.stringify({ messages: history })
  while (history.length > 1 && encoder.encode(body).byteLength > 115_000) {
    history.splice(0, 2)
    body = JSON.stringify({ messages: history })
  }
  return body
}

async function readReply(response, onEvent) {
  if (!response.ok) {
    const payload = await response.json().catch(() => null)
    throw new Error(payload?.error || 'Sonder couldn’t connect. Try again in a moment.')
  }
  if (!response.body || !response.headers.get('content-type')?.includes('application/x-ndjson')) {
    throw new Error('Sonder sent an unexpected response. Please try again.')
  }

  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  let drained = false
  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) {
        drained = true
        break
      }
      buffer += value
      let boundary = buffer.indexOf('\n')
      while (boundary !== -1) {
        const line = buffer.slice(0, boundary)
        buffer = buffer.slice(boundary + 1)
        if (line) onEvent(JSON.parse(line))
        boundary = buffer.indexOf('\n')
      }
    }
  } finally {
    if (!drained) void reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}

async function getReply(turn) {
  const controller = new AbortController()
  const request = { chat, turn, controller }
  activeRequest = request
  turn.state = 'pending'
  turn.answer = ''
  turn.notice = ''
  updateAnswerAndScroll(turn)
  updateControls()
  select('chat-status').textContent = 'Sonder is preparing an answer.'
  let frame = 0
  let finished = false
  let truncated = false

  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: requestBody(turn),
      signal: controller.signal,
    })
    await readReply(response, (event) => {
      if (activeRequest !== request) return
      if (event.type === 'error') throw new Error(event.message)
      if (event.type === 'done') {
        finished = true
        truncated = event.truncated
      }
      if (event.type === 'delta' && typeof event.text === 'string') {
        turn.answer += event.text
        if (!frame) frame = requestAnimationFrame(() => {
          frame = 0
          if (activeRequest === request) updateAnswerAndScroll(turn)
        })
      }
    })
    if (activeRequest !== request) return
    if (!finished || !turn.answer.trim()) throw new Error('The response was interrupted. Please try again.')
    turn.state = 'done'
    turn.notice = truncated ? 'This answer reached its length limit. Ask Sonder to continue if you’d like.' : ''
    select('chat-status').textContent = 'Sonder’s answer is ready.'
  } catch (error) {
    if (activeRequest !== request) return
    turn.state = 'error'
    turn.notice = error instanceof TypeError ? 'Couldn’t connect. Check your internet connection and try again.' : error.message
    select('chat-status').textContent = turn.notice
  } finally {
    if (frame) cancelAnimationFrame(frame)
    if (activeRequest === request) {
      activeRequest = null
      updateAnswerAndScroll(turn)
      updateControls()
    }
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault()
  const text = question.value.trim()
  if (activeRequest || !text) return
  if (text.length > question.maxLength) {
    showFormError('Use 4,000 characters or fewer for each message.')
    return
  }
  if (!chat.turns.length) {
    const title = text.replace(/\s+/g, ' ')
    chat.title = title.length > 43 ? `${title.slice(0, 42).trimEnd()}…` : title
    chats.unshift(chat)
  }
  const turn = { question: text, answer: '', notice: '', state: 'pending' }
  chat.turns.push(turn)
  question.value = ''
  syncDraft()
  showChat()
  void getReply(turn)
  if (!mobile.matches) question.focus({ preventScroll: true })
})

question.addEventListener('input', syncDraft)
question.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing && !mobile.matches) {
    event.preventDefault()
    if (!activeRequest && question.value.trim()) form.requestSubmit()
  }
})
sendButton.addEventListener('click', () => {
  if (activeRequest) {
    stopReply()
    question.focus()
  }
})
surpriseButton.addEventListener('click', () => {
  const next = (lastPrompt + 1 + Math.floor(Math.random() * (prompts.length - 1))) % prompts.length
  lastPrompt = next
  insertPrompt(prompts[next].text)
})

select('starters').replaceChildren(...prompts.slice(0, 4).map(promptButton))
select('library-prompts').replaceChildren(...prompts.map(promptButton))
for (const button of document.querySelectorAll('[data-library]')) {
  button.addEventListener('click', () => {
    if (document.body.classList.contains('nav-open')) setSidebar(false, true)
    dialog.showModal()
  })
}
select('close-library').addEventListener('click', () => dialog.close())
dialog.addEventListener('click', (event) => {
  if (event.target !== dialog) return
  const bounds = dialog.getBoundingClientRect()
  if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close()
})

select('new-chat').addEventListener('click', () => openChat(createChat()))
select('brand').addEventListener('click', (event) => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  openChat(createChat())
})
select('workspace-link').addEventListener('click', () => openChat(chat.turns.length ? createChat() : chat))
select('menu').addEventListener('click', () => setSidebar(true))
select('backdrop').addEventListener('click', () => setSidebar(false, true))
mobile.addEventListener('change', () => setSidebar(false))
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && document.body.classList.contains('nav-open')) setSidebar(false, true)
})

updateControls()
