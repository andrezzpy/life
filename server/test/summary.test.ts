import { describe, expect, it } from 'vitest';
import { closeDb, openDb } from '../src/db.js';
import { initEncryptionKey } from '../src/crypto.js';
import { saveGmailConfig, saveTelegramConfig } from '../src/settings.js';
import {
  shouldSendScheduledSummary,
  summaryStatus,
  summaryText,
  type SummaryData,
} from '../src/summary.js';

const now = new Date('2026-12-03T07:00:00.000Z');

function dataWithCalendar(): SummaryData {
  return {
    date: 'Thursday 3 December 2026',
    overdue: [],
    today: [],
    priorities: [],
    email: null,
    calendar: {
      configured: true,
      status: {
        lastSyncAt: now.toISOString(),
        lastError: null,
        eventCount: 1,
      },
      events: [
        {
          id: 'lesson:2026-12-03T09:00:00.000Z',
          uid: 'lesson',
          title: 'Maths lesson',
          start: '2026-12-03T09:00:00.000Z',
          end: '2026-12-03T10:00:00.000Z',
          allDay: false,
          recurring: false,
          location: 'Room 2',
          calendarName: 'School',
          url: null,
        },
      ],
    },
    weather: null,
    locationFresh: false,
  };
}

describe('summary', () => {
  it('uses the restrained Jarvis style and includes calendar events', () => {
    const text = summaryText(dataWithCalendar(), now);
    expect(text).toContain('☀️ Good morning, sir.');
    expect(text).toContain('📅 UPCOMING COMMITMENTS');
    expect(text).toContain('Maths lesson');
    expect(text).toContain('Room 2');
    expect(text).not.toContain('Calendar unavailable');
  });

  it('explains when the calendar is not connected', () => {
    const data = dataWithCalendar();
    data.calendar = null;
    const text = summaryText(data, now);
    expect(text).toContain('The calendar is not connected, sir.');
    expect(text).not.toContain('Maths lesson');
  });

  it('requires Telegram for the scheduled summary, not Gmail', () => {
    const db = openDb({ dbPath: ':memory:' });
    try {
      initEncryptionKey(':memory:');
      saveGmailConfig(db, { email: 'me@gmail.com', appPassword: 'abcd efgh ijkl mnop' });
      expect(summaryStatus(db, now)).not.toHaveProperty('emailConfigured');
      expect(shouldSendScheduledSummary(db, now)).toBe(false);

      saveTelegramConfig(db, { botToken: '123:abc', chatId: '123' });
      expect(shouldSendScheduledSummary(db, now)).toBe(true);
    } finally {
      closeDb();
    }
  });
});
