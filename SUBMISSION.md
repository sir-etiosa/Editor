# Submission contents

| Item | Location |
| --- | --- |
| Live product URL | https://inkwell-lxca.onrender.com/ 
| Walkthrough video URL | https://drive.google.com/file/d/1-QLAgDglflZ4RiP_lnrqzsMObBWquBid/view?usp=sharing
| GitHub URL | https://github.com/sir-etiosa/Editor.git
| Setup and run instructions | [`README.md`](README.md) |
| Architecture note | [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) |
| AI workflow note | [`docs/AI_WORKFLOW.md`](docs/AI_WORKFLOW.md) |
| Screenshots of every main flow | [`docs/screenshots/`](docs/screenshots) |
| Source code | `server/` (API), `client/` (React app) |
| Automated tests | `test/api.test.js` (`npm test`), `e2e/smoke.mjs` (`npm run e2e`) |
| Sample files to import | `samples/` (`.md`, `.txt`, `.docx`) |
| Deployment config | `render.yaml` (Render Blueprint), `Dockerfile` |

## Test accounts

Password for all: **`password123`**

- `alice@example.com`: owns "Welcome to Inkwell", shared with Bob as editor
- `bob@example.com`: editor on Alice's doc, owns a private note
- `carol@example.com`: starts with nothing shared; use her to test sharing

## Status

- **Working:** create, rename, edit, autosave, reopen; bold, italic, underline, strikethrough, headings, bulleted and numbered lists; import of `.txt`/`.md`/`.docx`; sharing as viewer or editor with role changes and revoke; owned vs shared views; edit-conflict detection; Markdown/HTML export.
- **Incomplete by choice:** real-time co-editing, sign-up, comments, version history, images. The free deployment re-seeds demo data after a restart or redeploy.
- **Next 2–4 hours:** Yjs real-time editing with presence, hosted Postgres for durable demo data, version history with restore.
