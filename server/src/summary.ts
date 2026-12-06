import type { Db } from './db.js';
import { getDb } from './db.js';
import {
  getCalendarSnapshot,
  type CalendarEvent,
  type CalendarSnapshot,
} from './services/calendar.js';
import { getEmailSnapshot, type EmailMessage, type EmailSnapshot } from './services/email.js';
import { sendArchiveEmail } from './services/mailer.js';
import { escapeTelegramHtml, sendTelegramMessage } from './services/telegram.js';
import { fetchWeather, isLocationFresh, type WeatherSnapshot } from './services/weather.js';
import {
  getGmailConfig,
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
  formatRomeDate,
  formatRomeDateTime,
  formatRomeDayShort,
  formatRomeTime,
  minutesSinceMidnight,
  zonedWallTimeToUtc,
} from './time.js';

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
  email: { configured: boolean; ok: boolean; error?: string };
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
    date: formatRomeDate(now),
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
  const due = task.dueAt ? ` · ${formatRomeDateTime(new Date(task.dueAt))}` : '';
  return `${task.title}${due}`;
}

function messageSource(message: EmailMessage): string {
  return message.fromName?.trim() || message.fromEmail || 'mittente sconosciuto';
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
    ? `Tutto il giorno · ${formatRomeDayShort(new Date(event.start))}`
    : formatRomeDateTime(new Date(event.start));
  const location = event.location ? ` · ${event.location}` : '';
  return `${when} — ${event.title}${location}`;
}

function calendarTextLines(data: SummaryData, now: Date): string[] {
  if (!data.calendar?.configured) {
    return ['Il calendario non è collegato, signore. Lo attivi dalle impostazioni.'];
  }
  const events = upcomingCalendarEvents(data, now);
  if (events.length === 0) {
    return data.calendar.status.lastError
      ? [`⚠️ Calendario non disponibile: ${data.calendar.status.lastError}`]
      : ['Nessun impegno imminente, signore.'];
  }
  const lines = events.map(event => `- ${calendarEventLine(event)}`);
  if (data.calendar.status.lastError) {
    lines.push(`⚠️ Calendario non aggiornato: ${data.calendar.status.lastError}`);
  }
  return lines;
}

function emailTextLines(data: SummaryData): string[] {
  if (!data.email?.configured) return ['Gmail non è collegato, signore.'];
  const counts = data.email.status.counts;
  const lines: string[] = [];
  if (counts.focusUnseen === 0) {
    lines.push('Nessuna comunicazione da gestire, signore.');
  } else {
    lines.push(`Comunicazioni da gestire: ${counts.focusUnseen}.`);
    lines.push(`Di queste, dalla scuola: ${counts.schoolUnseen}.`);
    const relevant = relevantMessages(data);
    if (relevant.length > 0) {
      lines.push('Le segnalo:');
      relevant.forEach(message => {
        lines.push(
          `- ${message.school ? 'Scuola' : 'Importante'}: ${message.subject} — ${messageSource(message)}`,
        );
      });
    }
  }
  if (data.email.status.lastError) {
    lines.push(`Gmail segnala un'anomalia: ${data.email.status.lastError}`);
  }
  return lines;
}

export function summaryText(data: SummaryData, now = new Date()): string {
  const lines: string[] = [];
  lines.push('☀️ Buongiorno, signore.');
  lines.push(`Oggi è ${data.date}. Ecco il quadro della giornata.`);
  lines.push('');
  lines.push('📅 PROSSIMI IMPEGNI');
  lines.push(...calendarTextLines(data, now));
  lines.push('');
  lines.push('🎯 PRIORITÀ');
  if (data.priorities.length === 0) {
    lines.push('Nessuna attività aperta. Una giornata insolitamente tranquilla.');
  } else {
    data.priorities.forEach((task, index) => {
      lines.push(`${index + 1}. ${taskLine(task)}`);
    });
  }
  lines.push('');
  lines.push('✅ ATTIVITÀ');
  lines.push(`Scadute: ${data.overdue.length}`);
  lines.push(`In scadenza oggi: ${data.today.length}`);
  if (data.overdue.length > 0) {
    lines.push('⚠️ Da recuperare:');
    data.overdue.slice(0, 5).forEach(task => lines.push(`- ${taskLine(task)}`));
  }
  if (data.today.length > 0) {
    lines.push('Oggi:');
    data.today.slice(0, 5).forEach(task => lines.push(`- ${taskLine(task)}`));
  }
  lines.push('');
  lines.push('✉️ POSTA');
  lines.push(...emailTextLines(data));
  lines.push('');
  lines.push('🌦️ METEO');
  if (data.weather) {
    lines.push(`${data.weather.label}, ${Math.round(data.weather.temperature)} °C.`);
    lines.push(
      `Minima ${Math.round(data.weather.min)} °C, massima ${Math.round(data.weather.max)} °C. ` +
      `Precipitazioni ${data.weather.precipitation}%.`,
    );
  } else if (!data.locationFresh) {
    lines.push('La posizione non è aggiornata, signore. Apra la dashboard per concedermi il dato.');
  } else {
    lines.push('Meteo non disponibile, signore.');
  }
  lines.push('');
  lines.push('— Come sempre, signore, resto a disposizione.');
  return lines.join('\n');
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function telegramEmailBlock(data: SummaryData): string {
  if (!data.email?.configured) return 'Gmail non collegato, signore.';
  const counts = data.email.status.counts;
  const lines: string[] = [];
  if (counts.focusUnseen === 0) {
    lines.push('Nessuna comunicazione da gestire, signore.');
  } else {
    lines.push(`Da gestire: <b>${counts.focusUnseen}</b> · scuola: <b>${counts.schoolUnseen}</b>`);
    const relevant = relevantMessages(data);
    if (relevant.length > 0) {
      lines.push(
        relevant.map(message =>
          `- ${message.school ? 'Scuola' : 'Importante'}: ` +
          `${escapeTelegramHtml(message.subject)} — ${escapeTelegramHtml(messageSource(message))}`,
        ).join('\n'),
      );
    }
  }
  if (data.email.status.lastError) {
    lines.push(`Gmail segnala: ${escapeTelegramHtml(data.email.status.lastError)}`);
  }
  return lines.join('\n');
}

function telegramCalendarBlock(data: SummaryData, now: Date): string {
  if (!data.calendar?.configured) {
    return 'Il calendario non è collegato, signore. Lo attivi dalle impostazioni.';
  }
  const events = upcomingCalendarEvents(data, now);
  if (events.length === 0) {
    return data.calendar.status.lastError
      ? `⚠️ Calendario non disponibile: ${escapeTelegramHtml(data.calendar.status.lastError)}`
      : 'Nessun impegno imminente, signore.';
  }
  const lines = events.map(event => `- ${escapeTelegramHtml(calendarEventLine(event))}`);
  if (data.calendar.status.lastError) {
    lines.push(`⚠️ Calendario non aggiornato: ${escapeTelegramHtml(data.calendar.status.lastError)}`);
  }
  return lines.join('\n');
}

export function summaryTelegramHtml(data: SummaryData, now = new Date()): string {
  const parts: string[] = [];
  parts.push(
    `<b>☀️ Buongiorno, signore.</b>\n<i>${escapeTelegramHtml(data.date)}</i>\n` +
    'Ecco il quadro della giornata.',
  );
  parts.push(`<b>📅 Prossimi impegni</b>\n${telegramCalendarBlock(data, now)}`);
  const priorities = data.priorities.length === 0
    ? 'Nessuna attività aperta. Una giornata insolitamente tranquilla.'
    : data.priorities.map((task, index) => `${index + 1}. ${escapeTelegramHtml(taskLine(task))}`).join('\n');
  parts.push(`<b>🎯 Priorità</b>\n${priorities}`);
  const tasks = [
    `Scadute: <b>${data.overdue.length}</b>`,
    `Oggi: <b>${data.today.length}</b>`,
  ];
  if (data.overdue.length > 0) {
    tasks.push(`⚠️ ${data.overdue.slice(0, 3).map(task => escapeTelegramHtml(task.title)).join('\n- ')}`);
  }
  parts.push(`<b>✅ Attività</b>\n${tasks.join('\n')}`);
  parts.push(`<b>✉️ Posta</b>\n${telegramEmailBlock(data)}`);
  if (data.weather) {
    parts.push(
      `<b>🌦️ Meteo</b>\n${escapeTelegramHtml(data.weather.label)}, <b>${Math.round(data.weather.temperature)} °C</b>\n` +
      `Minima ${Math.round(data.weather.min)} °C, massima ${Math.round(data.weather.max)} °C · ` +
      `precipitazioni ${data.weather.precipitation}%`,
    );
  } else {
    parts.push(
      `<b>🌦️ Meteo</b>\n${data.locationFresh ? 'Non disponibile, signore.' : 'Posizione non aggiornata, signore.'}`,
    );
  }
  parts.push('<i>— Come sempre, signore, resto a disposizione.</i>');
  return parts.join('\n\n');
}

function emailHtmlBlock(data: SummaryData): string {
  if (!data.email?.configured) return '<p>Gmail non collegato, signore.</p>';
  const counts = data.email.status.counts;
  if (counts.focusUnseen === 0) {
    return '<p>Nessuna comunicazione da gestire, signore.</p>';
  }
  const relevant = relevantMessages(data);
  const items = relevant.length === 0
    ? ''
    : `<ul style="margin:8px 0 0;padding-left:20px;">${relevant.map(message =>
      `<li>${message.school ? 'Scuola' : 'Importante'}: ` +
      `${escapeHtml(message.subject)} — ${escapeHtml(messageSource(message))}</li>`,
    ).join('')}</ul>`;
  const error = data.email.status.lastError
    ? `<p style="color:#b42318;">Gmail segnala: ${escapeHtml(data.email.status.lastError)}</p>`
    : '';
  return `<p style="margin:0;">Da gestire: <strong>${counts.focusUnseen}</strong> · ` +
    `scuola: <strong>${counts.schoolUnseen}</strong></p>${items}${error}`;
}

function emailCalendarBlock(data: SummaryData, now: Date): string {
  if (!data.calendar?.configured) {
    return '<p style="margin:0;">Il calendario non è collegato, signore. Lo attivi dalle impostazioni.</p>';
  }
  const events = upcomingCalendarEvents(data, now);
  if (events.length === 0) {
    return data.calendar.status.lastError
      ? `<p style="margin:0;color:#b42318;">⚠️ Calendario non disponibile: ${escapeHtml(data.calendar.status.lastError)}</p>`
      : '<p style="margin:0;">Nessun impegno imminente, signore.</p>';
  }
  const items = events.map(event =>
    `<li>${escapeHtml(calendarEventLine(event))}</li>`,
  ).join('');
  const error = data.calendar.status.lastError
    ? `<p style="margin:8px 0 0;color:#b42318;">⚠️ Calendario non aggiornato: ${escapeHtml(data.calendar.status.lastError)}</p>`
    : '';
  return `<ul style="margin:0;padding-left:20px;">${items}</ul>${error}`;
}

export function summaryEmailHtml(data: SummaryData, now = new Date()): string {
  const taskItems = (tasks: Task[]) => tasks.length === 0
    ? '<li>Nessuna</li>'
    : tasks.slice(0, 8).map(task => `<li>${escapeHtml(taskLine(task))}</li>`).join('');
  const priorityItems = data.priorities.length === 0
    ? '<li>Nessuna attività aperta</li>'
    : data.priorities.map(task => `<li>${escapeHtml(taskLine(task))}</li>`).join('');
  const emailBlock = emailHtmlBlock(data);
  const calendarBlock = emailCalendarBlock(data, now);
  const weatherBlock = data.weather
    ? `<p><strong>${escapeHtml(data.weather.label)}</strong>, ${Math.round(data.weather.temperature)} °C<br>` +
      `Minima ${Math.round(data.weather.min)} °C, massima ${Math.round(data.weather.max)} °C · ` +
      `precipitazioni ${data.weather.precipitation}%</p>`
    : `<p>${data.locationFresh ? 'Meteo non disponibile, signore.' : 'Posizione non aggiornata, signore.'}</p>`;
  return `<!doctype html>
<html lang="it">
  <body style="margin:0;padding:24px;background:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#1d1d1f;">
    <div style="max-width:620px;margin:0 auto;background:#ffffff;border-radius:20px;padding:28px;">
      <p style="margin:0 0 4px;font-size:13px;color:#6e6e73;">Life</p>
      <h1 style="margin:0 0 12px;font-size:26px;font-weight:600;">☀️ Buongiorno, signore</h1>
      <p style="margin:0 0 24px;color:#6e6e73;">Oggi è ${escapeHtml(data.date)}. Ecco il quadro della giornata.</p>
      <h2 style="font-size:15px;margin:24px 0 8px;">📅 Prossimi impegni</h2>
      ${calendarBlock}
      <h2 style="font-size:15px;margin:24px 0 8px;">🎯 Priorità</h2>
      <ol style="margin:0;padding-left:20px;">${priorityItems}</ol>
      <h2 style="font-size:15px;margin:24px 0 8px;">✅ Attività</h2>
      <p style="margin:0;">Scadute: <strong>${data.overdue.length}</strong> · oggi: <strong>${data.today.length}</strong></p>
      <ul style="margin:8px 0 0;padding-left:20px;">${taskItems([...data.overdue, ...data.today])}</ul>
      <h2 style="font-size:15px;margin:24px 0 8px;">✉️ Posta</h2>
      ${emailBlock}
      <h2 style="font-size:15px;margin:24px 0 8px;">🌦️ Meteo</h2>
      ${weatherBlock}
      <p style="margin:24px 0 0;color:#6e6e73;">— Come sempre, signore, resto a disposizione.</p>
      <p style="margin:28px 0 0;font-size:12px;color:#86868b;">Life · il suo assistente personale · Europe/Rome</p>
    </div>
  </body>
</html>`;
}

export function nextSummaryAt(now = new Date(), hour = 7, minute = 0): Date {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Rome',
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
    emailConfigured: Boolean(getGmailConfig(db)),
    timezone: 'Europe/Rome',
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
  const gmailConfig = getGmailConfig(db);
  if (!telegramConfig && !gmailConfig) {
    throw new Error('Nessun canale configurato: collega Telegram o Gmail nelle impostazioni.');
  }
  setSummaryLastAttempt(db, now.toISOString());

  const telegramResult = telegramConfig
    ? await sendTelegramMessage(telegramConfig, summaryTelegramHtml(data, now))
    : { ok: false, error: 'Telegram non configurato' };
  const emailResult = gmailConfig
    ? await sendArchiveEmail(
      gmailConfig,
      `☀️ Life · rapporto del ${data.date}`,
      content,
      summaryEmailHtml(data, now),
    )
    : { ok: false, error: 'Gmail non configurato' };

  const delivery: SummaryDelivery = {
    telegram: {
      configured: Boolean(telegramConfig),
      ok: telegramResult.ok,
      error: telegramResult.error,
    },
    email: {
      configured: Boolean(gmailConfig),
      ok: emailResult.ok,
      error: emailResult.error,
    },
    sentAt: new Date().toISOString(),
    content,
  };

  const errors = [delivery.telegram, delivery.email]
    .filter(channel => channel.configured && !channel.ok)
    .map(channel => channel.error)
    .filter(Boolean);
  db.prepare(
    'INSERT INTO summary_log (channels_json, content, error) VALUES (?, ?, ?)',
  ).run(JSON.stringify(delivery), content, errors.length ? errors.join(' · ') : null);
  setSummaryResult(db, JSON.stringify({
    sentAt: delivery.sentAt,
    telegram: delivery.telegram,
    email: delivery.email,
    error: errors.join(' · ') || null,
  }));

  if (options.markAsSent) {
    setLastSummaryDate(db, dateKey(now));
  }

  if (!delivery.telegram.ok && !delivery.email.ok) {
    throw new Error(errors.join(' · ') || 'Invio del riepilogo fallito');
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
  if (!getTelegramConfig(db) && !getGmailConfig(db)) return false;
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
  return formatRomeTime(date);
}
