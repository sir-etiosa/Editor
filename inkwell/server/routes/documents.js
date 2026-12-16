import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { can, CAPABILITIES, roleFor } from '../access.js';
import { HttpError, parseBody } from '../errors.js';
import { importFile, ImportError, MAX_UPLOAD_BYTES } from '../importers.js';
import { sanitizeDocumentHtml } from '../sanitize.js';

const MAX_CONTENT_CHARS = 1_000_000;
const title = z.string().trim().min(1, 'Title cannot be empty').max(200, 'Title is too long');

const createSchema = z.object({ title: title.optional(), content: z.string().max(MAX_CONTENT_CHARS).optional() });
const updateSchema = z
  .object({
    title: title.optional(),
    content: z.string().max(MAX_CONTENT_CHARS, 'Document is too large').optional(),
    // The version the client last saw. Lets us reject saves that would silently
    // overwrite someone else's newer edit.
    baseVersion: z.number().int().positive(),
  })
  .refine((b) => b.title !== undefined || b.content !== undefined, 'Nothing to update');
const shareSchema = z.object({
  email: z.string().trim().email('Enter a valid email'),
  role: z.enum(['viewer', 'editor']).default('viewer'),
});

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } });

export function documentsRouter(db) {
  const r = Router();

  const getDoc = db.prepare(
    `SELECT d.id, d.title, d.content, d.version, d.created_at, d.updated_at,
            o.id AS owner_id, o.name AS owner_name, o.email AS owner_email,
            ub.name AS updated_by_name
       FROM documents d
       JOIN users o ON o.id = d.owner_id
       LEFT JOIN users ub ON ub.id = d.updated_by
      WHERE d.id = ?`,
  );
  const listShares = db.prepare(
    `SELECT u.id, u.email, u.name, s.role FROM document_shares s JOIN users u ON u.id = s.user_id
      WHERE s.document_id = ? ORDER BY u.name`,
  );

  function serialize(row, role) {
    return {
      id: row.id,
      title: row.title,
      content: row.content,
      version: row.version,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
      updatedBy: row.updated_by_name,
      owner: { id: row.owner_id, name: row.owner_name, email: row.owner_email },
      role,
      permissions: CAPABILITIES[role],
      shares: role === 'owner' ? listShares.all(row.id) : undefined,
    };
  }

  /** Load a document and enforce an action, or throw 404/403. */
  function authorize(req, action) {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'Invalid document id');
    const { exists, role } = roleFor(db, id, req.user.id);
    // Hide existence of documents the user has no access to at all.
    if (!exists || !role) throw new HttpError(404, 'Document not found');
    if (!can(role, action)) throw new HttpError(403, `You don't have permission to ${action} this document`);
    return { id, role };
  }

  function createDocument(ownerId, docTitle, html) {
    const info = db
      .prepare('INSERT INTO documents (owner_id, title, content, updated_by) VALUES (?, ?, ?, ?)')
      .run(ownerId, docTitle, sanitizeDocumentHtml(html), ownerId);
    return serialize(getDoc.get(info.lastInsertRowid), 'owner');
  }

  r.get('/', (req, res) => {
    const owned = db
      .prepare(
        `SELECT d.id, d.title, d.updated_at,
                (SELECT COUNT(*) FROM document_shares s WHERE s.document_id = d.id) AS share_count
           FROM documents d WHERE d.owner_id = ? ORDER BY d.updated_at DESC`,
      )
      .all(req.user.id)
      .map((d) => ({ id: d.id, title: d.title, updatedAt: d.updated_at, shareCount: d.share_count, role: 'owner' }));
    const shared = db
      .prepare(
        `SELECT d.id, d.title, d.updated_at, s.role, o.name AS owner_name
           FROM document_shares s
           JOIN documents d ON d.id = s.document_id
           JOIN users o ON o.id = d.owner_id
          WHERE s.user_id = ? ORDER BY d.updated_at DESC`,
      )
      .all(req.user.id)
      .map((d) => ({ id: d.id, title: d.title, updatedAt: d.updated_at, role: d.role, ownerName: d.owner_name }));
    res.json({ owned, shared });
  });

  r.post('/', (req, res) => {
    const body = parseBody(createSchema, req.body);
    res.status(201).json(createDocument(req.user.id, body.title ?? 'Untitled document', body.content ?? ''));
  });

  r.post('/import', (req, res, next) => {
    upload.single('file')(req, res, async (err) => {
      try {
        if (err?.code === 'LIMIT_FILE_SIZE') throw new HttpError(413, 'File is larger than 2 MB');
        if (err) throw new HttpError(400, err.message);
        if (!req.file) throw new HttpError(400, 'Choose a file to upload');
        const { title: docTitle, html } = await importFile(req.file);
        res.status(201).json(createDocument(req.user.id, docTitle, html));
      } catch (e) {
        next(e instanceof ImportError ? new HttpError(400, e.message) : e);
      }
    });
  });

  r.get('/:id', (req, res) => {
    const { id, role } = authorize(req, 'read');
    res.json(serialize(getDoc.get(id), role));
  });

  r.patch('/:id', (req, res) => {
    const body = parseBody(updateSchema, req.body);
    const { id, role } = authorize(req, body.content !== undefined ? 'edit' : 'rename');
    const current = getDoc.get(id);
    if (current.version !== body.baseVersion) {
      throw new HttpError(409, `${current.updated_by_name ?? 'Someone'} saved a newer version of this document`, {
        document: serialize(current, role),
      });
    }
    db.prepare(
      `UPDATE documents SET title = COALESCE(@title, title), content = COALESCE(@content, content),
              version = version + 1, updated_at = datetime('now'), updated_by = @userId
        WHERE id = @id AND version = @baseVersion`,
    ).run({
      id,
      userId: req.user.id,
      baseVersion: body.baseVersion,
      title: body.title ?? null,
      content: body.content !== undefined ? sanitizeDocumentHtml(body.content) : null,
    });
    res.json(serialize(getDoc.get(id), role));
  });

  r.delete('/:id', (req, res) => {
    const { id } = authorize(req, 'delete');
    db.prepare('DELETE FROM documents WHERE id = ?').run(id);
    res.status(204).end();
  });

  r.post('/:id/shares', (req, res) => {
    const { id } = authorize(req, 'share');
    const { email, role } = parseBody(shareSchema, req.body);
    const target = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
    if (!target) throw new HttpError(404, `No user with email ${email}`);
    if (target.id === req.user.id) throw new HttpError(400, 'You already own this document');
    db.prepare(
      `INSERT INTO document_shares (document_id, user_id, role) VALUES (?, ?, ?)
       ON CONFLICT (document_id, user_id) DO UPDATE SET role = excluded.role`,
    ).run(id, target.id, role);
    res.status(201).json({ shares: listShares.all(id) });
  });

  r.delete('/:id/shares/:userId', (req, res) => {
    const { id } = authorize(req, 'share');
    db.prepare('DELETE FROM document_shares WHERE document_id = ? AND user_id = ?').run(id, Number(req.params.userId));
    res.json({ shares: listShares.all(id) });
  });

  return r;
}
