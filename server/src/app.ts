import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import compression from 'compression';
import cors from 'cors';
import helmet from 'helmet';
import type { Db } from './db.js';
import type { LifeConfig } from './config.js';
import { requireAuth, csrfGuard } from './http.js';
import { createAuthRouter } from './routes/auth.js';
import { createTasksRouter } from './routes/tasks.js';
import { createLinksRouter, createNotesRouter } from './routes/content.js';
import { createSettingsRouter } from './routes/settings.js';
import { createEmailRouter } from './routes/email.js';
import { createCalendarRouter } from './routes/calendar.js';
import { createWeatherRouter } from './routes/weather.js';
import { createSummaryRouter } from './routes/summary.js';
import { createDashboardRouter } from './routes/dashboard.js';
import { LIFE_VERSION } from './version.js';

function isImmutableAsset(filePath: string): boolean {
  return filePath.includes(`${path.sep}assets${path.sep}`) || /-[A-Za-z0-9_-]{6,}\.[A-Za-z0-9]+$/.test(path.basename(filePath));
}

export function createApp(db: Db, config: LifeConfig): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxy);

  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        fontSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        frameAncestors: ["'none'"],
        upgradeInsecureRequests: null,
      },
    },
    hsts: false,
    crossOriginOpenerPolicy: { policy: 'same-origin' },
  }));

  app.use(cors({
    origin(origin, callback) {
      if (!origin) {
        callback(null, true);
        return;
      }
      const allowed = config.allowedOrigins.some(candidate => {
        try {
          return new URL(candidate).host === new URL(origin).host;
        } catch {
          return false;
        }
      });
      callback(null, allowed);
    },
    credentials: true,
  }));
  app.use(compression());
  app.use(express.json({ limit: '1mb' }));
  app.use('/api', csrfGuard(config));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', version: LIFE_VERSION, time: new Date().toISOString() });
  });
  app.get('/api/ping', (_req, res) => {
    res.json({ status: 'ok', time: new Date().toISOString() });
  });

  app.use('/api/auth', createAuthRouter(db, config));

  app.use('/api/dashboard', requireAuth(db), createDashboardRouter(db, config));
  app.use('/api/tasks', requireAuth(db), createTasksRouter(db));
  app.use('/api/notes', requireAuth(db), createNotesRouter(db));
  app.use('/api/links', requireAuth(db), createLinksRouter(db));
  app.use('/api/settings', requireAuth(db), createSettingsRouter(db, config));
  app.use('/api/email', requireAuth(db), createEmailRouter(db));
  app.use('/api/calendar', requireAuth(db), createCalendarRouter(db));
  app.use('/api/weather', requireAuth(db), createWeatherRouter(db));
  app.use('/api/summary', requireAuth(db), createSummaryRouter(db, config));

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: { message: 'Endpoint not found' } });
  });

  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[life] request error:', error instanceof Error ? error.message : error);
    if (res.headersSent) return;
    res.status(500).json({ error: { message: 'Internal server error' } });
  });

  if (fs.existsSync(config.clientDist)) {
    app.use(express.static(config.clientDist, {
      setHeaders(res, filePath) {
        res.setHeader(
          'Cache-Control',
          isImmutableAsset(filePath) ? 'public, max-age=31536000, immutable' : 'no-cache',
        );
      },
    }));
    app.use((req, res, next) => {
      if ((req.method !== 'GET' && req.method !== 'HEAD') || req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(config.clientDist, 'index.html'), {
        headers: { 'Cache-Control': 'no-cache' },
      });
    });
  }

  return app;
}
