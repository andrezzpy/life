import { useState, type FormEvent } from 'react';
import { ArrowRight, CalendarClock, Inbox, ListTodo, Loader2, LockKeyhole, Sunrise } from 'lucide-react';
import { api, ApiError } from '../api';
import type { AuthStatus } from '../types';

interface AuthScreenProps {
  status: AuthStatus;
  onAuthenticated: () => void;
}

export function AuthScreen({ status, onAuthenticated }: AuthScreenProps) {
  const setup = !status.configured;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (setup && password !== confirm) {
      setError('Le due password non coincidono');
      return;
    }
    if (setup && password.length < 8) {
      setError('La password deve avere almeno 8 caratteri');
      return;
    }
    setBusy(true);
    try {
      if (setup) {
        await api.auth.setup(email, password);
      } else {
        await api.auth.login(email, password);
      }
      onAuthenticated();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Impossibile completare l’accesso');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-wrap">
      <div className="grid w-full max-w-[980px] items-stretch gap-6 lg:grid-cols-[1.05fr_0.95fr]">
        <section className="hidden flex-col justify-between rounded-[28px] border border-[var(--line)] bg-[var(--panel)] p-9 shadow-[var(--shadow)] backdrop-blur-xl lg:flex">
          <div>
            <div className="flex items-center gap-3">
              <span className="auth-mark">
                <Sunrise size={26} strokeWidth={1.7} aria-hidden="true" />
              </span>
              <div>
                <p className="m-0 text-[17px] font-semibold tracking-[-0.02em]">Life</p>
                <p className="m-0 text-[12px] text-[var(--muted)]">La tua dashboard personale</p>
              </div>
            </div>
            <h1 className="mt-14 max-w-[380px] text-[38px] font-semibold leading-[1.06] tracking-[-0.045em]">
              La tua giornata,
              <br />
              in un solo posto.
            </h1>
            <p className="mt-4 max-w-[360px] text-[14.5px] leading-relaxed text-[var(--muted)]">
              Agenda, attività, email e meteo in una vista essenziale. Un riepilogo alle 07:00,
              direttamente su Telegram.
            </p>
          </div>
          <ul className="mt-10 grid gap-3 text-[13px] text-[var(--text-soft)]">
            <li className="flex items-center gap-3">
              <CalendarClock size={17} className="text-[var(--accent)]" aria-hidden="true" />
              Agenda e scadenze sempre ordinate
            </li>
            <li className="flex items-center gap-3">
              <Inbox size={17} className="text-[var(--accent)]" aria-hidden="true" />
              Solo i segnali che contano dalle email
            </li>
            <li className="flex items-center gap-3">
              <ListTodo size={17} className="text-[var(--accent)]" aria-hidden="true" />
              Attività e note senza attrito
            </li>
          </ul>
        </section>

        <section className="auth-card glass-card">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="auth-mark h-12 w-12 rounded-[14px]">
              <Sunrise size={23} strokeWidth={1.7} aria-hidden="true" />
            </span>
            <div>
              <p className="m-0 text-[16px] font-semibold tracking-[-0.02em]">Life</p>
              <p className="m-0 text-[12px] text-[var(--muted)]">La tua dashboard personale</p>
            </div>
          </div>

          <p className="eyebrow">{setup ? 'Primo accesso' : 'Accesso'}</p>
          <h2 className="mb-2 mt-2 text-[27px] font-semibold tracking-[-0.035em]">
            {setup ? 'Crea il tuo spazio' : 'Bentornato'}
          </h2>
          <p className="mb-7 text-[13.5px] leading-relaxed text-[var(--muted)]">
            {setup
              ? 'Scegli l’email e una password. L’account viene creato solo una volta, in locale.'
              : 'Inserisci le credenziali che hai scelto al primo accesso.'}
          </p>

          <form onSubmit={submit} className="grid gap-4">
            <label className="field">
              <span className="label">Email</span>
              <input
                className="input"
                type="email"
                autoComplete="username"
                inputMode="email"
                required
                autoFocus
                value={email}
                onChange={event => setEmail(event.target.value)}
                placeholder="nome@esempio.it"
              />
            </label>
            <label className="field">
              <span className="label">Password</span>
              <input
                className="input"
                type="password"
                autoComplete={setup ? 'new-password' : 'current-password'}
                required
                minLength={setup ? 8 : undefined}
                value={password}
                onChange={event => setPassword(event.target.value)}
                placeholder={setup ? 'Almeno 8 caratteri' : 'La tua password'}
              />
            </label>
            {setup ? (
              <label className="field">
                <span className="label">Conferma password</span>
                <input
                  className="input"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={confirm}
                  onChange={event => setConfirm(event.target.value)}
                  placeholder="Ripeti la password"
                />
              </label>
            ) : null}

            {error ? (
              <p className="m-0 rounded-xl border border-[var(--danger-soft)] bg-[var(--danger-soft)] px-3 py-2.5 text-[12.5px] text-[var(--danger)]" role="alert">
                {error}
              </p>
            ) : null}

            <button type="submit" className="btn btn-primary mt-1 min-h-11 w-full" disabled={busy}>
              {busy ? <Loader2 size={16} className="spin" aria-hidden="true" /> : <LockKeyhole size={16} aria-hidden="true" />}
              {busy ? 'Un momento…' : setup ? 'Crea accesso' : 'Entra'}
              {!busy ? <ArrowRight size={16} aria-hidden="true" /> : null}
            </button>
          </form>

          <p className="mt-6 text-center text-[11.5px] leading-relaxed text-[var(--muted)]">
            I dati restano sul tuo dispositivo. Nessun servizio esterno oltre a quelli che colleghi.
          </p>
        </section>
      </div>
    </main>
  );
}
