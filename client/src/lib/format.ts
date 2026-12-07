import type { Priority, Task } from '../types';

const LOCALE = 'en-GB';
const DEFAULT_TIMEZONE = 'Europe/Rome';

let timezone = DEFAULT_TIMEZONE;

export function setTimezone(value: string | null | undefined): void {
  timezone = value?.trim() || DEFAULT_TIMEZONE;
}

export function getTimezone(): string {
  return timezone;
}

function timeFormatter(): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat(LOCALE, {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
}

function shortDateFormatter(): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat(LOCALE, {
    timeZone: timezone,
    day: 'numeric',
    month: 'short',
  });
}

function weekdayFormatter(): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat(LOCALE, {
    timeZone: timezone,
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

function fullDateFormatter(): Intl.DateTimeFormat {
  return new Intl.DateTimeFormat(LOCALE, {
    timeZone: timezone,
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });
}

function relativeFormatter(): Intl.RelativeTimeFormat {
  return new Intl.RelativeTimeFormat(LOCALE, { numeric: 'auto' });
}

export function parseDate(value: string | null | undefined): Date | null {
  if (!value) return null;
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(value)
    ? `${value.replace(' ', 'T')}Z`
    : value;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function formatTime(value: string | Date | null | undefined): string {
  const date = value instanceof Date ? value : parseDate(value);
  return date ? timeFormatter().format(date) : '';
}

export function formatShortDate(value: string | Date): string {
  const date = value instanceof Date ? value : parseDate(value);
  return date ? shortDateFormatter().format(date) : '';
}

export function formatWeekday(value: string | Date): string {
  const date = value instanceof Date ? value : parseDate(value);
  return date ? weekdayFormatter().format(date) : '';
}

export function formatFullDate(value: string | Date): string {
  const date = value instanceof Date ? value : parseDate(value);
  return date ? fullDateFormatter().format(date) : '';
}

export function localDateKey(value: string | Date): string {
  const date = value instanceof Date ? value : parseDate(value);
  if (!date) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function todayKey(): string {
  return localDateKey(new Date());
}

export function isToday(value: string | null): boolean {
  if (!value) return false;
  return localDateKey(value) === todayKey();
}

export function isTomorrow(value: string | null): boolean {
  if (!value) return false;
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  return localDateKey(value) === localDateKey(tomorrow);
}

export function formatDue(task: Task): string {
  const empty = 'No due date';
  if (!task.dueAt) return empty;
  const date = parseDate(task.dueAt);
  if (!date) return empty;
  if (task.overdue) return `Overdue · ${formatShortDate(date)} ${formatTime(date)}`;
  if (isToday(task.dueAt)) return `Today · ${formatTime(date)}`;
  if (isTomorrow(task.dueAt)) return `Tomorrow · ${formatTime(date)}`;
  return `${formatWeekday(date)} · ${formatTime(date)}`;
}

export function formatRelative(value: string | null): string {
  const date = parseDate(value);
  if (!date) return '';
  const diffSeconds = Math.round((date.getTime() - Date.now()) / 1000);
  const absolute = Math.abs(diffSeconds);
  if (absolute < 60) return 'just now';
  if (absolute < 3600) return relativeFormatter().format(Math.round(diffSeconds / 60), 'minute');
  if (absolute < 86_400) return relativeFormatter().format(Math.round(diffSeconds / 3600), 'hour');
  if (absolute < 2_592_000) return relativeFormatter().format(Math.round(diffSeconds / 86_400), 'day');
  return formatShortDate(date);
}

export function toDateTimeLocal(value: string | null): string {
  const date = parseDate(value);
  if (!date) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type: string) => parts.find(part => part.type === type)?.value ?? '00';
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
}

export function priorityLabel(priority: Priority): string {
  return priority === 'high' ? 'High' : priority === 'medium' ? 'Medium' : 'Low';
}

export function senderLabel(message: { fromName: string | null; fromEmail: string | null }): string {
  return message.fromName?.trim() || message.fromEmail || 'Unknown sender';
}

export function initials(value: string): string {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function greeting(): string {
  const hour = Number(new Intl.DateTimeFormat('en-GB', {
    timeZone: timezone,
    hour: '2-digit',
    hourCycle: 'h23',
  }).format(new Date()));
  if (hour < 6) return 'Good night';
  if (hour < 13) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}
