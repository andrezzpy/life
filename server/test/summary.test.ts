import { describe, expect, it } from 'vitest';
import { summaryText, type SummaryData } from '../src/summary.js';

const now = new Date('2026-12-03T07:00:00.000Z');

function dataWithCalendar(): SummaryData {
  return {
    date: 'giovedì 3 dicembre 2026',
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
          title: 'Lezione di matematica',
          start: '2026-12-03T09:00:00.000Z',
          end: '2026-12-03T10:00:00.000Z',
          allDay: false,
          recurring: false,
          location: 'Aula 2',
          calendarName: 'Scuola',
          url: null,
        },
      ],
    },
    weather: null,
    locationFresh: false,
  };
}

describe('summary', () => {
  it('uses the Jarvis sobrio style and includes calendar events', () => {
    const text = summaryText(dataWithCalendar(), now);
    expect(text).toContain('☀️ Buongiorno, signore.');
    expect(text).toContain('📅 PROSSIMI IMPEGNI');
    expect(text).toContain('Lezione di matematica');
    expect(text).toContain('Aula 2');
    expect(text).not.toContain('Non ho accesso al suo calendario');
  });

  it('explains when the calendar is not connected', () => {
    const data = dataWithCalendar();
    data.calendar = null;
    const text = summaryText(data, now);
    expect(text).toContain('Il calendario non è collegato, signore.');
    expect(text).not.toContain('Lezione di matematica');
  });
});
