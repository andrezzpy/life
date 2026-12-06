import nodemailer from 'nodemailer';
import type { GmailConfig } from '../settings.js';

export interface MailResult {
  ok: boolean;
  error?: string;
}

function transporterFor(config: GmailConfig) {
  return nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: {
      user: config.email,
      pass: config.appPassword,
    },
    connectionTimeout: 15_000,
    greetingTimeout: 10_000,
    socketTimeout: 20_000,
  });
}

export async function sendArchiveEmail(
  config: GmailConfig,
  subject: string,
  text: string,
  html: string,
): Promise<MailResult> {
  const transporter = transporterFor(config);
  try {
    await transporter.sendMail({
      from: `Life <${config.email}>`,
      to: config.archiveTo || config.email,
      subject,
      text,
      html,
    });
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message.slice(0, 400) : String(error).slice(0, 400),
    };
  } finally {
    transporter.close();
  }
}

export async function testArchiveEmail(config: GmailConfig): Promise<MailResult> {
  return sendArchiveEmail(
    config,
    '✉️ Life · verifica del canale email',
    '☀️ Signore, il canale email è operativo.',
    '<p>☀️ Signore, il canale email è operativo.</p>',
  );
}
