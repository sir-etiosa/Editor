import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { formatTime } from '../format.js';
import { navigate } from '../router.js';

const ACCEPT = '.txt,.md,.docx';

export default function DocumentList() {
  const [docs, setDocs] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef(null);

  useEffect(() => {
    api.listDocuments().then(setDocs).catch((e) => setError(e.message));
  }, []);

  async function run(action) {
    setBusy(true);
    setError('');
    try {
      const doc = await action();
      navigate(`/documents/${doc.id}`);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  function importFile(file) {
    if (file) run(() => api.importDocument(file));
  }

  async function remove(doc) {
    if (!window.confirm(`Delete "${doc.title}"? This cannot be undone.`)) return;
    try {
      await api.deleteDocument(doc.id);
      setDocs((d) => ({ ...d, owned: d.owned.filter((x) => x.id !== doc.id) }));
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <main
      className={`page list-page ${dragging ? 'dragging' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setDragging(false); }}
      onDrop={(e) => { e.preventDefault(); setDragging(false); importFile(e.dataTransfer.files[0]); }}
    >
      <div className="list-actions">
        <button className="btn primary" disabled={busy} onClick={() => run(() => api.createDocument())}>
          + New document
        </button>
        <button className="btn" disabled={busy} onClick={() => fileInput.current.click()}>
          ⬆ Import file
        </button>
        <input
          ref={fileInput}
          type="file"
          accept={ACCEPT}
          hidden
          onChange={(e) => { importFile(e.target.files[0]); e.target.value = ''; }}
        />
        <span className="muted small">
          Import a <strong>.txt</strong>, <strong>.md</strong> or <strong>.docx</strong> file (max 2 MB) as a new
          document, or drop it anywhere on this page.
        </span>
      </div>
      {error && <div className="error" role="alert">{error}</div>}
      {!docs ? (
        !error && <p className="muted">Loading documents…</p>
      ) : (
        <>
          <Section title="My documents" empty="You don't own any documents yet. Create or import one above.">
            {docs.owned.map((d) => (
              <Row key={d.id} doc={d}>
                <span className="badge owner">Owner</span>
                {d.shareCount > 0 && <span className="muted small">Shared with {d.shareCount}</span>}
                <button className="btn ghost small danger" onClick={(e) => { e.stopPropagation(); remove(d); }}>
                  Delete
                </button>
              </Row>
            ))}
          </Section>
          <Section title="Shared with me" empty="Nothing has been shared with you yet.">
            {docs.shared.map((d) => (
              <Row key={d.id} doc={d}>
                <span className={`badge ${d.role}`}>{d.role === 'editor' ? 'Can edit' : 'View only'}</span>
                <span className="muted small">from {d.ownerName}</span>
              </Row>
            ))}
          </Section>
        </>
      )}
    </main>
  );
}

function Section({ title, empty, children }) {
  const has = Array.isArray(children) ? children.length > 0 : Boolean(children);
  return (
    <section className="doc-section">
      <h2>{title}</h2>
      {has ? <ul className="doc-list">{children}</ul> : <p className="muted empty">{empty}</p>}
    </section>
  );
}

function Row({ doc, children }) {
  const open = () => navigate(`/documents/${doc.id}`);
  return (
    <li className="doc-row" onClick={open} onKeyDown={(e) => e.key === 'Enter' && open()} tabIndex={0}>
      <span className="doc-icon">📄</span>
      <span className="doc-title">{doc.title}</span>
      <span className="doc-meta">
        {children}
        <span className="muted small">Edited {formatTime(doc.updatedAt)}</span>
      </span>
    </li>
  );
}
