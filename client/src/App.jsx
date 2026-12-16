import { useEffect, useState } from 'react';
import { api } from './api.js';
import DocumentList from './components/DocumentList.jsx';
import EditorPage from './components/EditorPage.jsx';
import Login from './components/Login.jsx';
import { navigate, usePath } from './router.js';

export default function App() {
  const [user, setUser] = useState(undefined); // undefined = still checking session
  const path = usePath();

  useEffect(() => {
    api.me().then((r) => setUser(r.user)).catch(() => setUser(null));
  }, []);

  if (user === undefined) return <div className="center muted">Loading…</div>;
  if (!user) return <Login onLogin={setUser} />;

  const logout = async () => {
    await api.logout().catch(() => {});
    setUser(null);
    navigate('/');
  };

  const docMatch = path.match(/^\/documents\/(\d+)$/);
  return (
    <div className="app">
      <header className="topbar">
        <a className="brand" href="/" onClick={(e) => { e.preventDefault(); navigate('/'); }}>
          ✒️ Inkwell
        </a>
        <div className="topbar-right">
          <span className="muted" title={user.email}>{user.name}</span>
          <button className="btn ghost" onClick={logout}>Log out</button>
        </div>
      </header>
      {docMatch ? <EditorPage key={docMatch[1]} id={Number(docMatch[1])} user={user} /> : <DocumentList user={user} />}
    </div>
  );
}
