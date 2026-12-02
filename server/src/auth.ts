import crypto from 'node:crypto';
import type { Db } from './db.js';
import { hashPassword, verifyPassword } from './password.js';

export const SESSION_COOKIE = 'life_session';

export interface SessionUser {
  id: number;
  email: string;
}

export interface LoginThrottleEntry {
  count: number;
  lockedUntil: number;
}

const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 15 * 60 * 1000;
const MAX_TRACKED = 10_000;

export class LoginThrottle {
  private readonly attempts = new Map<string, LoginThrottleEntry>();

  isLocked(email: string): boolean {
    const entry = this.attempts.get(email);
    return Boolean(entry && entry.lockedUntil > Date.now());
  }

  retryAfterSeconds(email: string): number {
    const entry = this.attempts.get(email);
    if (!entry || entry.lockedUntil <= Date.now()) return 0;
    return Math.max(1, Math.ceil((entry.lockedUntil - Date.now()) / 1000));
  }

  fail(email: string): void {
    const entry = this.attempts.get(email) ?? { count: 0, lockedUntil: 0 };
    entry.count += 1;
    if (entry.count >= MAX_ATTEMPTS) {
      entry.lockedUntil = Date.now() + LOCKOUT_MS;
      entry.count = 0;
    }
    this.attempts.set(email, entry);
    if (this.attempts.size > MAX_TRACKED) {
      const now = Date.now();
      for (const [key, value] of this.attempts) {
        if (key !== email && value.lockedUntil <= now) this.attempts.delete(key);
      }
    }
  }

  succeed(email: string): void {
    this.attempts.delete(email);
  }
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function userCount(db: Db): number {
  const row = db.prepare('SELECT COUNT(*) AS c FROM users').get() as { c: number };
  return row.c;
}

export function createUser(db: Db, email: string, password: string): SessionUser {
  const normalized = normalizeEmail(email);
  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalized);
  if (existing) {
    const error = new Error('Esiste già un account con questo indirizzo') as Error & { code?: string };
    error.code = 'email_taken';
    throw error;
  }
  const result = db.prepare(
    'INSERT INTO users (email, password_hash) VALUES (?, ?)',
  ).run(normalized, hashPassword(password));
  return { id: Number(result.lastInsertRowid), email: normalized };
}

export function verifyCredentials(db: Db, email: string, password: string): SessionUser | null {
  const row = db.prepare(
    'SELECT id, email, password_hash FROM users WHERE email = ?',
  ).get(normalizeEmail(email)) as
    | { id: number; email: string; password_hash: string }
    | undefined;
  if (!row || !verifyPassword(password, row.password_hash)) return null;
  return { id: row.id, email: row.email };
}

export function createSession(db: Db, userId: number, days: number): string {
  const token = crypto.randomBytes(32).toString('hex');
  db.prepare(
    'INSERT INTO sessions (token_hash, user_id, expires_at_ms) VALUES (?, ?, ?)',
  ).run(hashSessionToken(token), userId, Date.now() + days * 24 * 60 * 60 * 1000);
  return token;
}

export function validateSession(db: Db, token: string): SessionUser | null {
  if (!token) return null;
  const row = db.prepare(`
    SELECT u.id, u.email
      FROM sessions s
      JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at_ms > ?
  `).get(hashSessionToken(token), Date.now()) as
    | { id: number; email: string }
    | undefined;
  return row ? { id: row.id, email: row.email } : null;
}

export function deleteSession(db: Db, token: string): void {
  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashSessionToken(token));
}

export function deleteUserSessions(db: Db, userId: number): void {
  db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
}

export function updatePassword(db: Db, userId: number, password: string): void {
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(password), userId);
}

export function cleanupSessions(db: Db): void {
  db.prepare('DELETE FROM sessions WHERE expires_at_ms <= ?').run(Date.now());
}

export function parseCookies(header: string | undefined): Record<string, string> {
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index < 0) continue;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (!name) continue;
    try {
      result[name] = decodeURIComponent(value);
    } catch {
      result[name] = value;
    }
  }
  return result;
}

export function sessionTokenFromRequest(cookies: Record<string, string>, authorization?: string): string | undefined {
  const bearer = authorization?.replace(/^Bearer\s+/i, '').trim();
  return bearer || cookies[SESSION_COOKIE];
}

export function setSessionCookie(res: import('express').Response, token: string, secure: boolean, days: number): void {
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: days * 24 * 60 * 60 * 1000,
  });
}

export function clearSessionCookie(res: import('express').Response, secure: boolean): void {
  res.clearCookie(SESSION_COOKIE, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
  });
}
