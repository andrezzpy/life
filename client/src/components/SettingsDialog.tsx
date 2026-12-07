import { useEffect, useState, type FormEvent } from 'react';
import {
  Bell,
  CalendarDays,
  KeyRound,
  Loader2,
  Mail,
  MapPin,
  Send,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { api, ApiError } from '../api';
import type { PublicSettings } from '../types';
import { formatRelative, setTimezone } from '../lib/format';
import { Modal } from './Modal';
import { useToast } from './Toast';

interface SettingsDialogProps {
  onClose: () => void;
  onChanged: () => Promise<void> | void;
}

function errorMessage(caught: unknown, fallback: string): string {
  return caught instanceof ApiError ? caught.message : fallback;
}

export function SettingsDialog({ onClose, onChanged }: SettingsDialogProps) {
  const { notify } = useToast();
  const [settings, setSettings] = useState<PublicSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [gmailEmail, setGmailEmail] = useState('');
  const [gmailPassword, setGmailPassword] = useState('');
  const [telegramToken, setTelegramToken] = useState('');
  const [telegramChat, setTelegramChat] = useState('');
  const [calendarUrl, setCalendarUrl] = useState('');
  const [lead, setLead] = useState('1440');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  async function load(showSpinner = true) {
    if (showSpinner) setLoading(true);
    try {
      const next = await api.settings.get();
      setTimezone(next.timezone);
      setSettings(next);
      setGmailEmail(next.gmail.email ?? '');
      setTelegramChat(next.telegram.chatId ?? '');
      setCalendarUrl('');
      setLead(String(next.reminderLeadMinutes));
      setError(null);
    } catch (caught) {
      setError(errorMessage(caught, 'Unable to load settings'));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function run(key: string, action: () => Promise<void>, success?: string) {
    setSaving(key);
    setError(null);
    try {
      await action();
      if (success) notify(success, 'success');
      await load(false);
      await onChanged();
    } catch (caught) {
      const message = errorMessage(caught, 'Operation failed');
      setError(message);
      notify(message, 'error');
    } finally {
      setSaving(null);
    }
  }

  async function saveGmail(event: FormEvent) {
    event.preventDefault();
    if (!settings) return;
    if (!gmailEmail.trim()) {
      setError('Enter the Gmail address');
      return;
    }
    if (!settings.gmail.configured && !gmailPassword.trim()) {
      setError('Enter the Gmail app password');
      return;
    }
    await run('gmail', async () => {
      await api.settings.saveGmail({
        email: gmailEmail.trim(),
        appPassword: gmailPassword.trim() || undefined,
      });
      setGmailPassword('');
    }, 'Gmail saved');
  }

  async function saveTelegram(event: FormEvent) {
    event.preventDefault();
    if (!settings) return;
    if (!telegramChat.trim()) {
      setError('Enter the Telegram chat ID');
      return;
    }
    if (!settings.telegram.configured && !telegramToken.trim()) {
      setError('Enter the Telegram bot token');
      return;
    }
    await run('telegram', async () => {
      await api.settings.saveTelegram({
        botToken: telegramToken.trim() || undefined,
        chatId: telegramChat.trim(),
      });
      setTelegramToken('');
    }, 'Telegram saved');
  }

  async function saveCalendar(event: FormEvent) {
    event.preventDefault();
    if (!calendarUrl.trim()) {
      setError('Paste the secret Google Calendar ICS URL');
      return;
    }
    await run('calendar', async () => {
      await api.settings.saveCalendar(calendarUrl.trim());
      setCalendarUrl('');
    }, 'Calendar saved');
  }

  async function syncCalendarNow() {
    setSaving('calendar-sync');
    setError(null);
    try {
      const snapshot = await api.calendar.sync();
      notify(`Calendar refreshed: ${snapshot.events.length} events`, 'success');
      await load(false);
      await onChanged();
    } catch (caught) {
      const message = errorMessage(caught, 'Calendar not refreshed');
      setError(message);
      notify(message, 'error');
      await load(false);
    } finally {
      setSaving(null);
    }
  }

  async function saveReminder(event: FormEvent) {
    event.preventDefault();
    await run('reminder', async () => {
      await api.settings.setReminderLead(Number(lead));
    }, 'Reminder lead time updated');
  }

  async function changePassword(event: FormEvent) {
    event.preventDefault();
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New passwords do not match');
      return;
    }
    await run('password', async () => {
      await api.auth.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    }, 'Password updated');
  }

  async function toggleSummary(enabled: boolean) {
    await run('summary', async () => {
      await api.settings.setSummaryEnabled(enabled);
    }, enabled ? 'Briefing enabled' : 'Briefing disabled');
  }

  async function updateLocation() {
    if (!navigator.geolocation) {
      notify('Geolocation unavailable', 'error');
      return;
    }
    setSaving('location');
    navigator.geolocation.getCurrentPosition(
      async position => {
        try {
          await api.weather.setLocation(position.coords.latitude, position.coords.longitude);
          await load(false);
          await onChanged();
          notify('Location updated', 'success');
        } catch (caught) {
          notify(errorMessage(caught, 'Location not saved'), 'error');
        } finally {
          setSaving(null);
        }
      },
      () => {
        setSaving(null);
        notify('Unable to get your location', 'error');
      },
      { enableHighAccuracy: false, timeout: 12_000, maximumAge: 10 * 60 * 1000 },
    );
  }

  return (
    <Modal
      title="Settings"
      description="Connections, reminders and security. Secrets are encrypted in the local database."
      onClose={onClose}
      wide
    >
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-10 text-[13px] text-[var(--muted)]">
          <Loader2 size={17} className="spin" aria-hidden="true" />
          Loading settings…
        </div>
      ) : !settings ? (
        <div className="py-8 text-center">
          <p className="text-[13px] text-[var(--danger)]">{error ?? 'Settings unavailable'}</p>
          <button type="button" className="btn btn-secondary mt-3" onClick={() => void load()}>Try again</button>
        </div>
      ) : (
        <div className="grid gap-6">
          {error ? (
            <p className="m-0 rounded-xl border border-[var(--danger-soft)] bg-[var(--danger-soft)] px-3 py-2.5 text-[12.5px] text-[var(--danger)]" role="alert">
              {error}
            </p>
          ) : null}

          <section aria-labelledby="settings-gmail">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Mail size={17} className="text-[var(--muted)]" aria-hidden="true" />
                <h3 id="settings-gmail" className="m-0 text-[14px] font-semibold">Gmail</h3>
              </div>
              <span className={`pill ${settings.gmail.configured ? 'pill-success' : 'pill-neutral'}`}>
                {settings.gmail.configured ? 'Connected' : 'Not connected'}
              </span>
            </div>
            <p className="mb-3 text-[11.5px] leading-relaxed text-[var(--muted)]">
              A Google app password is required (16 characters). Life reads only metadata and flags over IMAP;
              it does not download or store email bodies and never sends email.
            </p>
            <form onSubmit={saveGmail} className="grid gap-2.5">
              <div className="grid gap-2.5 sm:grid-cols-2">
                <label className="field">
                  <span className="label">Gmail address</span>
                  <input
                    className="input"
                    type="email"
                    value={gmailEmail}
                    onChange={event => setGmailEmail(event.target.value)}
                    placeholder="name@gmail.com"
                    required
                  />
                </label>
                <label className="field">
                  <span className="label">App password</span>
                  <input
                    className="input"
                    type="password"
                    value={gmailPassword}
                    onChange={event => setGmailPassword(event.target.value)}
                    placeholder={settings.gmail.configured ? 'Leave blank to keep it' : '16 characters'}
                    autoComplete="new-password"
                  />
                </label>
              </div>
              <div className="mt-1 flex flex-wrap gap-2">
                <button type="submit" className="btn btn-primary" disabled={saving === 'gmail'}>
                  {saving === 'gmail' ? <Loader2 size={14} className="spin" aria-hidden="true" /> : null}
                  Save Gmail
                </button>
                {settings.gmail.configured ? (
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={saving === 'clear-gmail'}
                    onClick={() => {
                      if (!window.confirm('Disconnect Gmail? Cached metadata will be removed.')) return;
                      void run('clear-gmail', async () => { await api.settings.clearGmail(); }, 'Gmail disconnected');
                    }}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                    Disconnect
                  </button>
                ) : null}
              </div>
            </form>
          </section>

          <section className="border-t border-[var(--line)] pt-5" aria-labelledby="settings-telegram">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Send size={17} className="text-[var(--muted)]" aria-hidden="true" />
                <h3 id="settings-telegram" className="m-0 text-[14px] font-semibold">Telegram</h3>
              </div>
              <span className={`pill ${settings.telegram.configured ? 'pill-success' : 'pill-neutral'}`}>
                {settings.telegram.configured ? 'Connected' : 'Not connected'}
              </span>
            </div>
            <p className="mb-3 text-[11.5px] leading-relaxed text-[var(--muted)]">
              Create a bot with @BotFather, start it and get the chat ID. Telegram receives the briefing and task reminders.
            </p>
            <form onSubmit={saveTelegram} className="grid gap-2.5">
              <div className="grid gap-2.5 sm:grid-cols-2">
                <label className="field">
                  <span className="label">Bot token</span>
                  <input
                    className="input"
                    type="password"
                    value={telegramToken}
                    onChange={event => setTelegramToken(event.target.value)}
                    placeholder={settings.telegram.configured ? 'Leave blank to keep it' : '123456:ABC…'}
                    autoComplete="new-password"
                  />
                </label>
                <label className="field">
                  <span className="label">Chat ID</span>
                  <input
                    className="input"
                    value={telegramChat}
                    onChange={event => setTelegramChat(event.target.value)}
                    placeholder="123456789"
                    required
                  />
                </label>
              </div>
              <div className="mt-1 flex flex-wrap gap-2">
                <button type="submit" className="btn btn-primary" disabled={saving === 'telegram'}>
                  {saving === 'telegram' ? <Loader2 size={14} className="spin" aria-hidden="true" /> : null}
                  Save Telegram
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={!settings.telegram.configured || saving === 'test-telegram'}
                  onClick={() => void run('test-telegram', async () => { await api.settings.testTelegram(); }, 'Test message sent')}
                >
                  {saving === 'test-telegram' ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <Send size={14} aria-hidden="true" />}
                  Send test
                </button>
                {settings.telegram.configured ? (
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={saving === 'clear-telegram'}
                    onClick={() => {
                      if (!window.confirm('Disconnect Telegram?')) return;
                      void run('clear-telegram', async () => { await api.settings.clearTelegram(); }, 'Telegram disconnected');
                    }}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                    Disconnect
                  </button>
                ) : null}
              </div>
            </form>
          </section>

          <section className="border-t border-[var(--line)] pt-5" aria-labelledby="settings-calendar">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <CalendarDays size={17} className="text-[var(--muted)]" aria-hidden="true" />
                <h3 id="settings-calendar" className="m-0 text-[14px] font-semibold">Google Calendar</h3>
              </div>
              <span className={`pill ${settings.calendar.configured ? 'pill-success' : 'pill-neutral'}`}>
                {settings.calendar.configured ? 'Connected' : 'Not connected'}
              </span>
            </div>
            <p className="mb-3 text-[11.5px] leading-relaxed text-[var(--muted)]">
              In Google Calendar open Settings → Calendar integration and copy the secret iCal address.
              Life reads it read-only, includes recurring events and stores the URL encrypted.
            </p>
            {settings.calendar.lastSyncAt || settings.calendar.lastError ? (
              <p className="mb-3 mt-0 text-[11.5px] text-[var(--muted)]">
                {settings.calendar.lastError
                  ? `⚠️ ${settings.calendar.lastError}`
                  : `Last refreshed ${formatRelative(settings.calendar.lastSyncAt)} · ${settings.calendar.eventCount} events`}
              </p>
            ) : null}
            <form onSubmit={saveCalendar} className="grid gap-2.5">
              <label className="field">
                <span className="label">Secret ICS URL</span>
                <input
                  className="input"
                  type="password"
                  value={calendarUrl}
                  onChange={event => setCalendarUrl(event.target.value)}
                  placeholder={settings.calendar.configured
                    ? 'Paste a new URL to replace it'
                    : 'https://calendar.google.com/calendar/ical/…/basic.ics'}
                  autoComplete="new-password"
                />
                <span className="field-hint">The URL is never shown again after saving.</span>
              </label>
              <div className="mt-1 flex flex-wrap gap-2">
                <button type="submit" className="btn btn-primary" disabled={saving === 'calendar' || !calendarUrl.trim()}>
                  {saving === 'calendar' ? <Loader2 size={14} className="spin" aria-hidden="true" /> : null}
                  Save calendar
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={!settings.calendar.configured || saving === 'calendar-sync'}
                  onClick={() => void syncCalendarNow()}
                >
                  {saving === 'calendar-sync' ? <Loader2 size={14} className="spin" aria-hidden="true" /> : null}
                  Sync now
                </button>
                {settings.calendar.configured ? (
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={saving === 'clear-calendar'}
                    onClick={() => {
                      if (!window.confirm('Disconnect the calendar?')) return;
                      void run('clear-calendar', async () => { await api.settings.clearCalendar(); }, 'Calendar disconnected');
                    }}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                    Disconnect
                  </button>
                ) : null}
              </div>
            </form>
          </section>

          <section className="border-t border-[var(--line)] pt-5" aria-labelledby="settings-reminders">
            <div className="mb-3 flex items-center gap-2">
              <Bell size={17} className="text-[var(--muted)]" aria-hidden="true" />
              <h3 id="settings-reminders" className="m-0 text-[14px] font-semibold">Reminders and briefing</h3>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <form onSubmit={saveReminder} className="grid gap-2.5">
                <label className="field">
                  <span className="label">Default lead time</span>
                  <select className="select" value={lead} onChange={event => setLead(event.target.value)}>
                    <option value="0">At due time</option>
                    <option value="15">15 minutes before</option>
                    <option value="30">30 minutes before</option>
                    <option value="60">1 hour before</option>
                    <option value="120">2 hours before</option>
                    <option value="1440">1 day before</option>
                    <option value="2880">2 days before</option>
                  </select>
                  <span className="field-hint">Used when a task has no specific lead time.</span>
                </label>
                <button type="submit" className="btn btn-secondary justify-self-start" disabled={saving === 'reminder'}>
                  {saving === 'reminder' ? <Loader2 size={14} className="spin" aria-hidden="true" /> : null}
                  Save lead time
                </button>
              </form>
              <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-3">
                <p className="m-0 text-[12.5px] font-semibold">Morning briefing</p>
                <p className="m-0 mt-1 text-[11.5px] leading-relaxed text-[var(--muted)]">
                  Every day at {settings.summaryTime} ({settings.timezone}), via Telegram.
                </p>
                <label className="mt-3 flex cursor-pointer items-center gap-2.5 text-[12.5px]">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-[var(--accent)]"
                    checked={settings.summaryEnabled}
                    onChange={event => void toggleSummary(event.target.checked)}
                    disabled={saving === 'summary'}
                  />
                  {settings.summaryEnabled ? 'Enabled' : 'Disabled'}
                </label>
              </div>
            </div>
          </section>

          <section className="border-t border-[var(--line)] pt-5" aria-labelledby="settings-location">
            <div className="mb-3 flex items-center gap-2">
              <MapPin size={17} className="text-[var(--muted)]" aria-hidden="true" />
              <h3 id="settings-location" className="m-0 text-[14px] font-semibold">Weather location</h3>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`pill ${settings.location.fresh ? 'pill-success' : 'pill-neutral'}`}>
                {settings.location.configured
                  ? settings.location.fresh ? 'Recent location' : 'Location needs refresh'
                  : 'No location'}
              </span>
              <button type="button" className="btn btn-secondary" onClick={updateLocation} disabled={saving === 'location'}>
                {saving === 'location' ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <MapPin size={14} aria-hidden="true" />}
                {settings.location.configured ? 'Refresh location' : 'Enable location'}
              </button>
              {settings.location.configured ? (
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={saving === 'clear-location'}
                  onClick={() => void run('clear-location', async () => { await api.weather.clearLocation(); }, 'Location removed')}
                >
                  Remove
                </button>
              ) : null}
            </div>
            <p className="mt-2 text-[11px] text-[var(--muted)]">
              Location is kept for up to 7 days and used only for Open-Meteo.
            </p>
          </section>

          <section className="border-t border-[var(--line)] pt-5" aria-labelledby="settings-password">
            <div className="mb-3 flex items-center gap-2">
              <KeyRound size={17} className="text-[var(--muted)]" aria-hidden="true" />
              <h3 id="settings-password" className="m-0 text-[14px] font-semibold">Password</h3>
            </div>
            <form onSubmit={changePassword} className="grid gap-2.5 sm:grid-cols-3">
              <label className="field">
                <span className="label">Current</span>
                <input
                  className="input"
                  type="password"
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={event => setCurrentPassword(event.target.value)}
                  required
                />
              </label>
              <label className="field">
                <span className="label">New</span>
                <input
                  className="input"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  value={newPassword}
                  onChange={event => setNewPassword(event.target.value)}
                  required
                />
              </label>
              <label className="field">
                <span className="label">Confirm</span>
                <input
                  className="input"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  value={confirmPassword}
                  onChange={event => setConfirmPassword(event.target.value)}
                  required
                />
              </label>
              <div className="sm:col-span-3">
                <button type="submit" className="btn btn-primary" disabled={saving === 'password'}>
                  {saving === 'password' ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <ShieldCheck size={14} aria-hidden="true" />}
                  Update password
                </button>
              </div>
            </form>
          </section>

          <div className="border-t border-[var(--line)] pt-4">
            <p className="m-0 text-[10.5px] leading-relaxed text-[var(--muted)]">
              Retention: email metadata 7 days, logs 14 days, location 7 days. Tasks and notes remain
              until you delete them. Secrets are encrypted with AES-256-GCM.
            </p>
            <p className="m-0 mt-2 text-[10.5px] font-medium text-[var(--muted)]">Life v{settings.version}</p>
          </div>
        </div>
      )}
    </Modal>
  );
}
