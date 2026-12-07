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
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
});

const loginSchema = z.object({
  email: z.string().trim().min(1, 'Enter your email'),
  password: z.string().min(1, 'Enter your password'),
});

const passwordSchema = z.object({
  currentPassword: z.string().min(1, 'Enter your current password'),
  newPassword: z.string().min(8, 'New password must be at least 8 characters'),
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
      res.status(400).json({ error: { message: parsed.error.issues[0]?.message ?? 'Invalid data' } });
      return;
    }
    if (userCount(db) > 0) {
      res.status(409).json({ error: { message: 'Account already configured' } });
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
      res.status(400).json({ error: { message: parsed.error.issues[0]?.message ?? 'Invalid data' } });
      return;
    }
    const email = normalizeEmail(parsed.data.email);
    if (throttle.isLocked(email)) {
      const retry = throttle.retryAfterSeconds(email);
      res.setHeader('Retry-After', String(retry));
      res.status(429).json({ error: { message: `Too many attempts. Try again in ${retry} seconds.` } });
      return;
    }
    const user = verifyCredentials(db, email, parsed.data.password);
    if (!user) {
      throttle.fail(email);
      res.status(401).json({ error: { message: 'Incorrect email or password' } });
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
      res.status(401).json({ error: { message: 'Authentication required' } });
      return;
    }
    res.json({ user });
  });

  router.post('/password', requireAuth(db), asyncHandler(async (req, res) => {
    const parsed = passwordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { message: parsed.error.issues[0]?.message ?? 'Invalid data' } });
      return;
    }
    const user = currentUser(res);
    const verified = verifyCredentials(db, user.email, parsed.data.currentPassword);
    if (!verified) {
      res.status(401).json({ error: { message: 'Current password is incorrect' } });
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
