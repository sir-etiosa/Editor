import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Router } from 'express';
import { z } from 'zod';
import { HttpError, parseBody } from './errors.js';

export const SESSION_COOKIE = 'inkwell_session';

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

export function publicUser(u) {
  return { id: u.id, email: u.email, name: u.name };
}

/** Attaches req.user when a valid session cookie is present. */
export function loadUser(db) {
  const stmt = db.prepare(
    `SELECT u.id, u.email, u.name FROM sessions s JOIN users u ON u.id = s.user_id
      WHERE s.token = ? AND s.created_at > datetime('now', '-7 days')`,
  );
  return (req, _res, next) => {
    const token = req.cookies?.[SESSION_COOKIE];
    req.user = token ? stmt.get(token) ?? null : null;
    next();
  };
}

export function requireUser(req, _res, next) {
  if (!req.user) return next(new HttpError(401, 'Please log in'));
  next();
}

export function authRouter(db) {
  const r = Router();
  const cookieOpts = {
    httpOnly: true,
    sameSite: 'lax',
    // Set COOKIE_SECURE=false to run the production build over plain http on a non-localhost host.
    secure: process.env.NODE_ENV === 'production' && process.env.COOKIE_SECURE !== 'false',
    maxAge: 1000 * 60 * 60 * 24 * 7,
  };

  r.post('/login', (req, res) => {
    const { email, password } = parseBody(loginSchema, req.body);
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      throw new HttpError(401, 'Incorrect email or password');
    }
    const token = crypto.randomBytes(32).toString('hex');
    db.prepare('INSERT INTO sessions (token, user_id) VALUES (?, ?)').run(token, user.id);
    res.cookie(SESSION_COOKIE, token, cookieOpts);
    res.json({ user: publicUser(user) });
  });

  r.post('/logout', (req, res) => {
    const token = req.cookies?.[SESSION_COOKIE];
    if (token) db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    res.clearCookie(SESSION_COOKIE);
    res.json({ ok: true });
  });

  r.get('/me', (req, res) => {
    res.json({ user: req.user ? publicUser(req.user) : null });
  });

  return r;
}
