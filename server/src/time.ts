import { getTimezone } from './timezone.js';

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const partsFormatters = new Map<string, Intl.DateTimeFormat>();

function partsFormatter(zone: string): Intl.DateTimeFormat {
  let formatter = partsFormatters.get(zone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    });
    partsFormatters.set(zone, formatter);
  }
  return formatter;
}

export function zonedParts(date: Date = new Date(), zone = getTimezone()): ZonedParts {
  const parts = Object.fromEntries(
    partsFormatter(zone).formatToParts(date).map(part => [part.type, part.value]),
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

export function dateKey(date: Date = new Date(), zone = getTimezone()): string {
  const parts = zonedParts(date, zone);
  return `${parts.year}-${String(parts.month).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`;
}

export function minutesSinceMidnight(date: Date = new Date(), zone = getTimezone()): number {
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
  zone = getTimezone(),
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

export function parseLocalDateTime(value: string): Date | null {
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

export function formatLocalDate(date: Date = new Date(), zone = getTimezone()): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function formatLocalTime(date: Date = new Date(), zone = getTimezone()): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
}

export function formatLocalDateTime(date: Date, zone = getTimezone()): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(date);
}

export function formatLocalDayShort(date: Date, zone = getTimezone()): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: zone,
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  }).format(date);
}

export function isSameLocalDay(iso: string, reference = new Date(), zone = getTimezone()): boolean {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return false;
  return dateKey(date, zone) === dateKey(reference, zone);
}

export function isOverdue(iso: string, reference = new Date()): boolean {
  const date = new Date(iso);
  return !Number.isNaN(date.getTime()) && date.getTime() < reference.getTime();
}

export function daysAgoIso(days: number): string {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}
