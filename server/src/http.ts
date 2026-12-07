import type { NextFunction, Request, RequestHandler, Response } from 'express';
import type { Db } from './db.js';
import type { LifeConfig } from './config.js';
import {
  parseCookies,
  sessionTokenFromRequest,
  validateSession,
  type SessionUser,
} from './auth.js';

export type AsyncHandler = (
  req: Request,
  res: Response,
  next: NextFunction,
) => Promise<unknown> | unknown;

export function asyncHandler(handler: AsyncHandler): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

export function requestUser(db: Db, req: Request): SessionUser | null {
  const cookies = parseCookies(req.headers.cookie);
  const token = sessionTokenFromRequest(cookies, req.headers.authorization);
  if (!token) return null;
  return validateSession(db, token);
}

export function requireAuth(db: Db): RequestHandler {
  return (req, res, next) => {
    const user = requestUser(db, req);
    if (!user) {
      res.status(401).json({ error: { message: 'Authentication required' } });
      return;
    }
    res.locals.user = user;
    next();
  };
}

export function currentUser(res: Response): SessionUser {
  return res.locals.user as SessionUser;
}

export function isSecureRequest(req: Request, config: LifeConfig): boolean {
  if (config.secureCookies !== undefined) return config.secureCookies;
  const forwarded = String(req.headers['x-forwarded-proto'] ?? '')
    .split(',')[0]
    ?.trim()
    .toLowerCase();
  return req.secure || forwarded === 'https';
}

function originHost(origin: string): string | null {
  try {
    return new URL(origin).host.toLowerCase();
  } catch {
    return null;
  }
}

export function isAllowedOrigin(origin: string | undefined, req: Request, config: LifeConfig): boolean {
  if (!origin) return true;
  const host = originHost(origin);
  if (!host) return false;

  const requestHosts = [
    String(req.headers.host ?? '').toLowerCase(),
    config.trustProxy ? String(req.headers['x-forwarded-host'] ?? '').split(',')[0]?.trim().toLowerCase() : '',
  ].filter(Boolean);
  if (requestHosts.includes(host)) return true;
  return config.allowedOrigins.some(allowed => originHost(allowed) === host);
}

export function csrfGuard(config: LifeConfig): RequestHandler {
  return (req, res, next) => {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
      next();
      return;
    }
    if (!isAllowedOrigin(req.headers.origin, req, config)) {
      res.status(403).json({ error: { message: 'Origin not allowed' } });
      return;
    }
    next();
  };
}
