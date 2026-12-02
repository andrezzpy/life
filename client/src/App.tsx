import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Loader2, Sunrise } from 'lucide-react';
import { api, ApiError } from './api';
import type { AuthStatus } from './types';
import { AuthScreen } from './components/AuthScreen';
import { Dashboard } from './components/Dashboard';
import { ToastProvider } from './components/Toast';

export default function App() {
  const [status, setStatus] = useState<AuthStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const next = await api.auth.status();
      setStatus(next);
      setError(null);
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Impossibile raggiungere il server');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const handleExpired = useCallback(() => {
    setStatus(current => current
      ? { ...current, authenticated: false }
      : { configured: true, authenticated: false, email: null });
  }, []);

  const handleLoggedOut = useCallback(() => {
    setStatus(current => current
      ? { ...current, authenticated: false }
      : { configured: true, authenticated: false, email: null });
  }, []);

  return (
    <ToastProvider>
      {loading && !status ? (
        <Splash />
      ) : error && !status ? (
        <main className="auth-wrap">
          <div className="glass-card card-pad w-full max-w-[420px] text-center">
            <AlertCircle size={26} className="mx-auto text-[var(--danger)]" aria-hidden="true" />
            <h1 className="mt-3 text-[18px] font-semibold">Server non raggiungibile</h1>
            <p className="mt-1 text-[13px] text-[var(--muted)]">{error}</p>
            <button type="button" className="btn btn-primary mt-4" onClick={() => void refresh()}>
              Riprova
            </button>
          </div>
        </main>
      ) : status && (!status.configured || !status.authenticated) ? (
        <AuthScreen status={status} onAuthenticated={() => void refresh()} />
      ) : status ? (
        <Dashboard onLoggedOut={handleLoggedOut} onSessionExpired={handleExpired} />
      ) : (
        <Splash />
      )}
    </ToastProvider>
  );
}

function Splash() {
  return (
    <main className="auth-wrap" aria-busy="true" aria-label="Caricamento Life">
      <div className="flex flex-col items-center gap-4">
        <span className="auth-mark h-16 w-16 rounded-[20px]">
          <Sunrise size={30} strokeWidth={1.6} aria-hidden="true" />
        </span>
        <div className="flex items-center gap-2 text-[12.5px] text-[var(--muted)]">
          <Loader2 size={14} className="spin" aria-hidden="true" />
          Caricamento…
        </div>
      </div>
    </main>
  );
}
