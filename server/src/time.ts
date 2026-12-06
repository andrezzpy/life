import { ROME_ZONE } from './config.js';

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const partsFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: ROME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

export function zonedParts(date: Date = new Date(), zone = ROME_ZONE): ZonedParts {
  const formatter = zone === ROME_ZONE
    ? partsFormatter
    : new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
  const parts = Object.fromEntries(
    formatter.formatToParts(date).map(part => [part.type, part.value]),
  );
  return {
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
    minute: Number(parts.minute),
    second: Number(parts.second),
  };
}

export function dateKey(date: Date = new Date(), zone = ROME_ZONE): string {
  const parts = zonedParts(date, zone);
  return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
}

export function minutesSinceMidnight(date: Date = new Date(), zone = ROME_ZONE): number {
  const parts = zonedParts(date, zone);
  return parts.hour * 60 + parts.minute;
}

function offsetMs(date: Date, zone: string): number {
  const parts = zonedParts(date, zone);
  const asUtc = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day,
    parts.hour,
    parts.minute,
    parts.second,
  );
  return asUtc - date.getTime();
}

/**
 * Convert a wall-clock date/time in an IANA zone to the matching UTC instant.
 * Two offset iterations handle DST transitions without a timezone library.
 */
export function zonedWallTimeToUtc(
  year: number,
  month: number,
  day: number,
  hour: number,
  minute: number,
  zone = ROME_ZONE,
): Date {
  const wallAsUtc = Date.UTC(year, month - 1, day, hour, minute, 0, 0);
  let instant = new Date(wallAsUtc);
  for (let i = 0; i < 3; i += 1) {
    const offset = offsetMs(instant, zone);
    const next = new Date(wallAsUtc - offset);
    if (next.getTime() === instant.getTime()) break;
    instant = next;
  }
  return instant;
}

export function parseRomeDateTime(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(value);
  if (!match) return null;
  const [, year, month, day, hour, minute] = match;
  const result = zonedWallTimeToUtc(
    Number(year),
    Number(month),
    Number(day),
    Number(hour),
    Number(minute),
  );
  return Number.isNaN(result.getTime()) ? null : result;
}

export function formatRomeDate(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('it-IT', {
    timeZone: ROME_ZONE,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatRomeTime(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('it-IT', {
    timeZone: ROME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
}

export function formatRomeDateTime(date: Date): string {
  return new Intl.DateTimeFormat('it-IT', {
    timeZone: ROME_ZONE,
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
}

export function formatRomeDayShort(date: Date): string {
  return new Intl.DateTimeFormat('it-IT', {
    timeZone: ROME_ZONE,
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  }).format(date);
}

export function isSameRomeDay(iso: string, reference = new Date()): boolean {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return false;
  return dateKey(date) === dateKey(reference);
}

export function isOverdue(iso: string, reference = new Date()): boolean {
  const date = new Date(iso);
  return !Number.isNaN(date.getTime()) && date.getTime() < reference.getTime();
}

export function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}
