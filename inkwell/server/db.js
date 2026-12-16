import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import fs from 'node:fs';
import path from 'node:path';

export const SEED_USERS = [
  { email: 'alice@example.com', name: 'Alice Owner' },
  { email: 'bob@example.com', name: 'Bob Collaborator' },
  { email: 'carol@example.com', name: 'Carol Viewer' },
];
export const SEED_PASSWORD = 'password123';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  password_hash TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS documents (
  id INTEGER PRIMARY KEY,
  owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  content TEXT NOT NULL DEFAULT '',
  version INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_by INTEGER REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS document_shares (
  document_id INTEGER NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('viewer', 'editor')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (document_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_documents_owner ON documents(owner_id);
CREATE INDEX IF NOT EXISTS idx_shares_user ON document_shares(user_id);
`;

const WELCOME_HTML = `<h1>Welcome to Inkwell</h1>
<p>This is a <strong>sample document</strong> owned by Alice and shared with Bob as an <em>editor</em>.</p>
<h2>Things to try</h2>
<ul><li>Format text with the toolbar or <u>keyboard shortcuts</u> (Ctrl/Cmd+B, I, U)</li><li>Import a .txt, .md or .docx file from the home page</li><li>Share a document with another seeded user</li></ul>
<ol><li>Log in as Alice</li><li>Open Share and add carol@example.com as a viewer</li><li>Log in as Carol and see it under "Shared with me"</li></ol>`;

/** Open (or create) the database, apply the schema, and seed demo data once. */
export function openDatabase(file = process.env.DATABASE_PATH || './data/inkwell.db') {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA);
  seed(db);
  return db;
}

function seed(db) {
  const count = db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  if (count > 0) return;
  // Low cost factor: these are public demo credentials, and it keeps tests fast.
  const hash = bcrypt.hashSync(SEED_PASSWORD, 8);
  const insertUser = db.prepare('INSERT INTO users (email, name, password_hash) VALUES (?, ?, ?)');
  db.transaction(() => {
    const ids = SEED_USERS.map((u) => insertUser.run(u.email, u.name, hash).lastInsertRowid);
    const doc = db
      .prepare('INSERT INTO documents (owner_id, title, content, updated_by) VALUES (?, ?, ?, ?)')
      .run(ids[0], 'Welcome to Inkwell', WELCOME_HTML, ids[0]);
    db.prepare("INSERT INTO document_shares (document_id, user_id, role) VALUES (?, ?, 'editor')").run(
      doc.lastInsertRowid,
      ids[1],
    );
    db.prepare('INSERT INTO documents (owner_id, title, content, updated_by) VALUES (?, ?, ?, ?)').run(
      ids[1],
      "Bob's private notes",
      '<p>Only Bob can see this until he shares it.</p>',
      ids[1],
    );
  })();
}
