import { useState } from 'react';
import { Inbox, Loader2, RefreshCw, Settings } from 'lucide-react';
import { api, ApiError } from '../api';
import type { EmailSnapshot } from '../types';
import { formatRelative, senderLabel } from '../lib/format';
import { useToast } from './Toast';

interface EmailCardProps {
  snapshot: EmailSnapshot;
  onChange: (snapshot: EmailSnapshot) => void;
  onOpenSettings: () => void;
}

export function EmailCard({ snapshot, onChange, onOpenSettings }: EmailCardProps) {
  const { notify } = useToast();
  const [busy, setBusy] = useState(false);
  const counts = snapshot.status.counts;

  async function sync() {
    setBusy(true);
    try {
      const next = await api.email.sync();
      onChange(next);
      notify('Posta aggiornata', 'success');
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : 'Sincronizzazione non riuscita', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="glass-card card-pad" aria-labelledby="email-title">
      <div className="card-header">
        <h2 id="email-title" className="card-title">
          <Inbox size={17} aria-hidden="true" />
          Posta
        </h2>
        {snapshot.configured ? (
          <button
            type="button"
            className="icon-btn h-8 w-8"
            onClick={sync}
            disabled={busy}
            aria-label="Sincronizza Gmail"
            title="Sincronizza Gmail"
          >
            {busy ? <Loader2 size={15} className="spin" /> : <RefreshCw size={15} />}
          </button>
        ) : null}
      </div>

      {!snapshot.configured ? (
        <div className="py-2">
          <p className="m-0 text-[13px] leading-relaxed text-[var(--muted)]">
            Collega Gmail per vedere solo i conteggi e i metadati essenziali. Nessun contenuto delle email viene salvato.
          </p>
          <button type="button" className="btn btn-secondary mt-3" onClick={onOpenSettings}>
            <Settings size={14} aria-hidden="true" />
            Collega Gmail
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            <div className="rounded-xl bg-[var(--accent-soft)] px-2.5 py-2">
              <p className="m-0 text-[19px] font-semibold leading-none text-[var(--accent)]">{counts.schoolUnseen}</p>
              <p className="mt-1 text-[10.5px] font-medium text-[var(--muted)]">scuola</p>
            </div>
            <div className="rounded-xl bg-[var(--danger-soft)] px-2.5 py-2">
              <p className="m-0 text-[19px] font-semibold leading-none text-[var(--danger)]">{counts.importantUnseen}</p>
              <p className="mt-1 text-[10.5px] font-medium text-[var(--muted)]">importanti</p>
            </div>
            <div className="rounded-xl bg-[rgba(120,120,128,0.1)] px-2.5 py-2">
              <p className="m-0 text-[19px] font-semibold leading-none text-[var(--text-soft)]">{counts.focusUnseen}</p>
              <p className="mt-1 text-[10.5px] font-medium text-[var(--muted)]">da gestire</p>
            </div>
          </div>

          {snapshot.status.lastError ? (
            <p className="mt-3 rounded-lg bg-[var(--danger-soft)] px-2.5 py-2 text-[11.5px] text-[var(--danger)]" role="status">
              {snapshot.status.lastError}
            </p>
          ) : null}

          <div className="mt-2">
            {snapshot.messages.length === 0 ? (
              <p className="m-0 py-3 text-[12.5px] text-[var(--muted)]">
                Nessuna comunicazione da gestire, signore. Tocca sincronizza per aggiornare.
              </p>
            ) : (
              snapshot.messages.slice(0, 5).map(message => (
                <div key={message.id} className="email-row">
                  {!message.seen
                    ? <span className="email-dot" role="img" aria-label="Non letta" />
                    : <span className="mt-[9px] h-[7px] w-[7px] shrink-0" aria-hidden="true" />}
                  <div className="min-w-0 flex-1">
                    <p className="email-subject">{message.subject}</p>
                    <p className="email-meta">
                      {senderLabel(message)} · {formatRelative(message.sentAt)}
                      {message.school ? ' · scuola' : message.important ? ' · importante' : ''}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>

          <p className="mt-2 text-[10.5px] text-[var(--muted)]">
            Solo metadati · ultimo aggiornamento {formatRelative(snapshot.status.lastSyncAt) || 'mai'}
          </p>
        </>
      )}
    </section>
  );
}
