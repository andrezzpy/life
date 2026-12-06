import ical from 'node-ical';
import type { VEvent } from 'node-ical';
import type { Db } from '../db.js';
import { getDb } from '../db.js';
import {
  getCalendarIcsUrl,
  getCalendarSyncState,
  setCalendarSyncState,
  type CalendarSyncState,
} from '../settings.js';
import { zonedParts, zonedWallTimeToUtc } from '../time.js';

const CACHE_MS = 10 * 60 * 1000;
const RANGE_DAYS = 8;
const MAX_ICS_BYTES = 5 * 1024 * 1024;
const MAX_EVENTS = 120;

export interface CalendarEvent {
  id: string;
  uid: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  recurring: boolean;
  location: string | null;
  calendarName: string | null;
  url: string | null;
}

export interface CalendarSnapshot {
  configured: boolean;
  status: CalendarSyncState;
  events: CalendarEvent[];
}

interface CacheEntry {
  url: string;
  at: number;
  events: CalendarEvent[];
}

let cache: CacheEntry | null = null;

function sanitizeError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message
    .replace(/https?:\/\/[^\s)]+/gi, '[URL]')
    .slice(0, 400);
}

function textValue(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'val' in value) {
    const nested = (value as { val?: unknown }).val;
    if (typeof nested === 'string') return nested;
  }
  return '';
}

function cleanText(value: unknown): string {
  return textValue(value).replace(/\s+/g, ' ').trim();
}

function eventUrl(event: VEvent): string | null {
  return typeof event.url === 'string' && event.url.trim() ? event.url.trim() : null;
}

export function calendarWindow(now = new Date()): { from: Date; to: Date } {
  const parts = zonedParts(now);
  const from = zonedWallTimeToUtc(parts.year, parts.month, parts.day, 0, 0);
  return {
    from,
    to: new Date(from.getTime() + RANGE_DAYS * 24 * 60 * 60 * 1000),
  };
}

export function parseCalendarEvents(
  body: string,
  window = calendarWindow(),
): CalendarEvent[] {
  const parsed = ical.sync.parseICS(body);
  const calendarName = cleanText(parsed.vcalendar?.['WR-CALNAME']) || null;
  const events: CalendarEvent[] = [];

  for (const item of Object.values(parsed)) {
    if (!item || item.type !== 'VEVENT') continue;
    if (item.recurrenceid) continue;
    if (item.status === 'CANCELLED') continue;

    let instances: ReturnType<typeof ical.expandRecurringEvent>;
    try {
      instances = ical.expandRecurringEvent(item, {
        from: window.from,
        to: window.to,
        includeOverrides: true,
        excludeExdates: true,
        expandOngoing: true,
      });
    } catch {
      continue;
    }

    for (const instance of instances) {
      if (instance.event.status === 'CANCELLED') continue;
      const title = cleanText(instance.summary);
      if (!title) continue;
      const start = instance.start.toISOString();
      const end = instance.end?.toISOString() ?? start;
      events.push({
        id: `${instance.event.uid}:${start}`,
        uid: instance.event.uid,
        title,
        start,
        end,
        allDay: instance.isFullDay,
        recurring: instance.isRecurring,
        location: cleanText(instance.event.location) || null,
        calendarName,
        url: eventUrl(instance.event),
      });
    }
  }

  events.sort((a, b) => {
    if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
    return a.start.localeCompare(b.start) || a.title.localeCompare(b.title, 'it');
  });

  const seen = new Set<string>();
  return events
    .filter(event => {
      if (seen.has(event.id)) return false;
      seen.add(event.id);
      return true;
    })
    .slice(0, MAX_EVENTS);
}

async function fetchIcs(url: string): Promise<string> {
  const parsed = new URL(url);
  if (parsed.protocol !== 'https:') {
    throw new Error('L’indirizzo del calendario deve usare HTTPS');
  }
  const response = await fetch(parsed, {
    headers: {
      accept: 'text/calendar, text/plain, */*',
      'user-agent': 'Life/0.1 calendar sync',
    },
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    throw new Error(`Il calendario ha risposto ${response.status}`);
  }
  const contentLength = Number(response.headers.get('content-length') ?? 0);
  if (contentLength > MAX_ICS_BYTES) {
    throw new Error('Il calendario remoto è troppo grande');
  }
  const body = await response.text();
  if (Buffer.byteLength(body, 'utf8') > MAX_ICS_BYTES) {
    throw new Error('Il calendario remoto è troppo grande');
  }
  if (!body.includes('BEGIN:VCALENDAR')) {
    throw new Error('La risposta non sembra un calendario iCalendar');
  }
  return body;
}

async function refreshCalendar(db: Db, url: string, now = new Date()): Promise<CalendarEvent[]> {
  const body = await fetchIcs(url);
  const events = parseCalendarEvents(body, calendarWindow(now));
  cache = { url, at: Date.now(), events };
  setCalendarSyncState(db, {
    lastSyncAt: new Date().toISOString(),
    lastError: null,
    eventCount: events.length,
  });
  return events;
}

export async function getCalendarSnapshot(
  db: Db = getDb(),
  options: { now?: Date; force?: boolean } = {},
): Promise<CalendarSnapshot> {
  const url = getCalendarIcsUrl(db);
  const state = getCalendarSyncState(db);
  if (!url) {
    return { configured: false, status: state, events: [] };
  }
  if (!options.force && cache?.url === url && Date.now() - cache.at < CACHE_MS) {
    return { configured: true, status: state, events: cache.events };
  }

  try {
    const events = await refreshCalendar(db, url, options.now);
    return {
      configured: true,
      status: getCalendarSyncState(db),
      events,
    };
  } catch (error) {
    const nextState: CalendarSyncState = {
      ...state,
      lastError: sanitizeError(error),
    };
    setCalendarSyncState(db, nextState);
    return {
      configured: true,
      status: nextState,
      events: cache?.url === url ? cache.events : [],
    };
  }
}

export async function syncCalendar(
  db: Db = getDb(),
  options: { now?: Date } = {},
): Promise<CalendarSnapshot> {
  const url = getCalendarIcsUrl(db);
  if (!url) {
    return { configured: false, status: getCalendarSyncState(db), events: [] };
  }
  try {
    const events = await refreshCalendar(db, url, options.now);
    return {
      configured: true,
      status: getCalendarSyncState(db),
      events,
    };
  } catch (error) {
    const state = getCalendarSyncState(db);
    const nextState: CalendarSyncState = {
      ...state,
      lastError: sanitizeError(error),
    };
    setCalendarSyncState(db, nextState);
    throw new Error(nextState.lastError ?? 'Sincronizzazione calendario non riuscita');
  }
}

export function clearCalendarCache(): void {
  cache = null;
}
