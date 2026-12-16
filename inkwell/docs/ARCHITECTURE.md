# Architecture note

## Shape

One Node.js process serves a JSON API (Express 5) and the built React app. Data lives in one SQLite file accessed with `better-sqlite3`. The editor is TipTap (ProseMirror) in the browser.

```
Browser (React + TipTap)
   │  fetch /api/*  (httpOnly session cookie)
   ▼
Express ── auth.js (sessions) ── access.js (roles → permissions)
   │        routes/documents.js ── importers.js / sanitize.js
   ▼
SQLite: users · sessions · documents · document_shares
```

Tables:

- `documents(id, owner_id, title, content, version, updated_at, updated_by)`
- `document_shares(document_id, user_id, role ∈ {viewer, editor})`, primary key `(document_id, user_id)`
- `users`, `sessions` (random 256-bit token, 7-day expiry)

## What I prioritized, and why

**1. A trustworthy editing loop.** The core of a docs product is "I typed it, it's saved, it's still there". The editor autosaves about a second after typing stops, shows a clear status ("Saving…", "All changes saved", "Save failed"), supports Ctrl/Cmd+S, and warns before leaving with unsaved work. Content is stored as HTML produced by TipTap, which round-trips headings, marks and lists exactly.

**2. Correct access control, in one place.** `server/access.js` maps each role (owner, editor, viewer) to capabilities (read, edit, rename, share, delete), and every document route goes through one `authorize(req, action)` helper. A user with no access gets 404 rather than 403, so document ids don't leak what exists. The UI reads the same `permissions` object from the API, so the read-only editor and hidden Share button can't drift from the server's rules.

**3. Not losing other people's work.** Once two people can edit one document, silent overwrites are the most damaging bug. Every save sends the `version` it started from, and the update only applies if that is still current (`WHERE version = ?`). Otherwise the API returns 409 with the newer copy and the UI lets the user load theirs or overwrite deliberately. Tabs with no unsaved edits poll every 8 seconds and pick up other people's saves. This is optimistic concurrency, not real-time merging. It is a deliberate step short of CRDTs.

**4. Treating document HTML as untrusted.** Documents are shared, so stored HTML is rendered in other users' browsers. Every save and every import passes through a `sanitize-html` allowlist that only keeps the tags the editor can produce. A test asserts scripts and event handlers are stripped.

**5. A useful upload flow.** Importing `.txt`, `.md` and `.docx` into a new document is the upload behavior most people actually want from a docs tool. Markdown goes through `marked`, Word through `mammoth`, and both pass through the same sanitizer. Files are size-limited (2 MB), processed in memory and never written to disk, which avoids a storage-cleanup problem on hosts with ephemeral disks.

## Deliberate tradeoffs

| Decision | Why | Cost |
| --- | --- | --- |
| SQLite over Postgres | Zero setup for reviewers, transactional, fast for this scale | Free hosting has no persistent disk, so the live demo re-seeds after a restart |
| HTML storage over ProseMirror JSON | Human-readable, easy to export, same format imports produce | Must be sanitized; schema changes are less explicit than JSON |
| Seeded users and cookie sessions, no sign-up | Sharing needs several identities; sign-up and password reset add little for the review | Not a real auth system |
| Polling + version check over WebSockets/CRDT | Gets most of the collaborative value with a fraction of the complexity | No live cursors; two people editing at the same moment must resolve a conflict |
| Tiny hand-rolled router | Two routes | Would swap for a real router as pages grow |
| One process serving API and SPA | One deploy, same origin, no CORS | Can't scale the two separately (not needed here) |

## Validation and error handling

- Request bodies are validated with `zod`. Failures become 400s with a message naming the field.
- A single Express error handler turns `HttpError`s into `{ error }` JSON and hides internal errors behind a generic 500.
- The client shows API errors inline (login, share dialog, upload, save) and handles network failures explicitly.
- Limits: title 200 characters, document 1 MB of HTML, upload 2 MB.

## Testing

- `test/api.test.js`: 11 integration tests against an in-memory database covering auth, CRUD with formatting round-trip, sanitization, conflict detection, validation, the full sharing/permission matrix and file import (including a real `.docx` fixture).
- `e2e/smoke.mjs`: a browser run through the main flows with three users, which also produced the screenshots. It caught a real bug the API tests could not: TipTap's `setEditable()` emits an update event, so viewers' tabs were marking documents dirty and trying (and failing) to save.

## What I would build next (2–4 hours)

1. **Real-time co-editing** with Yjs over a WebSocket (TipTap has first-party bindings), replacing polling and the conflict banner, plus presence avatars.
2. **Durable hosted storage**: move to hosted Postgres (Neon or Supabase free tier) behind the same queries so the live demo keeps data across restarts.
3. **Version history**: store a snapshot per save in a `document_versions` table and add a restore button. The version column already exists.
4. **Attachments and images** stored in object storage, and "Import into this document" as well as "Import as new".
5. Rate limiting on login and a proper sign-up flow.
