import Anthropic from '@anthropic-ai/sdk'

const MODEL = 'claude-haiku-4-5-20251001'
const MAX_BODY_BYTES = 120_000
const SYSTEM = `You are Sonder, a friendly, practical personal assistant. Help with general questions, explanations, writing, brainstorming, planning, and coding. Respond in the user's language unless asked otherwise. Put the useful answer first, match the depth to the question, and use plain language and readable Markdown. Ask a focused question when missing details materially affect the answer. Don't invent facts, citations, or actions. You do not have live web access or the ability to carry out real-world tasks. If current information is needed, say you cannot verify it and suggest how to check. For high-stakes topics, explain uncertainty and encourage qualified help when appropriate. Decline requests that could enable violence, biological harm, or cyber exploitation, and offer safe alternatives.`

async function readBody(request) {
  if (Number(request.headers.get('content-length')) > MAX_BODY_BYTES) throw new RangeError()
  if (!request.body) throw new SyntaxError()
  const reader = request.body.getReader()
  const decoder = new TextDecoder()
  let text = ''
  let size = 0

  try {
    while (true) {
      const { value, done } = await reader.read()
      if (done) return JSON.parse(text + decoder.decode())
      size += value.byteLength
      if (size > MAX_BODY_BYTES) {
        void reader.cancel().catch(() => {})
        throw new RangeError()
      }
      text += decoder.decode(value, { stream: true })
    }
  } finally {
    reader.releaseLock()
  }
}

function validateMessages(messages) {
  if (!Array.isArray(messages) || messages.length > 25 || messages.length % 2 !== 1) return null
  const validated = []
  for (const [index, message] of messages.entries()) {
    const role = index % 2 === 0 ? 'user' : 'assistant'
    const content = typeof message?.content === 'string' ? message.content.trim() : ''
    if (message?.role !== role || !content || content.length > (role === 'user' ? 4000 : 16000)) return null
    validated.push({ role, content })
  }
  return validated
}

function problem(message, status, headers = {}) {
  return Response.json({ error: message }, { status, headers: { 'Cache-Control': 'no-store', ...headers } })
}

export default async function handleChat(request) {
  if (new URL(request.url).pathname !== '/api/chat') return problem('Not found.', 404)
  if (request.method !== 'POST') return problem('Send a POST request.', 405, { Allow: 'POST' })
  const fetchSite = request.headers.get('sec-fetch-site')
  if (fetchSite && fetchSite !== 'same-origin') return problem('This request is not allowed.', 403)
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return problem('Send the conversation as JSON.', 415)
  }

  let payload
  try {
    payload = await readBody(request)
  } catch (error) {
    return error instanceof RangeError
      ? problem('This conversation is too long. Start a new chat and try again.', 413)
      : problem('The request could not be read.', 400)
  }
  const messages = validateMessages(payload?.messages)
  if (!messages) return problem('The conversation was not in the expected format.', 400)

  const abort = new AbortController()
  const timeout = AbortSignal.timeout(55_000)
  const signal = AbortSignal.any([request.signal, timeout, abort.signal])
  const encoder = new TextEncoder()

  const body = new ReadableStream({
    start(controller) {
      const send = (data) => controller.enqueue(encoder.encode(`${JSON.stringify(data)}\n`))
      send({ type: 'ready' })

      async function generate() {
        try {
          const client = new Anthropic()
          const stream = await client.messages.create({
            model: MODEL,
            max_tokens: 2200,
            system: SYSTEM,
            messages,
            stream: true,
          }, { signal, maxRetries: 0 })

          let hasText = false
          let truncated = false
          for await (const event of stream) {
            if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') {
              hasText ||= Boolean(event.delta.text.trim())
              send({ type: 'delta', text: event.delta.text })
            }
            if (event.type === 'message_delta' && event.delta.stop_reason === 'max_tokens') truncated = true
          }
          if (hasText) send({ type: 'done', truncated })
          else send({ type: 'error', message: 'No answer came back. Try rephrasing your question.' })
        } catch (error) {
          if (abort.signal.aborted || request.signal.aborted) return
          const message = timeout.aborted
            ? 'The answer took too long. Try again.'
            : error?.status === 429
              ? 'Sonder is busy right now. Wait a moment and try again.'
              : 'Sonder couldn’t finish the answer. Please try again.'
          send({ type: 'error', message })
        } finally {
          if (!abort.signal.aborted) controller.close()
        }
      }

      void generate()
    },
    cancel() {
      abort.abort()
    },
  })

  return new Response(body, {
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-store, no-transform',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

export const config = { path: '/api/*' }
