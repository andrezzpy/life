import { Router } from 'express';
import { z } from 'zod';
import type { Db } from '../db.js';
import {
  clearGmailConfig,
  clearTelegramConfig,
  getGmailConfig,
  getLocation,
  getReminderLeadMinutes,
  getTelegramConfig,
  isSummaryEnabled,
  saveGmailConfig,
  saveTelegramConfig,
  setReminderLeadMinutes,
  setSummaryEnabled,
} from '../settings.js';
import { isLocationFresh } from '../services/weather.js';
import { testArchiveEmail } from '../services/mailer.js';
import { testTelegram } from '../services/telegram.js';

const gmailSchema = z.object({
  email: z.string().trim().email('Inserisci un indirizzo Gmail valido'),
  appPassword: z.string().max(200).optional(),
  archiveTo: z.string().trim().email('Inserisci un indirizzo valido').optional().or(z.literal('')),
});

const telegramSchema = z.object({
  botToken: z.string().max(300).optional(),
  chatId: z.string().trim().min(1, 'Inserisci il chat ID').max(120),
});

const reminderSchema = z.object({
  leadMinutes: z.number().int().min(0).max(10_080),
});

const summarySchema = z.object({
  enabled: z.boolean(),
});

export function createSettingsRouter(db: Db): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    const gmail = getGmailConfig(db);
    const telegram = getTelegramConfig(db);
    const location = getLocation(db);
    res.json({
      gmail: {
        configured: Boolean(gmail),
        email: gmail?.email ?? null,
        archiveTo: gmail?.archiveTo ?? null,
      },
      telegram: {
        configured: Boolean(telegram),
        chatId: telegram?.chatId ?? null,
      },
      reminderLeadMinutes: getReminderLeadMinutes(db),
      summaryEnabled: isSummaryEnabled(db),
      location: {
        configured: Boolean(location),
        updatedAt: location?.updatedAt ?? null,
        fresh: isLocationFresh(location),
      },
    });
  });

  router.put('/gmail', (req, res) => {
    const parsed = gmailSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { message: parsed.error.issues[0]?.message ?? 'Dati non validi' } });
      return;
    }
    saveGmailConfig(db, parsed.data);
    res.json({ ok: true });
  });

  router.delete('/gmail', (_req, res) => {
    clearGmailConfig(db);
    res.status(204).end();
  });

  router.put('/telegram', (req, res) => {
    const parsed = telegramSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { message: parsed.error.issues[0]?.message ?? 'Dati non validi' } });
      return;
    }
    saveTelegramConfig(db, parsed.data);
    res.json({ ok: true });
  });

  router.delete('/telegram', (_req, res) => {
    clearTelegramConfig(db);
    res.status(204).end();
  });

  router.put('/reminder', (req, res) => {
    const parsed = reminderSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { message: 'Anticipo non valido' } });
      return;
    }
    setReminderLeadMinutes(db, parsed.data.leadMinutes);
    res.json({ ok: true, leadMinutes: getReminderLeadMinutes(db) });
  });

  router.put('/summary', (req, res) => {
    const parsed = summarySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: { message: 'Valore non valido' } });
      return;
    }
    setSummaryEnabled(db, parsed.data.enabled);
    res.json({ ok: true, enabled: isSummaryEnabled(db) });
  });

  router.post('/test/gmail', async (req, res) => {
    const gmail = getGmailConfig(db);
    if (!gmail) {
      res.status(400).json({ error: { message: 'Gmail non configurato' } });
      return;
    }
    const result = await testArchiveEmail(gmail);
    if (!result.ok) {
      res.status(502).json({ error: { message: result.error ?? 'Invio di prova fallito' } });
      return;
    }
    res.json({ ok: true });
  });

  router.post('/test/telegram', async (req, res) => {
    const telegram = getTelegramConfig(db);
    if (!telegram) {
      res.status(400).json({ error: { message: 'Telegram non configurato' } });
      return;
    }
    const result = await testTelegram(telegram);
    if (!result.ok) {
      res.status(502).json({ error: { message: result.error ?? 'Invio di prova fallito' } });
      return;
    }
    res.json({ ok: true });
  });

  return router;
}
