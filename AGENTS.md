# Sonder project guide

- `public/index.html` contains the workspace markup, sharing metadata, and inline SVG icon definitions. `public/styles.css` owns design tokens, responsive layout, and interaction states.
- `public/app.js` manages drafts, session-only conversations, and the streaming request lifecycle. `public/markdown.js` renders a small Markdown subset with DOM APIs. Keep model and user text out of `innerHTML`.
- `netlify/server/index.mjs` is the only backend entrypoint. Keep model calls and credentials on the server. The chat API validates alternating `user` and `assistant` messages and sends newline-delimited `ready`, `delta`, `done`, or `error` events. Update client and server together if the protocol changes.
- Conversations intentionally reset when the page reloads. If persistent storage becomes a requirement, use Netlify Database rather than adding browser or server file storage.
- Use Node.js 24 or newer for Netlify Server. The frontend is served directly from `public/` and does not require a build step.
