import { Router } from 'express';
import { z } from 'zod';
import type { Db } from '../db.js';
import { deleteSetting, getSetting } from '../db.js';
import { getLocation, setLocation, SETTING_KEYS } from '../settings.js';
import { fetchWeather, isLocationFresh } from '../services/weather.js';
import { asyncHandler } from '../http.js';

const locationSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

export function createWeatherRouter(db: Db): Router {
  const router = Router();

  router.get('/', asyncHandler(async (_req, res) => {
    const location = getLocation(db);
    if (!location) {
      res.json({ configured: false, stale: false, weather: null });
      return;
    }
    const fresh = isLocationFresh(location);
    if (!fresh) {
      res.json({ configured: true, stale: true, weather: null });
      return;
    }
    try {
      const weather = await fetchWeather(location);
      res.json({ configured: true, stale: false, weather });
    } catch (error) {
      res.status(502).json({
        error: { message: error instanceof Error ? error.message : String(error) },
        configured: true,
        stale: false,
        weather: null,
      });
    }
  }));

  router.post('/location', (req, res) => {
    const parsed = locationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { message: 'Coordinate non valide' } });
      return;
    }
    const location = setLocation(db, parsed.data.latitude, parsed.data.longitude);
    res.json({ ok: true, updatedAt: location.updatedAt });
  });

  router.delete('/location', (_req, res) => {
    if (getSetting(db, SETTING_KEYS.location)) {
      deleteSetting(db, SETTING_KEYS.location);
    }
    res.status(204).end();
  });

  return router;
}
