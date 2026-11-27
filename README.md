# Sonder

Sonder is a personal AI assistant for everyday questions, writing, planning, brainstorming, and coding. It streams answers as they arrive and uses recent messages from the current conversation to answer follow-up questions. Starter prompts are editable before sending.

## Run locally

Use Node.js 24 or newer and the Netlify CLI. From the project root:

```sh
npm ci
netlify dev --port 8889
```

Open `http://localhost:8889`. The site must be linked to a Netlify project with AI Gateway enabled and at least one production deploy for live AI replies. The server uses the credentials Netlify provides; nothing needs to be configured in the browser.

Test sign-in and email links on a deployed Netlify site with Identity enabled. `npm ci` copies the locked Identity SDK browser modules into `public/vendor/`, so the frontend still runs without bundling or compiling the app.

## How it works

- The browser interface uses HTML, CSS, and native JavaScript modules. Netlify publishes it directly from `public/` without compiling it. The deploy command in `netlify.toml` installs locked production dependencies before Netlify bundles the server.
- `POST /api/chat` uses Netlify Server and the Anthropic SDK through Netlify AI Gateway. It streams newline-delimited JSON events for answer text and completion or error states.
- Conversations and drafts last only for the current page visit. Sonder does not save them to a database or browser storage. It sends the question and recent turns to the model to generate a reply, so avoid entering sensitive information.
- The dashboard shows recent chats and a count for the current visit. Anyone can chat as a guest, or create an account, confirm their email, and sign in through Netlify Identity. Signing in does not change how chats are stored.
- **Install app** opens the browser’s installation prompt when available or shows instructions for the current device. Installed apps can open from the home screen or desktop, but still need a connection to chat or sign in. The service worker caches only the offline page and its visual assets.
- Sonder does not browse the live web or perform actions on your behalf. Model answers can be wrong, and a publicly accessible site can use the project's AI Gateway credits.
