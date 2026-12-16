import { useEffect, useState } from 'react';
import { api } from '../api.js';

export default function ShareDialog({ doc, currentUser, onClose, onSharesChange }) {
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('viewer');
  const [users, setUsers] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.users().then((r) => setUsers(r.users)).catch(() => {});
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function act(fn) {
    setBusy(true);
    setError('');
    try {
      const { shares } = await fn();
      onSharesChange(shares);
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function add(e) {
    e.preventDefault();
    if (await act(() => api.share(doc.id, email, role))) setEmail('');
  }

  const sharedIds = new Set(doc.shares.map((s) => s.id));
  const suggestions = users.filter((u) => u.id !== currentUser.id && !sharedIds.has(u.id));

  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="card modal" role="dialog" aria-modal="true" aria-labelledby="share-title">
        <h2 id="share-title">Share “{doc.title}”</h2>
        <form className="share-form" onSubmit={add}>
          <input
            type="email"
            placeholder="Email address"
            list="share-users"
            value={email}
            onChange={(e) => { setEmail(e.target.value); setError(''); }}
            required
            autoFocus
          />
          <datalist id="share-users">
            {suggestions.map((u) => <option key={u.id} value={u.email}>{u.name}</option>)}
          </datalist>
          <select value={role} onChange={(e) => setRole(e.target.value)} aria-label="Access level">
            <option value="viewer">Can view</option>
            <option value="editor">Can edit</option>
          </select>
          <button className="btn primary" disabled={busy}>Share</button>
        </form>
        {error && <div className="error" role="alert">{error}</div>}
        <ul className="share-list">
          <li>
            <span><strong>{currentUser.name}</strong> <span className="muted small">{currentUser.email}</span></span>
            <span className="badge owner">Owner</span>
          </li>
          {doc.shares.map((s) => (
            <li key={s.id}>
              <span><strong>{s.name}</strong> <span className="muted small">{s.email}</span></span>
              <span className="share-controls">
                <select
                  value={s.role}
                  disabled={busy}
                  aria-label={`Access for ${s.name}`}
                  onChange={(e) => act(() => api.share(doc.id, s.email, e.target.value))}
                >
                  <option value="viewer">Can view</option>
                  <option value="editor">Can edit</option>
                </select>
                <button className="btn ghost small danger" disabled={busy} onClick={() => act(() => api.unshare(doc.id, s.id))}>
                  Remove
                </button>
              </span>
            </li>
          ))}
        </ul>
        <p className="muted small">Editors can change the text and title. Only the owner can share or delete.</p>
        <div className="modal-actions">
          <button className="btn" onClick={onClose}>Done</button>
        </div>
      </div>
    </div>
  );
}
