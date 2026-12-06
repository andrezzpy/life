import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { closeDb, openDb, type Db } from '../src/db.js';
import { initEncryptionKey } from '../src/crypto.js';
import { saveCalendarConfig } from '../src/settings.js';
import { clearCalendarCache, parseCalendarEvents, syncCalendar } from '../src/services/calendar.js';

const window = {
  from: new Date('2026-12-03T00:00:00.000Z'),
  to: new Date('2026-12-10T00:00:00.000Z'),
};

const calendar = `BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//Life Test//EN
X-WR-CALNAME:Personale
BEGIN:VEVENT
UID:single
DTSTAMP:20261201T000000Z
DTSTART:20261203T100000Z
DTEND:20261203T110000Z
SUMMARY:Visita
LOCATION:Studio
END:VEVENT
BEGIN:VEVENT
UID:recurring
DTSTAMP:20261201T000000Z
DTSTART:20261203T120000Z
DTEND:20261203T130000Z
RRULE:FREQ=DAILY;COUNT=3
EXDATE:20261204T120000Z
SUMMARY:Lezione
END:VEVENT
BEGIN:VEVENT
UID:allday
DTSTAMP:20261201T000000Z
DTSTART;VALUE=DATE:20261205
DTEND;VALUE=DATE:20261206
SUMMARY:Compleanno
END:VEVENT
BEGIN:VEVENT
UID:cancelled
DTSTAMP:20261201T000000Z
DTSTART:20261203T150000Z
DTEND:20261203T160000Z
STATUS:CANCELLED
SUMMARY:Annullato
END:VEVENT
END:VCALENDAR`;

describe('calendar parser', () => {
  it('parses single, recurring and all-day events', () => {
    const events = parseCalendarEvents(calendar, window);
    expect(events.map(event => event.title)).toEqual([
      'Compleanno',
      'Visita',
      'Lezione',
      'Lezione',
    ]);
    expect(events[0]).toMatchObject({ allDay: true, calendarName: 'Personale' });
    expect(events[1]).toMatchObject({ location: 'Studio', recurring: false });
    expect(events.filter(event => event.title === 'Lezione')).toHaveLength(2);
    expect(events.some(event => event.title === 'Annullato')).toBe(false);
  });

  it('ignores events outside the requested window', () => {
    const later = parseCalendarEvents(calendar, {
      from: new Date('2026-12-20T00:00:00.000Z'),
      to: new Date('2026-12-27T00:00:00.000Z'),
    });
    expect(later).toHaveLength(0);
  });
});


describe('calendar sync', () => {
  let db: Db;

  beforeEach(() => {
    db = openDb({ dbPath: ':memory:' });
    initEncryptionKey(':memory:');
  });

  afterEach(() => {
    clearCalendarCache();
    closeDb();
    vi.unstubAllGlobals();
  });

  it('fetches and stores a calendar from HTTPS', async () => {
    const fetchMock = vi.fn(async () => new Response(calendar, { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    saveCalendarConfig(db, 'https://calendar.google.com/calendar/ical/secret/basic.ics');

    const snapshot = await syncCalendar(db, { now: new Date('2026-12-03T08:00:00.000Z') });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(snapshot.configured).toBe(true);
    expect(snapshot.status.lastError).toBeNull();
    expect(snapshot.events).toHaveLength(4);
    expect(snapshot.status.eventCount).toBe(4);
  });
});
