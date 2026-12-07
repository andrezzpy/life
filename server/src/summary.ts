import type { Db } from './db.js';
import { getDb } from './db.js';
import {
  getCalendarSnapshot,
  type CalendarEvent,
  type CalendarSnapshot,
} from './services/calendar.js';
import { getEmailSnapshot, type EmailMessage, type EmailSnapshot } from './services/email.js';
import { escapeTelegramHtml, sendTelegramMessage } from './services/telegram.js';
import { fetchWeather, isLocationFresh, type WeatherSnapshot } from './services/weather.js';
import {
  getLastSummaryDate,
  getLocation,
  getSummaryLastAttempt,
  getSummaryResult,
  getTelegramConfig,
  isSummaryEnabled,
  setLastSummaryDate,
  setSummaryLastAttempt,
  setSummaryResult,
} from './settings.js';
import { getSummaryTasks, type Task } from './tasks.js';
import {
  dateKey,
  formatLocalDate,
  formatLocalDateTime,
  formatLocalDayShort,
  formatLocalTime,
  minutesSinceMidnight,
  zonedWallTimeToUtc,
} from './time.js';
import { getTimezone } from './timezone.js';

export interface SummaryData {
  date: string;
  overdue: Task[];
  today: Task[];
  priorities: Task[];
  email: EmailSnapshot | null;
  calendar: CalendarSnapshot | null;
  weather: WeatherSnapshot | null;
  locationFresh: boolean;
}

export interface SummaryDelivery {
  telegram: { configured: boolean; ok: boolean; error?: string };
  sentAt: string;
  content: string;
}

export async function buildSummary(db: Db = getDb(), now = new Date()): Promise<SummaryData> {
  const tasks = getSummaryTasks(db);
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
  let calendar: CalendarSnapshot | null = null;
  try {
    calendar = await getCalendarSnapshot(db, { now });
  } catch {
    calendar = null;
  }
  return {
    date: formatLocalDate(now),
    overdue: tasks.overdue,
    today: tasks.today,
    priorities: tasks.priorities,
    email: getEmailSnapshot(db),
    calendar,
    weather,
    locationFresh: fresh,
  };
}

function taskLine(task: Task): string {
  const due = task.dueAt ? ` · ${formatLocalDateTime(new Date(task.dueAt))}` : '';
  return `${task.title}${due}`;
}

function messageSource(message: EmailMessage): string {
  return message.fromName?.trim() || message.fromEmail || 'unknown sender';
}

function relevantMessages(data: SummaryData): EmailMessage[] {
  return (data.email?.messages ?? [])
    .filter(message => message.focus)
    .sort((a, b) => Number(b.school) - Number(a.school))
    .slice(0, 3);
}

function upcomingCalendarEvents(data: SummaryData, now: Date): CalendarEvent[] {
  return (data.calendar?.events ?? [])
    .filter(event => event.allDay
      ? dateKey(new Date(event.start)) >= dateKey(now)
      : new Date(event.end).getTime() >= now.getTime())
    .slice(0, 5);
}

function calendarEventLine(event: CalendarEvent): string {
  const when = event.allDay
    ? `All day · ${formatLocalDayShort(new Date(event.start))}`
    : formatLocalDateTime(new Date(event.start));
  const location = event.location ? ` · ${event.location}` : '';
  return `${when} — ${event.title}${location}`;
}

function calendarTextLines(data: SummaryData, now: Date): string[] {
  if (!data.calendar?.configured) {
    return ['The calendar is not connected, sir. You can enable it in settings.'];
  }
  const events = upcomingCalendarEvents(data, now);
  if (events.length === 0) {
    return data.calendar.status.lastError
      ? [`⚠️ Calendar unavailable: ${data.calendar.status.lastError}`]
      : ['No upcoming commitments, sir.'];
  }
  const lines = events.map(event => `- ${calendarEventLine(event)}`);
  if (data.calendar.status.lastError) {
    lines.push(`⚠️ Calendar not up to date: ${data.calendar.status.lastError}`);
  }
  return lines;
}

function emailTextLines(data: SummaryData): string[] {
  if (!data.email?.configured) return ['Gmail is not connected, sir.'];
  const counts = data.email.status.counts;
  const lines: string[] = [];
  if (counts.focusUnseen === 0) {
    lines.push('No messages need your attention, sir.');
  } else {
    lines.push(`Messages needing attention: ${counts.focusUnseen}.`);
    lines.push(`Of these, from school: ${counts.schoolUnseen}.`);
    const relevant = relevantMessages(data);
    if (relevant.length > 0) {
      lines.push('I have flagged:');
      relevant.forEach(message => {
        lines.push(
          `- ${message.school ? 'School' : 'Important'}: ${message.subject} — ${messageSource(message)}`,
        );
      });
    }
  }
  if (data.email.status.lastError) {
    lines.push(`Gmail reports an issue: ${data.email.status.lastError}`);
  }
  return lines;
}

export function summaryText(data: SummaryData, now = new Date()): string {
  const lines: string[] = [];
  lines.push('☀️ Good morning, sir.');
  lines.push(`Today is ${data.date}. Here is the shape of your day.`);
  lines.push('');
  lines.push('📅 UPCOMING COMMITMENTS');
  lines.push(...calendarTextLines(data, now));
  lines.push('');
  lines.push('🎯 PRIORITIES');
  if (data.priorities.length === 0) {
    lines.push('No open tasks. An unusually quiet day.');
  } else {
    data.priorities.forEach((task, index) => {
      lines.push(`${index + 1}. ${taskLine(task)}`);
    });
  }
  lines.push('');
  lines.push('✅ TASKS');
  lines.push(`Overdue: ${data.overdue.length}`);
  lines.push(`Due today: ${data.today.length}`);
  if (data.overdue.length > 0) {
    lines.push('⚠️ To catch up on:');
    data.overdue.slice(0, 5).forEach(task => lines.push(`- ${taskLine(task)}`));
  }
  if (data.today.length > 0) {
    lines.push('Today:');
    data.today.slice(0, 5).forEach(task => lines.push(`- ${taskLine(task)}`));
  }
  lines.push('');
  lines.push('✉️ MAIL');
  lines.push(...emailTextLines(data));
  lines.push('');
  lines.push('🌦️ WEATHER');
  if (data.weather) {
    lines.push(`${data.weather.label}, ${Math.round(data.weather.temperature)} °C.`);
    lines.push(
      `Low ${Math.round(data.weather.min)} °C, high ${Math.round(data.weather.max)} °C. ` +
      `Precipitation ${data.weather.precipitation}%.`,
    );
  } else if (!data.locationFresh) {
    lines.push('Your location is out of date, sir. Open the dashboard so I can refresh it.');
  } else {
    lines.push('Weather unavailable, sir.');
  }
  lines.push('');
  lines.push('— As always, sir, I remain at your service.');
  return lines.join('\n');
}

function telegramEmailBlock(data: SummaryData): string {
  if (!data.email?.configured) return 'Gmail not connected, sir.';
  const counts = data.email.status.counts;
  const lines: string[] = [];
  if (counts.focusUnseen === 0) {
    lines.push('No messages need your attention, sir.');
  } else {
    lines.push(`To handle: <b>${counts.focusUnseen}</b> · school: <b>${counts.schoolUnseen}</b>`);
    const relevant = relevantMessages(data);
    if (relevant.length > 0) {
      lines.push(
        relevant.map(message =>
          `- ${message.school ? 'School' : 'Important'}: ` +
          `${escapeTelegramHtml(message.subject)} — ${escapeTelegramHtml(messageSource(message))}`,
        ).join('\n'),
      );
    }
  }
  if (data.email.status.lastError) {
    lines.push(`Gmail reports: ${escapeTelegramHtml(data.email.status.lastError)}`);
  }
  return lines.join('\n');
}

function telegramCalendarBlock(data: SummaryData, now: Date): string {
  if (!data.calendar?.configured) {
    return 'The calendar is not connected, sir. You can enable it in settings.';
  }
  const events = upcomingCalendarEvents(data, now);
  if (events.length === 0) {
    return data.calendar.status.lastError
      ? `⚠️ Calendar unavailable: ${escapeTelegramHtml(data.calendar.status.lastError)}`
      : 'No upcoming commitments, sir.';
  }
  const lines = events.map(event => `- ${escapeTelegramHtml(calendarEventLine(event))}`);
  if (data.calendar.status.lastError) {
    lines.push(`⚠️ Calendar not up to date: ${escapeTelegramHtml(data.calendar.status.lastError)}`);
  }
  return lines.join('\n');
}

export function summaryTelegramHtml(data: SummaryData, now = new Date()): string {
  const parts: string[] = [];
  parts.push(
    `<b>☀️ Good morning, sir.</b>\n<i>${escapeTelegramHtml(data.date)}</i>\n` +
    'Here is the shape of your day.',
  );
  parts.push(`<b>📅 Upcoming commitments</b>\n${telegramCalendarBlock(data, now)}`);
  const priorities = data.priorities.length === 0
    ? 'No open tasks. An unusually quiet day.'
    : data.priorities.map((task, index) => `${index + 1}. ${escapeTelegramHtml(taskLine(task))}`).join('\n');
  parts.push(`<b>🎯 Priorities</b>\n${priorities}`);
  const tasks = [
    `Overdue: <b>${data.overdue.length}</b>`,
    `Today: <b>${data.today.length}</b>`,
  ];
  if (data.overdue.length > 0) {
    tasks.push(`⚠️ ${data.overdue.slice(0, 3).map(task => escapeTelegramHtml(task.title)).join('\n- ')}`);
  }
  parts.push(`<b>✅ Tasks</b>\n${tasks.join('\n')}`);
  parts.push(`<b>✉️ Mail</b>\n${telegramEmailBlock(data)}`);
  if (data.weather) {
    parts.push(
      `<b>🌦️ Weather</b>\n${escapeTelegramHtml(data.weather.label)}, <b>${Math.round(data.weather.temperature)} °C</b>\n` +
      `Low ${Math.round(data.weather.min)} °C, high ${Math.round(data.weather.max)} °C · ` +
      `precipitation ${data.weather.precipitation}%`,
    );
  } else {
    parts.push(
      `<b>🌦️ Weather</b>\n${data.locationFresh ? 'Unavailable, sir.' : 'Location out of date, sir.'}`,
    );
  }
  parts.push('<i>— As always, sir, I remain at your service.</i>');
  return parts.join('\n\n');
}

export function nextSummaryAt(now = new Date(), hour = 7, minute = 0): Date {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: getTimezone(),
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (type: string) => Number(parts.find(part => part.type === type)?.value);
  const year = get('year');
  const month = get('month');
  const day = get('day');
  const todayAt = zonedWallTimeToUtc(year, month, day, hour, minute);
  if (todayAt.getTime() > now.getTime()) return todayAt;
  const tomorrow = new Date(Date.UTC(year, month - 1, day + 1));
  return zonedWallTimeToUtc(
    tomorrow.getUTCFullYear(),
    tomorrow.getUTCMonth() + 1,
    tomorrow.getUTCDate(),
    hour,
    minute,
  );
}

export function summaryStatus(
  db: Db = getDb(),
  now = new Date(),
  hour = 7,
  minute = 0,
) {
  return {
    enabled: isSummaryEnabled(db),
    lastSentDate: getLastSummaryDate(db),
    lastResult: getSummaryResult(db),
    nextAt: nextSummaryAt(now, hour, minute).toISOString(),
    telegramConfigured: Boolean(getTelegramConfig(db)),
    timezone: getTimezone(),
    scheduledTime: `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`,
  };
}

export async function sendMorningSummary(
  db: Db = getDb(),
  options: { markAsSent?: boolean; now?: Date } = {},
): Promise<SummaryDelivery> {
  const now = options.now ?? new Date();
  const data = await buildSummary(db, now);
  const content = summaryText(data, now);
  const telegramConfig = getTelegramConfig(db);
  if (!telegramConfig) {
    throw new Error('No channel configured: connect Telegram in settings.');
  }
  setSummaryLastAttempt(db, now.toISOString());

  const telegramResult = await sendTelegramMessage(telegramConfig, summaryTelegramHtml(data, now));

  const delivery: SummaryDelivery = {
    telegram: {
      configured: true,
      ok: telegramResult.ok,
      error: telegramResult.error,
    },
    sentAt: new Date().toISOString(),
    content,
  };

  const errors = [delivery.telegram]
    .filter(channel => channel.configured && !channel.ok)
    .map(channel => channel.error)
    .filter(Boolean);
  db.prepare(
    'INSERT INTO summary_log (channels_json, content, error) VALUES (?, ?, ?)',
  ).run(JSON.stringify(delivery), content, errors.length ? errors.join(' · ') : null);
  setSummaryResult(db, JSON.stringify({
    sentAt: delivery.sentAt,
    telegram: delivery.telegram,
    error: errors.join(' · ') || null,
  }));

  if (options.markAsSent) {
    setLastSummaryDate(db, dateKey(now));
  }

  if (!delivery.telegram.ok) {
    throw new Error(errors.join(' · ') || 'Summary delivery failed');
  }

  return delivery;
}

export function shouldSendScheduledSummary(
  db: Db,
  now: Date,
  hour = 7,
  minute = 0,
): boolean {
  if (!isSummaryEnabled(db)) return false;
  if (!getTelegramConfig(db)) return false;
  const today = dateKey(now);
  if (getLastSummaryDate(db) === today) return false;
  if (minutesSinceMidnight(now) < hour * 60 + minute) return false;

  const lastAttempt = getSummaryLastAttempt(db);
  if (lastAttempt) {
    const attemptedAt = new Date(lastAttempt).getTime();
    if (Number.isFinite(attemptedAt) && now.getTime() - attemptedAt < 15 * 60 * 1000) {
      return false;
    }
  }
  return true;
}

export function formatSummaryTime(date: Date): string {
  return formatLocalTime(date);
}
