import type { Db } from './db.js';
import { getDb } from './db.js';
import { getEmailSnapshot, type EmailSnapshot } from './services/email.js';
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
  return {
    date: formatRomeDate(now),
    overdue: tasks.overdue,
    today: tasks.today,
    priorities: tasks.priorities,
    email: getEmailSnapshot(db),
    weather,
    locationFresh: fresh,
  };
}

function taskLine(task: Task): string {
  const due = task.dueAt ? ` · ${formatRomeDateTime(new Date(task.dueAt))}` : '';
  return `${task.title}${due}`;
}

export function summaryText(data: SummaryData): string {
  const lines: string[] = [];
  lines.push(`Buongiorno. Oggi è ${data.date}.`);
  lines.push('');
  lines.push('PROSSIMI IMPEGNI');
  lines.push('Nessun calendario collegato.');
  lines.push('');
  lines.push('PRIORITÀ');
  if (data.priorities.length === 0) {
    lines.push('Nessuna attività aperta.');
  } else {
    data.priorities.forEach((task, index) => {
      lines.push(`${index + 1}. ${taskLine(task)}`);
    });
  }
  lines.push('');
  lines.push('ATTIVITÀ');
  lines.push(`Scadute: ${data.overdue.length}`);
  lines.push(`In scadenza oggi: ${data.today.length}`);
  if (data.overdue.length > 0) {
    lines.push('Da recuperare:');
    data.overdue.slice(0, 5).forEach(task => lines.push(`- ${taskLine(task)}`));
  }
  if (data.today.length > 0) {
    lines.push('Oggi:');
    data.today.slice(0, 5).forEach(task => lines.push(`- ${taskLine(task)}`));
  }
  lines.push('');
  lines.push('EMAIL');
  if (data.email?.configured) {
    const counts = data.email.status.counts;
    lines.push(`Non lette: ${counts.inboxUnseen}`);
    lines.push(`Importanti non lette: ${counts.importantUnseen}`);
    if (data.email.status.lastError) {
      lines.push(`Ultimo errore: ${data.email.status.lastError}`);
    }
  } else {
    lines.push('Gmail non collegato.');
  }
  lines.push('');
  lines.push('METEO');
  if (data.weather) {
    lines.push(`${data.weather.label}, ${Math.round(data.weather.temperature)}°C`);
    lines.push(`Min ${Math.round(data.weather.min)}° / max ${Math.round(data.weather.max)}° · pioggia ${data.weather.precipitation}%`);
  } else if (!data.locationFresh) {
    lines.push('Posizione non recente: apri la dashboard per aggiornarla.');
  } else {
    lines.push('Meteo non disponibile.');
  }
  return lines.join('\n');
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function summaryTelegramHtml(data: SummaryData): string {
  const parts: string[] = [];
  parts.push(`<b>Buongiorno</b>\n<i>${escapeTelegramHtml(data.date)}</i>`);
  parts.push('<b>Prossimi impegni</b>\nNessun calendario collegato.');
  const priorities = data.priorities.length === 0
    ? 'Nessuna attività aperta.'
    : data.priorities.map((task, index) => `${index + 1}. ${escapeTelegramHtml(taskLine(task))}`).join('\n');
  parts.push(`<b>Priorità</b>\n${priorities}`);
  const tasks = [
    `Scadute: <b>${data.overdue.length}</b>`,
    `Oggi: <b>${data.today.length}</b>`,
  ];
  if (data.overdue.length > 0) {
    tasks.push(data.overdue.slice(0, 3).map(task => `- ${escapeTelegramHtml(task.title)}`).join('\n'));
  }
  parts.push(`<b>Attività</b>\n${tasks.join('\n')}`);
  if (data.email?.configured) {
    const counts = data.email.status.counts;
    parts.push(`<b>Email</b>\nNon lette: <b>${counts.inboxUnseen}</b>\nImportanti: <b>${counts.importantUnseen}</b>`);
  } else {
    parts.push('<b>Email</b>\nGmail non collegato.');
  }
  if (data.weather) {
    parts.push(
      `<b>Meteo</b>\n${escapeTelegramHtml(data.weather.label)}, <b>${Math.round(data.weather.temperature)}°C</b>\n` +
      `Min ${Math.round(data.weather.min)}° / max ${Math.round(data.weather.max)}° · pioggia ${data.weather.precipitation}%`,
    );
  } else {
    parts.push(`<b>Meteo</b>\n${data.locationFresh ? 'Non disponibile.' : 'Posizione non recente.'}`);
  }
  return parts.join('\n\n');
}

export function summaryEmailHtml(data: SummaryData): string {
  const taskItems = (tasks: Task[]) => tasks.length === 0
    ? '<li>Nessuna</li>'
    : tasks.slice(0, 8).map(task => `<li>${escapeHtml(taskLine(task))}</li>`).join('');
  const priorityItems = data.priorities.length === 0
    ? '<li>Nessuna attività aperta</li>'
    : data.priorities.map(task => `<li>${escapeHtml(taskLine(task))}</li>`).join('');
  const emailBlock = data.email?.configured
    ? `<p>Non lette: <strong>${data.email.status.counts.inboxUnseen}</strong><br>Importanti non lette: <strong>${data.email.status.counts.importantUnseen}</strong></p>`
    : '<p>Gmail non collegato.</p>';
  const weatherBlock = data.weather
    ? `<p><strong>${escapeHtml(data.weather.label)}</strong>, ${Math.round(data.weather.temperature)}°C<br>Min ${Math.round(data.weather.min)}° / max ${Math.round(data.weather.max)}° · pioggia ${data.weather.precipitation}%</p>`
    : `<p>${data.locationFresh ? 'Meteo non disponibile.' : 'Posizione non recente: apri la dashboard per aggiornarla.'}</p>`;
  return `<!doctype html>
<html lang="it">
  <body style="margin:0;padding:24px;background:#f5f5f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;color:#1d1d1f;">
    <div style="max-width:620px;margin:0 auto;background:#ffffff;border-radius:20px;padding:28px;">
      <p style="margin:0 0 4px;font-size:13px;color:#6e6e73;">Life</p>
      <h1 style="margin:0 0 24px;font-size:26px;font-weight:600;">Buongiorno</h1>
      <p style="margin:0 0 24px;color:#6e6e73;">${escapeHtml(data.date)}</p>
      <h2 style="font-size:15px;margin:24px 0 8px;">Priorità</h2>
      <ol style="margin:0;padding-left:20px;">${priorityItems}</ol>
      <h2 style="font-size:15px;margin:24px 0 8px;">Attività</h2>
      <p style="margin:0;">Scadute: <strong>${data.overdue.length}</strong> · oggi: <strong>${data.today.length}</strong></p>
      <ul style="margin:8px 0 0;padding-left:20px;">${taskItems([...data.overdue, ...data.today])}</ul>
      <h2 style="font-size:15px;margin:24px 0 8px;">Email</h2>
      ${emailBlock}
      <h2 style="font-size:15px;margin:24px 0 8px;">Meteo</h2>
      ${weatherBlock}
      <p style="margin:28px 0 0;font-size:12px;color:#86868b;">Riepilogo generato da Life · Europe/Rome</p>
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
  const content = summaryText(data);
  const telegramConfig = getTelegramConfig(db);
  const gmailConfig = getGmailConfig(db);
  if (!telegramConfig && !gmailConfig) {
    throw new Error('Nessun canale configurato: collega Telegram o Gmail nelle impostazioni.');
  }
  setSummaryLastAttempt(db, now.toISOString());

  const telegramResult = telegramConfig
    ? await sendTelegramMessage(telegramConfig, summaryTelegramHtml(data))
    : { ok: false, error: 'Telegram non configurato' };
  const emailResult = gmailConfig
    ? await sendArchiveEmail(
      gmailConfig,
      `Life · riepilogo del ${data.date}`,
      content,
      summaryEmailHtml(data),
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
