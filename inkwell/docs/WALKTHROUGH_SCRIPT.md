# Walkthrough video script (about 4 minutes)

Setup before recording: open the live URL in a normal window (Alice) and a private window (Carol), side by side. Have `samples/project-brief.md` and `samples/meeting-notes.docx` handy. If the Render app was asleep, load it once first.

**0:00 – 0:20 · Intro**
"This is Inkwell, a small collaborative document editor. I focused on three things: an editing loop you can trust, real access control for sharing, and not losing anyone's work when two people edit."

**0:20 – 1:20 · Create and edit (Alice)**
- Log in with the Alice demo button. Point out "My documents" vs "Shared with me".
- New document. Rename it by clicking the title.
- Type a heading (Text style → Heading 1), a paragraph with bold, italic and underline, a bulleted list and a numbered list.
- Point at the status: "Saving…" then "All changes saved". Refresh the page: everything is still there.

**1:20 – 2:00 · Upload**
- Back to home. Import `project-brief.md`: headings, bold and lists come through. Then drag in `meeting-notes.docx`.
- Try a `.png`: clear error. "I limited it to .txt, .md and .docx up to 2 MB, and that's stated in the UI and README."

**2:00 – 3:00 · Sharing (Alice and Carol)**
- In Alice's document, click Share, add `carol@example.com` as "Can view". Try a non-existent email to show the error.
- In Carol's window: the doc is under "Shared with me" with a "View only" badge; the editor is read-only.
- Alice types a line: within a few seconds it appears for Carol.
- Alice switches Carol to "Can edit": Carol can now type. Mention that only the owner can share or delete.
- Optional: open the welcome doc as Alice and Bob, edit both, show the conflict banner.

**3:00 – 3:40 · Engineering decisions and scope cuts**
- SQLite + Express + React/TipTap, one deploy. Content stored as sanitized HTML.
- One `access.js` file maps roles to permissions; every route uses it.
- Optimistic concurrency with version numbers instead of real-time CRDTs: a deliberate cut.
- Deprioritized: live co-editing, sign-up, comments, version history, images. Free hosting re-seeds data after restarts.
- Tests: 11 API tests plus a browser smoke test.

**3:40 – 4:20 · How AI helped**
- Used Claude Code to scaffold and implement; speak to where it sped you up.
- Give one concrete catch: the browser test found viewers' tabs silently trying to save because of a TipTap default, which unit tests missed.
- Say how you reviewed the output (your own words).
