import { useState } from 'react';
import { api } from '../api.js';

const DEMO_USERS = [
  { email: 'alice@example.com', name: 'Alice', note: 'owns the welcome doc' },
  { email: 'bob@example.com', name: 'Bob', note: 'editor on the welcome doc' },
  { email: 'carol@example.com', name: 'Carol', note: 'no access yet' },
];

export default function Login({ onLogin }) {
  const [email, setEmail] = useState('alice@example.com');
  const [password, setPassword] = useState('password123');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      onLogin((await api.login(email, password)).user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login-wrap">
      <form className="card login" onSubmit={submit}>
        <h1>✒️ Inkwell</h1>
        <p className="muted">A small collaborative document editor.</p>
        <label>
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
        </label>
        <label>
          Password
          <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        </label>
        {error && <div className="error" role="alert">{error}</div>}
        <button className="btn primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <div className="demo-users">
          <div className="muted small">Demo accounts (password <code>password123</code>):</div>
          {DEMO_USERS.map((u) => (
            <button type="button" key={u.email} className="chip" onClick={() => { setEmail(u.email); setPassword('password123'); }}>
              <strong>{u.name}</strong> <span className="muted">· {u.note}</span>
            </button>
          ))}
        </div>
      </form>
    </div>
  );
}
