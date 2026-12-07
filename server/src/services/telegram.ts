import type { TelegramConfig } from '../settings.js';

export interface SendResult {
  ok: boolean;
  error?: string;
}

export function escapeTelegramHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

export async function sendTelegramMessage(
  config: TelegramConfig,
  text: string,
): Promise<SendResult> {
  const url = `https://api.telegram.org/bot${config.botToken}/sendMessage`;
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        chat_id: config.chatId,
        text,
        parse_mode: 'HTML',
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      const body = await response.text().catch(() => '');
      return {
        ok: false,
        error: `Telegram responded with ${response.status}${body ? `: ${body.slice(0, 200)}` : ''}`,
      };
    }
    return { ok: true };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

export async function testTelegram(config: TelegramConfig): Promise<SendResult> {
  return sendTelegramMessage(
    config,
    '<b>📡 Life</b>\nSir, the Telegram channel is operational. Your morning briefing will arrive here.',
  );
}
