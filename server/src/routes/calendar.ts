import { Router } from 'express';
import type { Db } from '../db.js';
import { getCalendarSnapshot, syncCalendar } from '../services/calendar.js';
import { asyncHandler } from '../http.js';

export function createCalendarRouter(db: Db): Router {
  const router = Router();

  router.get('/', asyncHandler(async (_req, res) => {
    res.json(await getCalendarSnapshot(db));
  }));

  router.post('/sync', asyncHandler(async (_req, res) => {
    try {
      res.json(await syncCalendar(db));
    } catch (error) {
      res.status(502).json({
        error: { message: error instanceof Error ? error.message : String(error) },
      });
    }
  }));

  return router;
}
