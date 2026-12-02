import { Router } from 'express';
import { z } from 'zod';
import type { Db } from '../db.js';
import type { LifeConfig } from '../config.js';
import {
  LoginThrottle,
  cleanupSessions,
  clearSessionCookie,
  createSession,
  createUser,
  deleteSession,
  deleteUserSessions,
  normalizeEmail,
  parseCookies,
  sessionTokenFromRequest,
  setSessionCookie,
  updatePassword,
  userCount,
  validateSession,
  verifyCredentials,
} from '../auth.js';
import { asyncHandler, currentUser, isSecureRequest, requireAuth } from '../http.js';

const setupSchema = z.object({
  email: z.string().trim().email('Inserisci un indirizzo email valido'),
  password: z.string().min(8, 'La password deve avere almeno 8 caratteri'),
});

const loginSchema = z.object({
  email: z.string().trim().min(1, 'Inserisci l’email'),
  password: z.string().min(1, 'Inserisci la password'),
});

const passwordSchema = z.object({
  currentPassword: z.string().min(1, 'Inserisci la password attuale'),
  newPassword: z.string().min(8, 'La nuova password deve avere almeno 8 caratteri'),
});

export function createAuthRouter(db: Db, config: LifeConfig): Router {
  const router = Router();
  const throttle = new LoginThrottle();

  router.get('/status', (req, res) => {
    cleanupSessions(db);
    const cookies = parseCookies(req.headers.cookie);
    const token = sessionTokenFromRequest(cookies, req.headers.authorization);
    const user = token ? validateSession(db, token) : null;
    res.json({
      configured: userCount(db) > 0,
      authenticated: Boolean(user),
      email: user?.email ?? null,
    });
  });

  router.post('/setup', asyncHandler(async (req, res) => {
    const parsed = setupSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { message: parsed.error.issues[0]?.message ?? 'Dati non validi' } });
      return;
    }
    if (userCount(db) > 0) {
      res.status(409).json({ error: { message: 'Account già configurato' } });
      return;
    }
    const user = createUser(db, parsed.data.email, parsed.data.password);
    const token = createSession(db, user.id, config.sessionDays);
    setSessionCookie(res, token, isSecureRequest(req, config), config.sessionDays);
    res.status(201).json({ user });
  }));

  router.post('/login', asyncHandler(async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { message: parsed.error.issues[0]?.message ?? 'Dati non validi' } });
      return;
    }
    const email = normalizeEmail(parsed.data.email);
    if (throttle.isLocked(email)) {
      const retry = throttle.retryAfterSeconds(email);
      res.setHeader('Retry-After', String(retry));
      res.status(429).json({ error: { message: `Troppi tentativi. Riprova tra ${retry} secondi.` } });
      return;
    }
    const user = verifyCredentials(db, email, parsed.data.password);
    if (!user) {
      throttle.fail(email);
      res.status(401).json({ error: { message: 'Email o password non corretti' } });
      return;
    }
    throttle.succeed(email);
    const token = createSession(db, user.id, config.sessionDays);
    setSessionCookie(res, token, isSecureRequest(req, config), config.sessionDays);
    res.json({ user });
  }));

  router.post('/logout', (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    const token = sessionTokenFromRequest(cookies, req.headers.authorization);
    if (token) deleteSession(db, token);
    clearSessionCookie(res, isSecureRequest(req, config));
    res.status(204).end();
  });

  router.get('/me', (req, res) => {
    const cookies = parseCookies(req.headers.cookie);
    const token = sessionTokenFromRequest(cookies, req.headers.authorization);
    const user = token ? validateSession(db, token) : null;
    if (!user) {
      res.status(401).json({ error: { message: 'Accesso richiesto' } });
      return;
    }
    res.json({ user });
  });

  router.post('/password', requireAuth(db), asyncHandler(async (req, res) => {
    const parsed = passwordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { message: parsed.error.issues[0]?.message ?? 'Dati non validi' } });
      return;
    }
    const user = currentUser(res);
    const verified = verifyCredentials(db, user.email, parsed.data.currentPassword);
    if (!verified) {
      res.status(401).json({ error: { message: 'Password attuale non corretta' } });
      return;
    }
    updatePassword(db, user.id, parsed.data.newPassword);
    deleteUserSessions(db, user.id);
    const token = createSession(db, user.id, config.sessionDays);
    setSessionCookie(res, token, isSecureRequest(req, config), config.sessionDays);
    res.json({ ok: true });
  }));

  return router;
}
