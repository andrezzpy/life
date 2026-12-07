import { Router } from 'express';
import type { Db } from '../db.js';
import type { LifeConfig } from '../config.js';
import { listTasks } from '../tasks.js';
import { getEmailSnapshot } from '../services/email.js';
import { getCalendarSnapshot } from '../services/calendar.js';
import { getLocation } from '../settings.js';
import { fetchWeather, isLocationFresh, type WeatherSnapshot } from '../services/weather.js';
import { nextSummaryAt, summaryStatus } from '../summary.js';
import { formatLocalDate, formatLocalTime } from '../time.js';
import { asyncHandler } from '../http.js';

export function createDashboardRouter(db: Db, config: LifeConfig): Router {
  const router = Router();

  router.get('/', asyncHandler(async (_req, res) => {
    const now = new Date();
    const location = getLocation(db);
    const fresh = isLocationFresh(location);
    let weather: WeatherSnapshot | null = null;
    if (fresh && location) {
      try {
        weather = await fetchWeather(location);
      } catch {
        weather = null;
      }
    }

    const notes = db.prepare('SELECT * FROM notes ORDER BY id DESC LIMIT 20').all();
    const links = db.prepare('SELECT * FROM links ORDER BY id DESC LIMIT 30').all();

    res.json({
      now: now.toISOString(),
      timezone: config.timezone,
      date: formatLocalDate(now),
      time: formatLocalTime(now),
      tasks: listTasks(db),
      notes,
      links,
      email: getEmailSnapshot(db),
      calendar: await getCalendarSnapshot(db, { now }),
      weather: {
        configured: Boolean(location),
        stale: Boolean(location) && !fresh,
        updatedAt: location?.updatedAt ?? null,
        data: weather,
      },
      summary: {
        ...summaryStatus(db, now, config.summaryHour, config.summaryMinute),
        nextAt: nextSummaryAt(now, config.summaryHour, config.summaryMinute).toISOString(),
      },
    });
  }));

  return router;
}
