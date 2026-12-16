import fs from 'node:fs';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../server/app.js';
import { openDatabase, SEED_PASSWORD } from '../server/db.js';

let app;
beforeEach(() => {
  app = createApp({ db: openDatabase(':memory:') });
});

async function login(email) {
  const agent = request.agent(app);
  await agent.post('/api/auth/login').send({ email, password: SEED_PASSWORD }).expect(200);
  return agent;
}

describe('auth', () => {
  it('rejects bad credentials and unauthenticated access', async () => {
    await request(app).post('/api/auth/login').send({ email: 'alice@example.com', password: 'nope' }).expect(401);
    await request(app).post('/api/auth/login').send({ email: 'not-an-email', password: 'x' }).expect(400);
    await request(app).get('/api/documents').expect(401);
  });
});

describe('documents', () => {
  it('creates, renames, edits and reopens a document with formatting preserved', async () => {
    const alice = await login('alice@example.com');
    const created = await alice.post('/api/documents').send({}).expect(201);
    expect(created.body.title).toBe('Untitled document');

    const html = '<h2>Plan</h2><p><strong>bold</strong> <em>it</em> <u>under</u></p><ol><li>one</li></ol>';
    const saved = await alice
      .patch(`/api/documents/${created.body.id}`)
      .send({ title: 'Q1 plan', content: html, baseVersion: created.body.version })
      .expect(200);
    expect(saved.body.version).toBe(created.body.version + 1);

    const reopened = await alice.get(`/api/documents/${created.body.id}`).expect(200);
    expect(reopened.body.title).toBe('Q1 plan');
    expect(reopened.body.content).toBe(html);
  });

  it('strips scripts and event handlers from saved HTML', async () => {
    const alice = await login('alice@example.com');
    const { body: doc } = await alice.post('/api/documents').send({}).expect(201);
    const { body } = await alice
      .patch(`/api/documents/${doc.id}`)
      .send({ content: '<p onclick="x()">hi<script>alert(1)</script></p>', baseVersion: doc.version })
      .expect(200);
    expect(body.content).toBe('<p>hi</p>');
  });

  it('rejects a stale save instead of overwriting a newer version', async () => {
    const alice = await login('alice@example.com');
    const { body: doc } = await alice.post('/api/documents').send({}).expect(201);
    await alice.patch(`/api/documents/${doc.id}`).send({ content: '<p>first</p>', baseVersion: doc.version }).expect(200);
    const conflict = await alice
      .patch(`/api/documents/${doc.id}`)
      .send({ content: '<p>stale</p>', baseVersion: doc.version })
      .expect(409);
    expect(conflict.body.document.content).toBe('<p>first</p>');
  });

  it('validates input', async () => {
    const alice = await login('alice@example.com');
    const { body: doc } = await alice.post('/api/documents').send({}).expect(201);
    await alice.patch(`/api/documents/${doc.id}`).send({ title: '   ', baseVersion: 1 }).expect(400);
    await alice.patch(`/api/documents/${doc.id}`).send({ baseVersion: 1 }).expect(400);
    await alice.get('/api/documents/abc').expect(400);
  });
});

describe('sharing and access control', () => {
  it('lets the owner share, and enforces viewer vs editor permissions', async () => {
    const alice = await login('alice@example.com');
    const carol = await login('carol@example.com');
    const { body: doc } = await alice.post('/api/documents').send({ title: 'Secret' }).expect(201);

    // Not shared yet: Carol cannot see that it exists.
    await carol.get(`/api/documents/${doc.id}`).expect(404);

    await alice.post(`/api/documents/${doc.id}/shares`).send({ email: 'carol@example.com', role: 'viewer' }).expect(201);
    const list = await carol.get('/api/documents').expect(200);
    expect(list.body.shared.map((d) => d.id)).toContain(doc.id);
    expect(list.body.owned.map((d) => d.id)).not.toContain(doc.id);

    const read = await carol.get(`/api/documents/${doc.id}`).expect(200);
    expect(read.body.role).toBe('viewer');
    await carol.patch(`/api/documents/${doc.id}`).send({ content: '<p>x</p>', baseVersion: doc.version }).expect(403);
    await carol.post(`/api/documents/${doc.id}/shares`).send({ email: 'bob@example.com' }).expect(403);
    await carol.delete(`/api/documents/${doc.id}`).expect(403);

    // Upgrade to editor: Carol can now edit, but still cannot share or delete.
    await alice.post(`/api/documents/${doc.id}/shares`).send({ email: 'carol@example.com', role: 'editor' }).expect(201);
    await carol.patch(`/api/documents/${doc.id}`).send({ content: '<p>edited</p>', baseVersion: doc.version }).expect(200);
    await carol.delete(`/api/documents/${doc.id}`).expect(403);

    // Revoke: access disappears.
    expect(read.body.shares).toBeUndefined(); // only the owner sees the share list
    const carolId = (await alice.get(`/api/documents/${doc.id}`)).body.shares[0].id;
    await alice.delete(`/api/documents/${doc.id}/shares/${carolId}`).expect(200);
    await carol.get(`/api/documents/${doc.id}`).expect(404);
  });

  it('reports unknown users and self-shares clearly', async () => {
    const alice = await login('alice@example.com');
    const { body: doc } = await alice.post('/api/documents').send({}).expect(201);
    const missing = await alice.post(`/api/documents/${doc.id}/shares`).send({ email: 'nobody@example.com' }).expect(404);
    expect(missing.body.error).toMatch(/No user/);
    await alice.post(`/api/documents/${doc.id}/shares`).send({ email: 'alice@example.com' }).expect(400);
  });
});

describe('file import', () => {
  it('turns a markdown file into a formatted document', async () => {
    const alice = await login('alice@example.com');
    const res = await alice
      .post('/api/documents/import')
      .attach('file', Buffer.from('# Title\n\nSome **bold** text\n\n- a\n- b\n'), 'notes.md')
      .expect(201);
    expect(res.body.title).toBe('notes');
    expect(res.body.content).toContain('<h1>Title</h1>');
    expect(res.body.content).toContain('<strong>bold</strong>');
    expect(res.body.content).toContain('<ul>');
  });

  it('keeps paragraphs from plain text and escapes HTML', async () => {
    const alice = await login('alice@example.com');
    const res = await alice
      .post('/api/documents/import')
      .attach('file', Buffer.from('line one\nline two\n\n<b>not bold</b>'), 'plain.txt')
      .expect(201);
    expect(res.body.content).toBe('<p>line one<br />line two</p><p>&lt;b&gt;not bold&lt;/b&gt;</p>');
  });

  it('converts a .docx file, keeping headings, bold and lists', async () => {
    const alice = await login('alice@example.com');
    const file = fs.readFileSync(new URL('./fixtures/meeting-notes.docx', import.meta.url));
    const res = await alice.post('/api/documents/import').attach('file', file, 'meeting-notes.docx').expect(201);
    expect(res.body.title).toBe('meeting-notes');
    expect(res.body.content).toContain('<h1>Meeting notes</h1>');
    expect(res.body.content).toContain('<strong>final</strong>');
    expect(res.body.content).toContain('<li>Ship the editor</li>');
  });

  it('rejects unsupported and missing files', async () => {
    const alice = await login('alice@example.com');
    const bad = await alice.post('/api/documents/import').attach('file', Buffer.from('x'), 'image.png').expect(400);
    expect(bad.body.error).toMatch(/Unsupported file type/);
    await alice.post('/api/documents/import').expect(400);
  });
});
