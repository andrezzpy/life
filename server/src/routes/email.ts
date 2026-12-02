import { Router } from 'express';
import type { Db } from '../db.js';
import { getEmailSnapshot, syncGmail } from '../services/email.js';
import { asyncHandler } from '../http.js';

export function createEmailRouter(db: Db): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    res.json(getEmailSnapshot(db));
  });

  router.post('/sync', asyncHandler(async (_req, res) => {
    try {
      const snapshot = await syncGmail(db);
      res.json(snapshot);
    } catch (error) {
      res.status(502).json({
        error: {
          message: error instanceof Error ? error.message : String(error),
        },
        snapshot: getEmailSnapshot(db),
      });
    }
  }));

  return router;
}
