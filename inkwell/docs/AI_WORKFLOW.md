# AI workflow note

> **Etiosa: review and edit this before submitting.** It describes what happened in the build session accurately, but the reviewer wants *your* judgment. Add your own review findings in the marked spots, and remove anything you didn't do.

## Tools used

- **Claude Code (Claude Opus 5.5)**, run as an agent in a Claude project: wrote most of the code, tests, docs and deployment config from the assignment brief, ran the test suites, and drove a headless browser to check the UI.
- **Playwright** (through the `e2e/smoke.mjs` script) to exercise the real UI with three users and capture screenshots for review.
- *[Add anything else you used, e.g. Copilot in your editor, ChatGPT for review.]*

## Where AI materially sped things up

- **Scaffolding the full stack** (Express API, SQLite schema, React app, TipTap toolbar, styles) in one pass instead of a few hours of boilerplate.
- **Library integration details**: TipTap v3's StarterKit already including Underline, `mammoth` for `.docx`, `marked` for Markdown, `multer` limits and error codes.
- **Test writing**: the permission-matrix test (share as viewer → blocked from editing/sharing/deleting → upgrade to editor → revoke) was produced quickly and is the most valuable test in the repo.
- **Docs and deploy config**: README, this note, `render.yaml` and `Dockerfile`.

## What was changed or rejected

- **Rejected real-time co-editing (Yjs/CRDT) for this scope.** It would have consumed most of the time budget. Optimistic concurrency (version numbers, 409 on stale saves, a "load theirs / keep mine" choice) plus polling gives safe multi-user editing for a fraction of the complexity.
- **Fixed a viewer bug found in browser testing.** The first version called TipTap's `editor.setEditable(...)`, which emits an `update` event by default. For viewers this marked the document dirty and triggered a save that the server rejected with 403, and the UI hid it behind "View only". API tests couldn't catch it; the browser smoke test did (a viewer never received live updates). Fix: `setEditable(x, false)`.
- **Rewrote the autosave retry logic.** The first draft re-queued saves using a timer check that could never be true, and retried failed saves in a loop. The final version saves edits made during an in-flight save, but does not hammer the server after an error (the user retries by editing or pressing Ctrl/Cmd+S).
- **UI changes after reviewing screenshots**: tightened list spacing (TipTap wraps list items in `<p>`), hid the formatting toolbar for viewers instead of showing it disabled, removed a misleading "✓" next to "View only", and made the conflict status explicit ("Not saved: newer version exists").
- **Added things the first draft didn't have**: server-side session expiry, HTML sanitization on every save (not only imports), and returning 404 rather than 403 for documents you can't access.
- *[Add anything you personally changed or pushed back on after reading the code.]*

## How correctness, UX and reliability were verified

- **Automated API tests** (`npm test`, 11 tests): run after every server change. They use an in-memory database, so each test starts from the same seeded state.
- **Browser smoke test** (`npm run e2e`): creates and formats a document, reloads and asserts every mark and list survived, shares it, checks the viewer is read-only and receives the owner's edits, forces a concurrent-edit conflict between two users and resolves it, imports `.md` and `.docx`, rejects a `.png`, and confirms an unshared document is hidden. It fails on any unexpected browser console error.
- **Screenshot review** of each step (in `docs/screenshots/`), which drove the UI fixes above.
- **Code reading of the security-relevant paths**: every document route goes through one `authorize()` helper; stored HTML is sanitized; sessions are httpOnly cookies.
- *[Add your own checks, e.g. "I tested the deployed URL on my phone", "I read every server file".]*
