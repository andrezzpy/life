import { deleteSetting, type Db } from './db.js';
import type { LifeConfig } from './config.js';
import { getLocation, getTelegramConfig, SETTING_KEYS } from './settings.js';
import { isLocationFresh } from './services/weather.js';
import { escapeTelegramHtml, sendTelegramMessage } from './services/telegram.js';
import {
  getDueReminders,
  markReminderSent,
  type Task,
} from './tasks.js';
import { formatRomeDateTime } from './time.js';
import {
  sendMorningSummary,
  shouldSendScheduledSummary,
} from './summary.js';

const TICK_MS = 30_000;

let timer: NodeJS.Timeout | null = null;
let running = false;

function reminderText(task: Task, kind: 'pre' | 'due'): string {
  const due = task.dueAt ? formatRomeDateTime(new Date(task.dueAt)) : '';
  const title = escapeTelegramHtml(task.title);
  if (kind === 'due') {
    return `<b>⚠️ Signore, l’attività è in scadenza.</b>\n${title}${due ? `\nScadenza: ${escapeTelegramHtml(due)}` : ''}`;
  }
  return `<b>⏰ Promemoria, signore.</b>\n${title}${due ? `\nScadenza: ${escapeTelegramHtml(due)}` : ''}`;
}

function cleanupExpiredData(db: Db): void {
  db.prepare(
    "DELETE FROM summary_log WHERE sent_at < datetime('now', '-14 days')",
  ).run();
  db.prepare(
    "DELETE FROM email_cache WHERE fetched_at < datetime('now', '-7 days')",
  ).run();
  const location = getLocation(db);
  if (location && !isLocationFresh(location)) {
    deleteSetting(db, SETTING_KEYS.location);
  }
}

async function tick(db: Db, config: LifeConfig): Promise<void> {
  if (running) return;
  running = true;
  const now = new Date();
  try {
    cleanupExpiredData(db);
    const telegram = getTelegramConfig(db);
    if (telegram) {
      for (const reminder of getDueReminders(db, now)) {
        const result = await sendTelegramMessage(telegram, reminderText(reminder.task, reminder.kind));
        if (result.ok) {
          markReminderSent(db, reminder.task.id, reminder.kind);
          if (reminder.kind === 'due' && !reminder.task.preReminderSentAt) {
            markReminderSent(db, reminder.task.id, 'pre');
          }
        } else {
          console.warn(`[life] Telegram reminder failed: ${result.error ?? 'unknown error'}`);
        }
      }
    }

    if (shouldSendScheduledSummary(db, now, config.summaryHour, config.summaryMinute)) {
      try {
        const delivery = await sendMorningSummary(db, { markAsSent: true, now });
        const failed = [delivery.telegram, delivery.email]
          .filter(channel => channel.configured && !channel.ok)
          .map(channel => channel.error)
          .filter(Boolean);
        if (failed.length > 0) {
          console.warn(`[life] Riepilogo inviato con errori: ${failed.join(' · ')}`);
        } else {
          console.log('[life] Riepilogo mattutino inviato.');
        }
      } catch (error) {
        console.warn(`[life] Riepilogo non inviato: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  } finally {
    running = false;
  }
}

export function startScheduler(db: Db, config: LifeConfig): () => void {
  if (!config.schedulerEnabled) return () => {};
  void tick(db, config);
  timer = setInterval(() => {
    void tick(db, config);
  }, TICK_MS);
  return stopScheduler;
}

export function stopScheduler(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}
