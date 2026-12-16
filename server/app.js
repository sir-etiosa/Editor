import cookieParser from 'cookie-parser';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { authRouter, loadUser, requireUser } from './auth.js';
import { HttpError } from './errors.js';
import { documentsRouter } from './routes/documents.js';

export function createApp({ db, staticDir } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));
  app.use(cookieParser());
  app.use(loadUser(db));

  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.get('/api/users', requireUser, (_req, res) => {
    // Directory of demo users, used by the share dialog's suggestions.
    res.json({ users: db.prepare('SELECT id, email, name FROM users ORDER BY name').all() });
  });
  app.use('/api/auth', authRouter(db));
  app.use('/api/documents', requireUser, documentsRouter(db));
  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Not found')));

  if (staticDir && fs.existsSync(staticDir)) {
    app.use(express.static(staticDir));
    app.get(/.*/, (_req, res) => res.sendFile(path.join(staticDir, 'index.html')));
  }

  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (err.type === 'entity.parse.failed') err = new HttpError(400, 'Malformed JSON body');
    if (err.type === 'entity.too.large') err = new HttpError(413, 'Request is too large');
    const status = err instanceof HttpError ? err.status : 500;
    if (status === 500) console.error(err);
    res.status(status).json({ error: status === 500 ? 'Something went wrong' : err.message, ...err.details });
  });
  return app;
}
