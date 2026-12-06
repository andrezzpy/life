import type { Db } from './db.js';
import { decryptSecret, encryptSecret, isEncrypted } from './crypto.js';
import { deleteSetting, getSetting, setSetting, settingNumber } from './db.js';

export const SETTING_KEYS = {
  gmailEmail: 'gmail_email',
  gmailAppPassword: 'gmail_app_password',
  emailArchiveTo: 'email_archive_to',
  telegramBotToken: 'telegram_bot_token',
  telegramChatId: 'telegram_chat_id',
  reminderLeadMinutes: 'reminder_lead_minutes',
  location: 'weather_location',
  emailSync: 'email_sync_state',
  calendarIcsUrl: 'calendar_ics_url',
  calendarSync: 'calendar_sync_state',
  lastSummaryDate: 'last_summary_date',
  summaryLastAttempt: 'summary_last_attempt',
  summaryResult: 'summary_last_result',
  summaryEnabled: 'summary_enabled',
} as const;

export interface GmailConfig {
  email: string;
  appPassword: string;
  archiveTo: string;
}

export interface TelegramConfig {
  botToken: string;
  chatId: string;
}

export interface LocationState {
  latitude: number;
  longitude: number;
  updatedAt: string;
}

export interface EmailSyncState {
  lastSyncAt: string | null;
  lastError: string | null;
  counts: {
    inboxUnseen: number;
    inboxTotal: number;
    importantUnseen: number;
    starredUnseen: number;
    schoolUnseen: number;
    focusUnseen: number;
  };
}

export interface CalendarSyncState {
  lastSyncAt: string | null;
  lastError: string | null;
  eventCount: number;
}

export function getSecret(db: Db, key: string): string | null {
  const value = getSetting(db, key);
  if (!value) return null;
  if (!isEncrypted(value)) return value;
  try {
    return decryptSecret(value);
  } catch {
    return null;
  }
}

export function setSecret(db: Db, key: string, value: string): void {
  setSetting(db, key, encryptSecret(value));
}

export function getGmailConfig(db: Db): GmailConfig | null {
  const email = getSetting(db, SETTING_KEYS.gmailEmail);
  const appPassword = getSecret(db, SETTING_KEYS.gmailAppPassword);
  if (!email || !appPassword) return null;
  return {
    email,
    appPassword: appPassword.replace(/\s+/g, ''),
    archiveTo: getSetting(db, SETTING_KEYS.emailArchiveTo) || email,
  };
}

export function saveGmailConfig(
  db: Db,
  input: { email: string; appPassword?: string; archiveTo?: string },
): void {
  setSetting(db, SETTING_KEYS.gmailEmail, input.email.trim().toLowerCase());
  if (input.appPassword && input.appPassword.trim()) {
    setSecret(db, SETTING_KEYS.gmailAppPassword, input.appPassword.replace(/\s+/g, ''));
  }
  if (input.archiveTo !== undefined) {
    setSetting(db, SETTING_KEYS.emailArchiveTo, input.archiveTo.trim());
  }
}

export function clearGmailConfig(db: Db): void {
  deleteSetting(db, SETTING_KEYS.gmailEmail);
  deleteSetting(db, SETTING_KEYS.gmailAppPassword);
  deleteSetting(db, SETTING_KEYS.emailArchiveTo);
  deleteSetting(db, SETTING_KEYS.emailSync);
  db.prepare('DELETE FROM email_cache').run();
}

export function getTelegramConfig(db: Db): TelegramConfig | null {
  const botToken = getSecret(db, SETTING_KEYS.telegramBotToken);
  const chatId = getSetting(db, SETTING_KEYS.telegramChatId);
  if (!botToken || !chatId) return null;
  return { botToken, chatId };
}

export function saveTelegramConfig(
  db: Db,
  input: { botToken?: string; chatId: string },
): void {
  if (input.botToken && input.botToken.trim()) {
    setSecret(db, SETTING_KEYS.telegramBotToken, input.botToken.trim());
  }
  setSetting(db, SETTING_KEYS.telegramChatId, input.chatId.trim());
}

export function clearTelegramConfig(db: Db): void {
  deleteSetting(db, SETTING_KEYS.telegramBotToken);
  deleteSetting(db, SETTING_KEYS.telegramChatId);
}

export function getReminderLeadMinutes(db: Db): number {
  return Math.max(0, settingNumber(db, SETTING_KEYS.reminderLeadMinutes, 1440));
}

export function setReminderLeadMinutes(db: Db, minutes: number): void {
  setSetting(db, SETTING_KEYS.reminderLeadMinutes, String(Math.max(0, Math.round(minutes))));
}

export function getLocation(db: Db): LocationState | null {
  const raw = getSetting(db, SETTING_KEYS.location);
  if (!raw) return null;
  try {
    const decoded = isEncrypted(raw) ? decryptSecret(raw) : raw;
    const parsed = JSON.parse(decoded) as LocationState;
    if (typeof parsed.latitude !== 'number' || typeof parsed.longitude !== 'number') return null;
    return parsed;
  } catch {
    return null;
  }
}

export function setLocation(db: Db, latitude: number, longitude: number): LocationState {
  const state: LocationState = {
    latitude,
    longitude,
    updatedAt: new Date().toISOString(),
  };
  setSetting(db, SETTING_KEYS.location, encryptSecret(JSON.stringify(state)));
  return state;
}

export function getEmailSyncState(db: Db): EmailSyncState {
  const raw = getSetting(db, SETTING_KEYS.emailSync);
  const fallback: EmailSyncState = {
    lastSyncAt: null,
    lastError: null,
    counts: {
      inboxUnseen: 0,
      inboxTotal: 0,
      importantUnseen: 0,
      starredUnseen: 0,
      schoolUnseen: 0,
      focusUnseen: 0,
    },
  };
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as Partial<EmailSyncState>;
    return {
      lastSyncAt: parsed.lastSyncAt ?? null,
      lastError: parsed.lastError ?? null,
      counts: {
        inboxUnseen: parsed.counts?.inboxUnseen ?? 0,
        inboxTotal: parsed.counts?.inboxTotal ?? 0,
        importantUnseen: parsed.counts?.importantUnseen ?? 0,
        starredUnseen: parsed.counts?.starredUnseen ?? 0,
        schoolUnseen: parsed.counts?.schoolUnseen ?? 0,
        focusUnseen: parsed.counts?.focusUnseen ?? 0,
      },
    };
  } catch {
    return fallback;
  }
}

export function setEmailSyncState(db: Db, state: EmailSyncState): void {
  setSetting(db, SETTING_KEYS.emailSync, JSON.stringify(state));
}

export function getCalendarIcsUrl(db: Db): string | null {
  return getSecret(db, SETTING_KEYS.calendarIcsUrl);
}

export function saveCalendarConfig(db: Db, icsUrl: string): void {
  setSecret(db, SETTING_KEYS.calendarIcsUrl, icsUrl.trim());
  deleteSetting(db, SETTING_KEYS.calendarSync);
}

export function clearCalendarConfig(db: Db): void {
  deleteSetting(db, SETTING_KEYS.calendarIcsUrl);
  deleteSetting(db, SETTING_KEYS.calendarSync);
}

export function getCalendarSyncState(db: Db): CalendarSyncState {
  const raw = getSetting(db, SETTING_KEYS.calendarSync);
  const fallback: CalendarSyncState = {
    lastSyncAt: null,
    lastError: null,
    eventCount: 0,
  };
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as Partial<CalendarSyncState>;
    return {
      lastSyncAt: parsed.lastSyncAt ?? null,
      lastError: parsed.lastError ?? null,
      eventCount: parsed.eventCount ?? 0,
    };
  } catch {
    return fallback;
  }
}

export function setCalendarSyncState(db: Db, state: CalendarSyncState): void {
  setSetting(db, SETTING_KEYS.calendarSync, JSON.stringify(state));
}

export function getLastSummaryDate(db: Db): string | null {
  return getSetting(db, SETTING_KEYS.lastSummaryDate);
}

export function setLastSummaryDate(db: Db, date: string): void {
  setSetting(db, SETTING_KEYS.lastSummaryDate, date);
}

export function getSummaryLastAttempt(db: Db): string | null {
  return getSetting(db, SETTING_KEYS.summaryLastAttempt);
}

export function setSummaryLastAttempt(db: Db, value: string): void {
  setSetting(db, SETTING_KEYS.summaryLastAttempt, value);
}

export function getSummaryResult(db: Db): string | null {
  return getSetting(db, SETTING_KEYS.summaryResult);
}

export function setSummaryResult(db: Db, value: string): void {
  setSetting(db, SETTING_KEYS.summaryResult, value);
}

export function isSummaryEnabled(db: Db): boolean {
  return getSetting(db, SETTING_KEYS.summaryEnabled) !== '0';
}

export function setSummaryEnabled(db: Db, enabled: boolean): void {
  setSetting(db, SETTING_KEYS.summaryEnabled, enabled ? '1' : '0');
}
