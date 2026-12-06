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
import { formatRelative } from '../lib/format';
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
  const [gmailArchive, setGmailArchive] = useState('');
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
      setSettings(next);
      setGmailEmail(next.gmail.email ?? '');
      setGmailArchive(next.gmail.archiveTo ?? '');
      setTelegramChat(next.telegram.chatId ?? '');
      setCalendarUrl('');
      setLead(String(next.reminderLeadMinutes));
      setError(null);
    } catch (caught) {
      setError(errorMessage(caught, 'Impossibile caricare le impostazioni'));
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
      const message = errorMessage(caught, 'Operazione non riuscita');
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
      setError('Inserisci l’indirizzo Gmail');
      return;
    }
    if (!settings.gmail.configured && !gmailPassword.trim()) {
      setError('Inserisci la password applicativa Gmail');
      return;
    }
    await run('gmail', async () => {
      await api.settings.saveGmail({
        email: gmailEmail.trim(),
        appPassword: gmailPassword.trim() || undefined,
        archiveTo: gmailArchive.trim(),
      });
      setGmailPassword('');
    }, 'Gmail salvato');
  }

  async function saveTelegram(event: FormEvent) {
    event.preventDefault();
    if (!settings) return;
    if (!telegramChat.trim()) {
      setError('Inserisci il chat ID Telegram');
      return;
    }
    if (!settings.telegram.configured && !telegramToken.trim()) {
      setError('Inserisci il token del bot Telegram');
      return;
    }
    await run('telegram', async () => {
      await api.settings.saveTelegram({
        botToken: telegramToken.trim() || undefined,
        chatId: telegramChat.trim(),
      });
      setTelegramToken('');
    }, 'Telegram salvato');
  }

  async function saveCalendar(event: FormEvent) {
    event.preventDefault();
    if (!calendarUrl.trim()) {
      setError('Incolla l’indirizzo ICS segreto di Google Calendar');
      return;
    }
    await run('calendar', async () => {
      await api.settings.saveCalendar(calendarUrl.trim());
      setCalendarUrl('');
    }, 'Calendario salvato');
  }

  async function syncCalendarNow() {
    setSaving('calendar-sync');
    setError(null);
    try {
      const snapshot = await api.calendar.sync();
      notify(`Calendario aggiornato: ${snapshot.events.length} impegni`, 'success');
      await load(false);
      await onChanged();
    } catch (caught) {
      const message = errorMessage(caught, 'Calendario non aggiornato');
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
    }, 'Anticipo promemoria aggiornato');
  }

  async function changePassword(event: FormEvent) {
    event.preventDefault();
    if (newPassword.length < 8) {
      setError('La nuova password deve avere almeno 8 caratteri');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Le due nuove password non coincidono');
      return;
    }
    await run('password', async () => {
      await api.auth.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    }, 'Password aggiornata');
  }

  async function toggleSummary(enabled: boolean) {
    await run('summary', async () => {
      await api.settings.setSummaryEnabled(enabled);
    }, enabled ? 'Riepilogo attivato' : 'Riepilogo disattivato');
  }

  async function updateLocation() {
    if (!navigator.geolocation) {
      notify('Geolocalizzazione non disponibile', 'error');
      return;
    }
    setSaving('location');
    navigator.geolocation.getCurrentPosition(
      async position => {
        try {
          await api.weather.setLocation(position.coords.latitude, position.coords.longitude);
          await load(false);
          await onChanged();
          notify('Posizione aggiornata', 'success');
        } catch (caught) {
          notify(errorMessage(caught, 'Posizione non salvata'), 'error');
        } finally {
          setSaving(null);
        }
      },
      () => {
        setSaving(null);
        notify('Impossibile ottenere la posizione', 'error');
      },
      { enableHighAccuracy: false, timeout: 12_000, maximumAge: 10 * 60 * 1000 },
    );
  }

  return (
    <Modal
      title="Impostazioni"
      description="Collegamenti, promemoria e sicurezza. I segreti sono cifrati nel database locale."
      onClose={onClose}
      wide
    >
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-10 text-[13px] text-[var(--muted)]">
          <Loader2 size={17} className="spin" aria-hidden="true" />
          Caricamento impostazioni…
        </div>
      ) : !settings ? (
        <div className="py-8 text-center">
          <p className="text-[13px] text-[var(--danger)]">{error ?? 'Impostazioni non disponibili'}</p>
          <button type="button" className="btn btn-secondary mt-3" onClick={() => void load()}>Riprova</button>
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
                {settings.gmail.configured ? 'Collegato' : 'Non collegato'}
              </span>
            </div>
            <p className="mb-3 text-[11.5px] leading-relaxed text-[var(--muted)]">
              Serve una password applicativa Google (16 caratteri). Life legge solo metadati e flag via IMAP;
              non scarica né salva il corpo delle email. La stessa password viene usata per inviare il riepilogo.
            </p>
            <form onSubmit={saveGmail} className="grid gap-2.5">
              <div className="grid gap-2.5 sm:grid-cols-2">
                <label className="field">
                  <span className="label">Indirizzo Gmail</span>
                  <input
                    className="input"
                    type="email"
                    value={gmailEmail}
                    onChange={event => setGmailEmail(event.target.value)}
                    placeholder="nome@gmail.com"
                    required
                  />
                </label>
                <label className="field">
                  <span className="label">Password applicativa</span>
                  <input
                    className="input"
                    type="password"
                    value={gmailPassword}
                    onChange={event => setGmailPassword(event.target.value)}
                    placeholder={settings.gmail.configured ? 'Lascia vuoto per non cambiarla' : '16 caratteri'}
                    autoComplete="new-password"
                  />
                </label>
              </div>
              <label className="field">
                <span className="label">Copia archivio riepilogo</span>
                <input
                  className="input"
                  type="email"
                  value={gmailArchive}
                  onChange={event => setGmailArchive(event.target.value)}
                  placeholder={gmailEmail || 'Stessa casella se vuoto'}
                />
                <span className="field-hint">Destinatario della copia email del riepilogo mattutino.</span>
              </label>
              <div className="mt-1 flex flex-wrap gap-2">
                <button type="submit" className="btn btn-primary" disabled={saving === 'gmail'}>
                  {saving === 'gmail' ? <Loader2 size={14} className="spin" aria-hidden="true" /> : null}
                  Salva Gmail
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={!settings.gmail.configured || saving === 'test-gmail'}
                  onClick={() => void run('test-gmail', async () => { await api.settings.testGmail(); }, 'Email di prova inviata')}
                >
                  {saving === 'test-gmail' ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <Send size={14} aria-hidden="true" />}
                  Invia prova
                </button>
                {settings.gmail.configured ? (
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={saving === 'clear-gmail'}
                    onClick={() => {
                      if (!window.confirm('Scollegare Gmail? I metadati in cache verranno rimossi.')) return;
                      void run('clear-gmail', async () => { await api.settings.clearGmail(); }, 'Gmail scollegato');
                    }}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                    Scollega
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
                {settings.telegram.configured ? 'Collegato' : 'Non collegato'}
              </span>
            </div>
            <p className="mb-3 text-[11.5px] leading-relaxed text-[var(--muted)]">
              Crea un bot con @BotFather, avvialo e recupera il chat ID. Telegram riceve il riepilogo e i promemoria delle attività.
            </p>
            <form onSubmit={saveTelegram} className="grid gap-2.5">
              <div className="grid gap-2.5 sm:grid-cols-2">
                <label className="field">
                  <span className="label">Token del bot</span>
                  <input
                    className="input"
                    type="password"
                    value={telegramToken}
                    onChange={event => setTelegramToken(event.target.value)}
                    placeholder={settings.telegram.configured ? 'Lascia vuoto per non cambiarlo' : '123456:ABC…'}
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
                  Salva Telegram
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={!settings.telegram.configured || saving === 'test-telegram'}
                  onClick={() => void run('test-telegram', async () => { await api.settings.testTelegram(); }, 'Messaggio di prova inviato')}
                >
                  {saving === 'test-telegram' ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <Send size={14} aria-hidden="true" />}
                  Invia prova
                </button>
                {settings.telegram.configured ? (
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={saving === 'clear-telegram'}
                    onClick={() => {
                      if (!window.confirm('Scollegare Telegram?')) return;
                      void run('clear-telegram', async () => { await api.settings.clearTelegram(); }, 'Telegram scollegato');
                    }}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                    Scollega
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
                {settings.calendar.configured ? 'Collegato' : 'Non collegato'}
              </span>
            </div>
            <p className="mb-3 text-[11.5px] leading-relaxed text-[var(--muted)]">
              In Google Calendar apri Impostazioni → Integrazione calendario e copia l’indirizzo segreto
              nel formato iCal. Life lo legge in sola lettura, include gli eventi ricorrenti e conserva
              l’indirizzo cifrato.
            </p>
            {settings.calendar.lastSyncAt || settings.calendar.lastError ? (
              <p className="mb-3 mt-0 text-[11.5px] text-[var(--muted)]">
                {settings.calendar.lastError
                  ? `⚠️ ${settings.calendar.lastError}`
                  : `Ultimo aggiornamento ${formatRelative(settings.calendar.lastSyncAt)} · ${settings.calendar.eventCount} impegni`}
              </p>
            ) : null}
            <form onSubmit={saveCalendar} className="grid gap-2.5">
              <label className="field">
                <span className="label">Indirizzo ICS segreto</span>
                <input
                  className="input"
                  type="password"
                  value={calendarUrl}
                  onChange={event => setCalendarUrl(event.target.value)}
                  placeholder={settings.calendar.configured
                    ? 'Incolla un nuovo indirizzo per sostituirlo'
                    : 'https://calendar.google.com/calendar/ical/…/basic.ics'}
                  autoComplete="new-password"
                />
                <span className="field-hint">L’indirizzo non viene mai mostrato dopo il salvataggio.</span>
              </label>
              <div className="mt-1 flex flex-wrap gap-2">
                <button type="submit" className="btn btn-primary" disabled={saving === 'calendar' || !calendarUrl.trim()}>
                  {saving === 'calendar' ? <Loader2 size={14} className="spin" aria-hidden="true" /> : null}
                  Salva calendario
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  disabled={!settings.calendar.configured || saving === 'calendar-sync'}
                  onClick={() => void syncCalendarNow()}
                >
                  {saving === 'calendar-sync' ? <Loader2 size={14} className="spin" aria-hidden="true" /> : null}
                  Sincronizza ora
                </button>
                {settings.calendar.configured ? (
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={saving === 'clear-calendar'}
                    onClick={() => {
                      if (!window.confirm('Scollegare il calendario?')) return;
                      void run('clear-calendar', async () => { await api.settings.clearCalendar(); }, 'Calendario scollegato');
                    }}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                    Scollega
                  </button>
                ) : null}
              </div>
            </form>
          </section>

          <section className="border-t border-[var(--line)] pt-5" aria-labelledby="settings-reminders">
            <div className="mb-3 flex items-center gap-2">
              <Bell size={17} className="text-[var(--muted)]" aria-hidden="true" />
              <h3 id="settings-reminders" className="m-0 text-[14px] font-semibold">Promemoria e riepilogo</h3>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <form onSubmit={saveReminder} className="grid gap-2.5">
                <label className="field">
                  <span className="label">Anticipo predefinito</span>
                  <select className="select" value={lead} onChange={event => setLead(event.target.value)}>
                    <option value="0">Alla scadenza</option>
                    <option value="15">15 minuti prima</option>
                    <option value="30">30 minuti prima</option>
                    <option value="60">1 ora prima</option>
                    <option value="120">2 ore prima</option>
                    <option value="1440">1 giorno prima</option>
                    <option value="2880">2 giorni prima</option>
                  </select>
                  <span className="field-hint">Usato quando l’attività non ha un anticipo specifico.</span>
                </label>
                <button type="submit" className="btn btn-secondary justify-self-start" disabled={saving === 'reminder'}>
                  {saving === 'reminder' ? <Loader2 size={14} className="spin" aria-hidden="true" /> : null}
                  Salva anticipo
                </button>
              </form>
              <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-3">
                <p className="m-0 text-[12.5px] font-semibold">Riepilogo mattutino</p>
                <p className="m-0 mt-1 text-[11.5px] leading-relaxed text-[var(--muted)]">
                  Ogni giorno alle 07:00 (Europe/Rome), su Telegram e via email.
                </p>
                <label className="mt-3 flex cursor-pointer items-center gap-2.5 text-[12.5px]">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-[var(--accent)]"
                    checked={settings.summaryEnabled}
                    onChange={event => void toggleSummary(event.target.checked)}
                    disabled={saving === 'summary'}
                  />
                  {settings.summaryEnabled ? 'Attivo' : 'Disattivato'}
                </label>
              </div>
            </div>
          </section>

          <section className="border-t border-[var(--line)] pt-5" aria-labelledby="settings-location">
            <div className="mb-3 flex items-center gap-2">
              <MapPin size={17} className="text-[var(--muted)]" aria-hidden="true" />
              <h3 id="settings-location" className="m-0 text-[14px] font-semibold">Posizione meteo</h3>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`pill ${settings.location.fresh ? 'pill-success' : 'pill-neutral'}`}>
                {settings.location.configured
                  ? settings.location.fresh ? 'Posizione recente' : 'Posizione da aggiornare'
                  : 'Nessuna posizione'}
              </span>
              <button type="button" className="btn btn-secondary" onClick={updateLocation} disabled={saving === 'location'}>
                {saving === 'location' ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <MapPin size={14} aria-hidden="true" />}
                {settings.location.configured ? 'Aggiorna posizione' : 'Attiva posizione'}
              </button>
              {settings.location.configured ? (
                <button
                  type="button"
                  className="btn btn-ghost"
                  disabled={saving === 'clear-location'}
                  onClick={() => void run('clear-location', async () => { await api.weather.clearLocation(); }, 'Posizione rimossa')}
                >
                  Rimuovi
                </button>
              ) : null}
            </div>
            <p className="mt-2 text-[11px] text-[var(--muted)]">
              La posizione viene conservata per massimo 7 giorni e usata solo per Open-Meteo.
            </p>
          </section>

          <section className="border-t border-[var(--line)] pt-5" aria-labelledby="settings-password">
            <div className="mb-3 flex items-center gap-2">
              <KeyRound size={17} className="text-[var(--muted)]" aria-hidden="true" />
              <h3 id="settings-password" className="m-0 text-[14px] font-semibold">Password</h3>
            </div>
            <form onSubmit={changePassword} className="grid gap-2.5 sm:grid-cols-3">
              <label className="field">
                <span className="label">Attuale</span>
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
                <span className="label">Nuova</span>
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
                <span className="label">Conferma</span>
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
                  Aggiorna password
                </button>
              </div>
            </form>
          </section>

          <div className="border-t border-[var(--line)] pt-4">
            <p className="m-0 text-[10.5px] leading-relaxed text-[var(--muted)]">
              Conservazione: metadati email 7 giorni, log 14 giorni, posizione 7 giorni. Attività e note restano
              finché non le elimini. I segreti sono cifrati con AES-256-GCM.
            </p>
            <p className="m-0 mt-2 text-[10.5px] font-medium text-[var(--muted)]">Life v{settings.version}</p>
          </div>
        </div>
      )}
    </Modal>
  );
}
