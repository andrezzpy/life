import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_TIMEZONE,
  getTimezone,
  isValidTimezone,
  setTimezone,
} from '../src/timezone.js';
import {
  dateKey,
  formatLocalDate,
  formatLocalTime,
  parseLocalDateTime,
  zonedWallTimeToUtc,
} from '../src/time.js';

afterEach(() => {
  setTimezone(DEFAULT_TIMEZONE);
});

describe('timezone', () => {
  it('validates IANA names and resets to the default', () => {
    expect(isValidTimezone('Europe/Rome')).toBe(true);
    expect(isValidTimezone('Not/AZone')).toBe(false);
    expect(setTimezone('America/New_York')).toBe('America/New_York');
    expect(getTimezone()).toBe('America/New_York');
    expect(setTimezone(undefined)).toBe(DEFAULT_TIMEZONE);
    expect(() => setTimezone('Invalid/Zone')).toThrow('Invalid LIFE_TIMEZONE');
  });

  it('formats and parses wall-clock time in the active zone', () => {
    setTimezone('America/New_York');
    const instant = new Date('2026-12-07T12:00:00.000Z');
    expect(formatLocalTime(instant)).toBe('07:00');
    expect(formatLocalDate(instant)).toBe('Monday, 7 December 2026');
    expect(dateKey(instant)).toBe('2026-12-07');
    expect(parseLocalDateTime('2026-12-07T07:00')?.toISOString())
      .toBe('2026-12-07T12:00:00.000Z');
  });

  it('handles daylight saving offsets', () => {
    setTimezone('Europe/Rome');
    expect(zonedWallTimeToUtc(2026, 1, 15, 9, 0).toISOString())
      .toBe('2026-01-15T08:00:00.000Z');
    expect(zonedWallTimeToUtc(2026, 7, 15, 9, 0).toISOString())
      .toBe('2026-07-15T07:00:00.000Z');
  });
});
