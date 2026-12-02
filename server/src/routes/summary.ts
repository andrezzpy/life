import { Router } from 'express';
import type { Db } from '../db.js';
import type { LifeConfig } from '../config.js';
import {
  buildSummary,
  nextSummaryAt,
  sendMorningSummary,
  summaryStatus,
  summaryText,
} from '../summary.js';
import { asyncHandler } from '../http.js';

export function createSummaryRouter(db: Db, config: LifeConfig): Router {
  const router = Router();

  router.get('/', asyncHandler(async (_req, res) => {
    const status = summaryStatus(db, new Date(), config.summaryHour, config.summaryMinute);
    const data = await buildSummary(db);
    res.json({
      status: {
        ...status,
        nextAt: nextSummaryAt(new Date(), config.summaryHour, config.summaryMinute).toISOString(),
      },
      preview: summaryText(data),
    });
  }));

  router.post('/send', asyncHandler(async (_req, res) => {
    try {
      const delivery = await sendMorningSummary(db);
      res.json(delivery);
    } catch (error) {
      res.status(502).json({
        error: { message: error instanceof Error ? error.message : String(error) },
      });
    }
  }));

  return router;
}
