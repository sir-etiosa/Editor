import Placeholder from '@tiptap/extension-placeholder';
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { useCallback, useEffect, useRef, useState } from 'react';
import TurndownService from 'turndown';
import { api } from '../api.js';
import { formatTime } from '../format.js';
import { navigate } from '../router.js';
import ShareDialog from './ShareDialog.jsx';
import Toolbar from './Toolbar.jsx';

const AUTOSAVE_MS = 800;
const POLL_MS = 8000;

const STATUS_TEXT = {
  saved: 'All changes saved',
  unsaved: 'Unsaved changes…',
  saving: 'Saving…',
  error: 'Save failed. Retrying when you edit again.',
  conflict: 'Not saved: newer version exists',
};

function download(filename, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  a.click();
  URL.revokeObjectURL(url);
}

export default function EditorPage({ id, user }) {
  const [doc, setDoc] = useState(null);
  const [loadError, setLoadError] = useState('');
  const [title, setTitle] = useState('');
  const [status, setStatus] = useState('saved');
  const [saveError, setSaveError] = useState('');
  const [conflict, setConflict] = useState(null); // the newer server copy
  const [notice, setNotice] = useState('');
  const [sharing, setSharing] = useState(false);

  // Refs hold the values the async save loop needs without re-creating callbacks.
  const versionRef = useRef(0);
  const dirtyRef = useRef(false);
  const savingRef = useRef(false);
  const timerRef = useRef(null);
  const titleRef = useRef('');
  const savedTitleRef = useRef('');
  const conflictRef = useRef(null);

  const editor = useEditor({
    extensions: [StarterKit, Placeholder.configure({ placeholder: 'Start writing…' })],
    editable: false,
    shouldRerenderOnTransaction: true,
    onUpdate: () => markDirty(),
  });

  const save = useCallback(async () => {
    clearTimeout(timerRef.current);
    if (!editor || !dirtyRef.current || conflictRef.current) return;
    if (savingRef.current) {
      return; // the in-flight save reschedules itself when it sees new edits

    }
    const nextTitle = titleRef.current.trim() || savedTitleRef.current;
    savingRef.current = true;
    dirtyRef.current = false;
    let failed = false;
    setStatus('saving');
    try {
      const updated = await api.updateDocument(id, {
        title: nextTitle,
        content: editor.getHTML(),
        baseVersion: versionRef.current,
      });
      versionRef.current = updated.version;
      savedTitleRef.current = updated.title;
      setDoc(updated);
      setSaveError('');
      setStatus(dirtyRef.current ? 'unsaved' : 'saved');
    } catch (e) {
      failed = true;
      dirtyRef.current = true;
      if (e.status === 409) {
        conflictRef.current = e.body.document;
        setConflict(e.body.document);
        setStatus('conflict');
      } else {
        setSaveError(e.message);
        setStatus('error');
      }
    } finally {
      savingRef.current = false;
      // Edits made while this save was in flight still need saving.
      if (!failed && dirtyRef.current) timerRef.current = setTimeout(() => saveRef.current(), AUTOSAVE_MS);
    }
  }, [editor, id]);
  const saveRef = useRef(save);
  saveRef.current = save;

  function markDirty() {
    dirtyRef.current = true;
    setStatus('unsaved');
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => saveRef.current(), AUTOSAVE_MS);
  }

  // Load the document.
  useEffect(() => {
    if (!editor) return;
    api
      .getDocument(id)
      .then((d) => {
        versionRef.current = d.version;
        titleRef.current = savedTitleRef.current = d.title;
        setTitle(d.title);
        setDoc(d);
        editor.commands.setContent(d.content, { emitUpdate: false });
        editor.setEditable(d.permissions.edit, false); // false: don't emit an update (would mark the doc dirty)
        if (d.permissions.edit && !d.content) editor.commands.focus();
      })
      .catch((e) => setLoadError(e.status === 404 ? "This document doesn't exist or hasn't been shared with you." : e.message));
  }, [editor, id]);

  // Pick up other people's saves while this tab has no unsaved edits.
  useEffect(() => {
    if (!doc) return;
    const t = setInterval(async () => {
      if (dirtyRef.current || savingRef.current || conflictRef.current || document.hidden) return;
      try {
        const latest = await api.getDocument(id);
        if (latest.version > versionRef.current && !dirtyRef.current) {
          versionRef.current = latest.version;
          titleRef.current = savedTitleRef.current = latest.title;
          setTitle(latest.title);
          setDoc(latest);
          editor.commands.setContent(latest.content, { emitUpdate: false });
          setNotice(`Updated with ${latest.updatedBy ?? 'a collaborator'}'s latest changes`);
          setTimeout(() => setNotice(''), 4000);
        }
      } catch {
        /* transient; the next poll will retry */
      }
    }, POLL_MS);
    return () => clearInterval(t);
  }, [doc?.id, editor, id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Ctrl/Cmd+S saves now; warn before leaving with unsaved changes.
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveRef.current();
      }
    };
    const onUnload = (e) => {
      if (dirtyRef.current || savingRef.current) e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('beforeunload', onUnload);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('beforeunload', onUnload);
      clearTimeout(timerRef.current);
    };
  }, []);

  function resolveConflict(keepMine) {
    const theirs = conflictRef.current;
    conflictRef.current = null;
    setConflict(null);
    versionRef.current = theirs.version;
    if (keepMine) {
      dirtyRef.current = true;
      saveRef.current();
    } else {
      dirtyRef.current = false;
      titleRef.current = savedTitleRef.current = theirs.title;
      setTitle(theirs.title);
      setDoc(theirs);
      editor.commands.setContent(theirs.content, { emitUpdate: false });
      setStatus('saved');
    }
  }

  function onTitleChange(value) {
    titleRef.current = value;
    setTitle(value);
    markDirty();
  }

  async function goHome() {
    if (dirtyRef.current) await saveRef.current();
    navigate('/');
  }

  if (loadError) {
    return (
      <main className="page">
        <div className="error" role="alert">{loadError}</div>
        <button className="btn" onClick={() => navigate('/')}>← Back to documents</button>
      </main>
    );
  }

  const perms = doc?.permissions;
  return (
    <main className="editor-page">
      <div className="doc-header">
        <button className="btn ghost" onClick={goHome} title="Back to documents">←</button>
        <input
          className="title-input"
          value={title}
          aria-label="Document title"
          maxLength={200}
          readOnly={!perms?.rename}
          onChange={(e) => onTitleChange(e.target.value)}
          onBlur={() => { if (!title.trim()) onTitleChange(savedTitleRef.current); }}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
        {doc && (
          <>
            <span className={`save-status ${perms.edit ? status : 'readonly'}`} aria-live="polite">
              {perms.edit ? STATUS_TEXT[status] : 'View only'}
            </span>
            <div className="doc-header-actions">
              <ExportMenu editor={editor} title={title} />
              {perms.share && <button className="btn primary" onClick={() => setSharing(true)}>Share</button>}
            </div>
          </>
        )}
      </div>
      {doc && doc.role !== 'owner' && (
        <div className="info-banner">
          Shared with you by <strong>{doc.owner.name}</strong> · you {doc.role === 'editor' ? 'can edit' : 'can view'}
        </div>
      )}
      {saveError && status === 'error' && <div className="error" role="alert">{saveError}</div>}
      {conflict && (
        <div className="conflict-banner" role="alert">
          <span>
            <strong>{conflict.updatedBy ?? 'Someone'}</strong> saved this document while you were editing.
          </span>
          <button className="btn small" onClick={() => resolveConflict(false)}>Load their version</button>
          <button className="btn small primary" onClick={() => resolveConflict(true)}>Keep mine (overwrite)</button>
        </div>
      )}
      {notice && <div className="toast">{notice}</div>}
      {perms?.edit && <Toolbar editor={editor} />}
      <div className="paper">
        {!doc && <p className="muted">Loading…</p>}
        <EditorContent editor={editor} className="editor" />
      </div>
      {doc && (
        <footer className="doc-footer muted small">
          Owner: {doc.owner.name} · Last edited {formatTime(doc.updatedAt)}
          {doc.updatedBy ? ` by ${doc.updatedBy}` : ''} · Version {doc.version}
        </footer>
      )}
      {sharing && (
        <ShareDialog
          doc={doc}
          currentUser={user}
          onClose={() => setSharing(false)}
          onSharesChange={(shares) => setDoc((d) => ({ ...d, shares }))}
        />
      )}
    </main>
  );
}

function ExportMenu({ editor, title }) {
  const name = (title.trim() || 'document').replace(/[^\w\- ]+/g, '').trim() || 'document';
  return (
    <select
      className="export-select"
      value=""
      aria-label="Export"
      onChange={(e) => {
        const html = editor.getHTML();
        if (e.target.value === 'md') {
          const md = new TurndownService({ headingStyle: 'atx', bulletListMarker: '-' }).turndown(html);
          download(`${name}.md`, md, 'text/markdown');
        } else if (e.target.value === 'html') {
          download(`${name}.html`, `<!doctype html><meta charset="utf-8"><title>${name}</title>${html}`, 'text/html');
        }
        e.target.value = '';
      }}
    >
      <option value="" disabled>Export…</option>
      <option value="md">Markdown (.md)</option>
      <option value="html">HTML (.html)</option>
    </select>
  );
}
