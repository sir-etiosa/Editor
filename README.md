# Inkwell — a small collaborative document editor

Inkwell is a focused slice of a Google-Docs-style product: create and format documents in the browser, import files as new documents, and share documents with other users as viewers or editors. Everything is persisted in SQLite.

- **Live demo:** https://inkwell-lxca.onrender.com (may take about a minute to wake up)
- **Walkthrough video:** https://drive.google.com/file/d/1-QLAgDglflZ4RiP_lnrqzsMObBWquBid/view?usp=sharing
- **Architecture note:** [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- **AI workflow note:** [`docs/AI_WORKFLOW.md`](docs/AI_WORKFLOW.md)
- **Screenshots:** [`docs/screenshots/`](docs/screenshots)

## Demo accounts

All seeded accounts use the password **`password123`**. The login page has one-click buttons for each.

| User | Email | Starting state |
| --- | --- | --- |
| Alice | `alice@example.com` | Owns "Welcome to Inkwell", shared with Bob as an editor |
| Bob | `bob@example.com` | Can edit Alice's welcome doc; owns a private note |
| Carol | `carol@example.com` | Nothing shared yet; use her to test sharing from scratch |

**Fastest way to review sharing:** log in as Alice in a normal window and as Carol in a private window. Share a document with `carol@example.com` as "Can view", and it appears under Carol's "Shared with me" as read-only. Switch her to "Can edit" and she can type into it. Edits made in one window show up in the other within about 8 seconds.

## Features

| Area | What works |
| --- | --- |
| Documents | Create, rename (click the title), edit, delete (owner only), autosave ~1s after you stop typing, Ctrl/Cmd+S to save now, warning before leaving with unsaved changes |
| Formatting | Bold, italic, underline, strikethrough, Heading 1–3, bulleted and numbered lists, quotes, undo/redo, standard keyboard shortcuts |
| File upload | Import **`.txt`, `.md` or `.docx`** (max 2 MB) as a new editable document, by button or drag and drop. Markdown and Word headings, emphasis and lists are preserved. Other types are rejected with a clear message. |
| Sharing | Owner shares by email as **viewer** or **editor**, changes roles, revokes access. Home page separates "My documents" from "Shared with me" with role badges. Viewers get a read-only editor. |
| Persistence | SQLite. Content is stored as sanitized HTML, so formatting survives reloads exactly. |
| Concurrency | Every save carries the version it was based on. If someone else saved in between, the server refuses (HTTP 409) and the UI offers "Load their version" or "Keep mine". Idle tabs pull in other people's changes automatically. |
| Export (stretch) | Download as Markdown or HTML |

## Run locally

Requires **Node.js 20+** (22 recommended).

```bash
npm install
npm run dev        # API on :3001 and Vite dev server on http://localhost:5173
```

Open http://localhost:5173 and sign in with a demo account. The database file is created at `data/inkwell.db` and seeded on first start. Delete that file to reset the demo data.

Production-style run (one process serves the API and the built frontend):

```bash
npm run build
npm start          # http://localhost:3001
```

Environment variables (all optional):

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3001` | HTTP port |
| `DATABASE_PATH` | `./data/inkwell.db` | SQLite file location |
| `COOKIE_SECURE` | on in production | Set to `false` to serve the production build over plain http from a non-localhost host |

## Tests

```bash
npm test           # 11 API tests (Vitest + Supertest, in-memory SQLite)
```

They cover login, create/rename/edit/reopen with formatting preserved, HTML sanitization, stale-save conflicts, input validation, the full share → view-only → editor → revoke permission matrix, and `.md`/`.txt`/`.docx` import including rejected types.

There is also a browser smoke test that drives the real UI with three users (formatting and reload, sharing, read-only viewer, live update, edit conflict, imports, error states) and saves the screenshots in `docs/screenshots/`:

```bash
npm run build && DATABASE_PATH=/tmp/smoke.db npm start &   # fresh database
CHROME_PATH=/path/to/chrome npm run e2e
```

## Deploy

**Render (free, no credit card):** push this repo to GitHub, then in Render choose **New → Blueprint** and select the repo. [`render.yaml`](render.yaml) configures the build (`npm ci && npm run build`), start command and health check.

Note: Render's free tier has no persistent disk, and free services sleep after 15 minutes idle (the first request then takes ~30–60 s). Data persists across page refreshes and normal use, but a restart or redeploy re-seeds the demo data. For durable storage, use the included [`Dockerfile`](Dockerfile) on any host with a volume mounted at `/data` (for example Fly.io), or a paid Render disk.

## Project layout

```
server/            Express API
  app.js           app wiring, error handling, static hosting
  auth.js          login/logout, session cookie
  access.js        the one place that maps roles to permissions
  routes/documents.js  documents, import and sharing endpoints
  importers.js     .txt / .md / .docx → HTML
  sanitize.js      HTML allowlist applied to every save and import
  db.js            schema and demo seed data
client/src/        React app (Vite)
  components/EditorPage.jsx  editor, autosave, conflict handling, polling
  components/ShareDialog.jsx, DocumentList.jsx, Toolbar.jsx, Login.jsx
test/              API tests
e2e/               browser smoke test
samples/           example .md, .txt and .docx files to try importing
```

## Status

**Working end to end:** everything in the feature table above, locally and in the deployed build.

**Intentionally not built:** real-time co-editing (cursors, merging keystrokes), sign-up and password reset, comments, version history, images and tables in documents, PDF import.

**Next 2–4 hours:** see the end of [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).
