import type { Priority, Task } from '../types';

const ROME = 'Europe/Rome';

const timeFormatter = new Intl.DateTimeFormat('it-IT', {
  timeZone: ROME,
  hour: '2-digit',
  minute: '2-digit',
});

const shortDateFormatter = new Intl.DateTimeFormat('it-IT', {
  timeZone: ROME,
  day: 'numeric',
  month: 'short',
});

const weekdayFormatter = new Intl.DateTimeFormat('it-IT', {
  timeZone: ROME,
  weekday: 'short',
  day: 'numeric',
  month: 'short',
});

const fullDateFormatter = new Intl.DateTimeFormat('it-IT', {
  timeZone: ROME,
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

const relativeFormatter = new Intl.RelativeTimeFormat('it-IT', { numeric: 'auto' });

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
  return date ? timeFormatter.format(date) : '';
}

export function formatShortDate(value: string | Date): string {
  const date = value instanceof Date ? value : parseDate(value);
  return date ? shortDateFormatter.format(date) : '';
}

export function formatWeekday(value: string | Date): string {
  const date = value instanceof Date ? value : parseDate(value);
  return date ? weekdayFormatter.format(date) : '';
}

export function formatFullDate(value: string | Date): string {
  const date = value instanceof Date ? value : parseDate(value);
  return date ? fullDateFormatter.format(date) : '';
}

export function romeDateKey(value: string | Date): string {
  const date = value instanceof Date ? value : parseDate(value);
  if (!date) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: ROME,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function todayKey(): string {
  return romeDateKey(new Date());
}

export function isToday(value: string | null): boolean {
  if (!value) return false;
  return romeDateKey(value) === todayKey();
}

export function isTomorrow(value: string | null): boolean {
  if (!value) return false;
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  return romeDateKey(value) === romeDateKey(tomorrow);
}

export function formatDue(task: Task): string {
  if (!task.dueAt) return 'Senza scadenza';
  const date = parseDate(task.dueAt);
  if (!date) return 'Senza scadenza';
  if (task.overdue) return `Scaduto · ${formatShortDate(date)} ${formatTime(date)}`;
  if (isToday(task.dueAt)) return `Oggi · ${formatTime(date)}`;
  if (isTomorrow(task.dueAt)) return `Domani · ${formatTime(date)}`;
  return `${formatWeekday(date)} · ${formatTime(date)}`;
}

export function formatRelative(value: string | null): string {
  const date = parseDate(value);
  if (!date) return '';
  const diffSeconds = Math.round((date.getTime() - Date.now()) / 1000);
  const absolute = Math.abs(diffSeconds);
  if (absolute < 60) return 'adesso';
  if (absolute < 3600) return relativeFormatter.format(Math.round(diffSeconds / 60), 'minute');
  if (absolute < 86_400) return relativeFormatter.format(Math.round(diffSeconds / 3600), 'hour');
  if (absolute < 2_592_000) return relativeFormatter.format(Math.round(diffSeconds / 86_400), 'day');
  return formatShortDate(date);
}

export function toDateTimeLocal(value: string | null): string {
  const date = parseDate(value);
  if (!date) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: ROME,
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
  return priority === 'high' ? 'Alta' : priority === 'medium' ? 'Media' : 'Bassa';
}

export function senderLabel(message: { fromName: string | null; fromEmail: string | null }): string {
  return message.fromName?.trim() || message.fromEmail || 'Mittente sconosciuto';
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
  const hour = Number(new Intl.DateTimeFormat('it-IT', {
    timeZone: ROME,
    hour: '2-digit',
    hourCycle: 'h23',
  }).format(new Date()));
  if (hour < 6) return 'Buonanotte';
  if (hour < 13) return 'Buongiorno';
  if (hour < 18) return 'Buon pomeriggio';
  return 'Buonasera';
}
