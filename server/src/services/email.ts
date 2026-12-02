import { ImapFlow } from 'imapflow';
import type { Db } from '../db.js';
import { getDb } from '../db.js';
import {
  getEmailSyncState,
  getGmailConfig,
  setEmailSyncState,
  type EmailSyncState,
} from '../settings.js';

const CACHE_DAYS = 7;
const FETCH_LIMIT = 40;

export interface EmailMessage {
  id: string;
  uid: number;
  messageId: string | null;
  fromName: string | null;
  fromEmail: string | null;
  subject: string;
  sentAt: string | null;
  seen: boolean;
  flagged: boolean;
  important: boolean;
  labels: string[];
}

export interface EmailSnapshot {
  configured: boolean;
  status: EmailSyncState;
  messages: EmailMessage[];
}

interface CachedRow {
  folder: string;
  uid: number;
  message_id: string | null;
  from_name: string | null;
  from_email: string | null;
  subject: string | null;
  sent_at: string | null;
  flags_json: string;
  labels_json: string;
}

let syncInFlight: Promise<EmailSnapshot> | null = null;

function sanitizeError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  return message
    .replace(/password[^ ]*/gi, 'password')
    .replace(/auth[^ ]*/gi, 'auth')
    .slice(0, 400);
}

function asIso(value: Date | string | undefined): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function normalizeLabel(label: string): string {
  return label.replace(/^\\+/, '').trim();
}

function isImportantLabel(label: string): boolean {
  return /^important$/i.test(label) || /^\\?important$/i.test(label);
}

function isStarredLabel(label: string): boolean {
  return /^starred$/i.test(label) || /^\\?starred$/i.test(label);
}

async function doSync(db: Db): Promise<EmailSnapshot> {
  const config = getGmailConfig(db);
  if (!config) {
    return {
      configured: false,
      status: getEmailSyncState(db),
      messages: getCachedMessages(db),
    };
  }

  const state = getEmailSyncState(db);
  const client = new ImapFlow({
    host: 'imap.gmail.com',
    port: 993,
    secure: true,
    auth: {
      user: config.email,
      pass: config.appPassword,
    },
    logger: false,
    socketTimeout: 20_000,
    greetingTimeout: 10_000,
  });

  try {
    await client.connect();
    const mailbox = await client.mailboxOpen('INBOX');
    const start = Math.max(1, mailbox.exists - FETCH_LIMIT + 1);
    const messages: Array<{
      uid: number;
      messageId: string | null;
      fromName: string | null;
      fromEmail: string | null;
      subject: string;
      sentAt: string | null;
      seen: boolean;
      flagged: boolean;
      important: boolean;
      labels: string[];
    }> = [];

    if (mailbox.exists > 0) {
      for await (const message of client.fetch(`${start}:*`, {
        uid: true,
        flags: true,
        envelope: true,
        internalDate: true,
        labels: true,
      })) {
        const labels = Array.from(message.labels ?? []).map(normalizeLabel);
        const flags = message.flags ?? new Set<string>();
        const from = message.envelope?.from?.[0];
        const important = labels.some(isImportantLabel);
        const flagged = flags.has('\\Flagged') || labels.some(isStarredLabel);
        messages.push({
          uid: message.uid,
          messageId: message.envelope?.messageId ?? null,
          fromName: from?.name ?? null,
          fromEmail: from?.address ?? null,
          subject: message.envelope?.subject?.trim() || '(senza oggetto)',
          sentAt: asIso(message.envelope?.date ?? message.internalDate),
          seen: flags.has('\\Seen'),
          flagged,
          important,
          labels: Array.from(new Set([...labels, ...(flagged ? ['Starred'] : [])])),
        });
      }
    }

    try {
      await client.mailboxClose();
    } catch {
      // Not fatal; some servers close automatically.
    }

    let inboxUnseen = 0;
    let inboxTotal = mailbox.exists;
    let importantUnseen = 0;
    let starredUnseen = 0;

    try {
      const inboxStatus = await client.status('INBOX', { unseen: true, messages: true });
      inboxUnseen = inboxStatus.unseen ?? 0;
      inboxTotal = inboxStatus.messages ?? mailbox.exists;
    } catch {
      inboxUnseen = messages.filter(message => !message.seen).length;
    }

    try {
      const importantStatus = await client.status('[Gmail]/Important', { unseen: true });
      importantUnseen = importantStatus.unseen ?? 0;
    } catch {
      importantUnseen = messages.filter(message => message.important && !message.seen).length;
    }

    try {
      const starredStatus = await client.status('[Gmail]/Starred', { unseen: true });
      starredUnseen = starredStatus.unseen ?? 0;
    } catch {
      starredUnseen = messages.filter(message => message.flagged && !message.seen).length;
    }

    const insert = db.prepare(`
      INSERT INTO email_cache
        (account, folder, uid, message_id, from_name, from_email, subject, sent_at, flags_json, labels_json, fetched_at)
      VALUES
        (@account, 'INBOX', @uid, @messageId, @fromName, @fromEmail, @subject, @sentAt, @flagsJson, @labelsJson, datetime('now'))
      ON CONFLICT(account, folder, uid) DO UPDATE SET
        message_id = excluded.message_id,
        from_name = excluded.from_name,
        from_email = excluded.from_email,
        subject = excluded.subject,
        sent_at = excluded.sent_at,
        flags_json = excluded.flags_json,
        labels_json = excluded.labels_json,
        fetched_at = datetime('now')
    `);
    const insertMany = db.transaction((rows: typeof messages) => {
      for (const row of rows) {
        insert.run({
          account: config.email,
          uid: row.uid,
          messageId: row.messageId,
          fromName: row.fromName,
          fromEmail: row.fromEmail,
          subject: row.subject,
          sentAt: row.sentAt,
          flagsJson: JSON.stringify({ seen: row.seen, flagged: row.flagged }),
          labelsJson: JSON.stringify(row.labels),
        });
      }
    });
    insertMany(messages);

    db.prepare(
      "DELETE FROM email_cache WHERE fetched_at < datetime('now', ?)",
    ).run(`-${CACHE_DAYS} days`);

    const nextState: EmailSyncState = {
      lastSyncAt: new Date().toISOString(),
      lastError: null,
      counts: { inboxUnseen, inboxTotal, importantUnseen, starredUnseen },
    };
    setEmailSyncState(db, nextState);

    return {
      configured: true,
      status: nextState,
      messages: getCachedMessages(db),
    };
  } catch (error) {
    const nextState: EmailSyncState = {
      ...state,
      lastError: sanitizeError(error),
    };
    setEmailSyncState(db, nextState);
    throw error;
  } finally {
    try {
      await client.logout();
    } catch {
      // The connection may already be gone.
    }
  }
}

export function syncGmail(db: Db = getDb()): Promise<EmailSnapshot> {
  if (!syncInFlight) {
    syncInFlight = doSync(db).finally(() => {
      syncInFlight = null;
    });
  }
  return syncInFlight;
}

export function getCachedMessages(db: Db = getDb()): EmailMessage[] {
  const rows = db.prepare(`
    SELECT folder, uid, message_id, from_name, from_email, subject, sent_at, flags_json, labels_json
      FROM email_cache
     WHERE fetched_at >= datetime('now', ?)
     ORDER BY COALESCE(sent_at, fetched_at) DESC
     LIMIT 80
  `).all(`-${CACHE_DAYS} days`) as CachedRow[];

  const seen = new Set<string>();
  const messages: EmailMessage[] = [];
  for (const row of rows) {
    const key = row.message_id ?? `${row.folder}:${row.uid}`;
    if (seen.has(key)) continue;
    seen.add(key);
    let flags: { seen?: boolean; flagged?: boolean } = {};
    let labels: string[] = [];
    try {
      flags = JSON.parse(row.flags_json) as typeof flags;
      labels = JSON.parse(row.labels_json) as string[];
    } catch {
      // Corrupt cache rows are ignored rather than breaking the dashboard.
    }
    messages.push({
      id: key,
      uid: row.uid,
      messageId: row.message_id,
      fromName: row.from_name,
      fromEmail: row.from_email,
      subject: row.subject || '(senza oggetto)',
      sentAt: row.sent_at,
      seen: Boolean(flags.seen),
      flagged: Boolean(flags.flagged),
      important: labels.some(isImportantLabel),
      labels,
    });
    if (messages.length >= 30) break;
  }
  return messages;
}

export function getEmailSnapshot(db: Db = getDb()): EmailSnapshot {
  return {
    configured: Boolean(getGmailConfig(db)),
    status: getEmailSyncState(db),
    messages: getCachedMessages(db),
  };
}
