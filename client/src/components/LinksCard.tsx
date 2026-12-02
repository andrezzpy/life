import { useState, type FormEvent } from 'react';
import { ExternalLink, Link2, Loader2, Plus, Trash2 } from 'lucide-react';
import { api, ApiError } from '../api';
import type { QuickLink } from '../types';
import { useToast } from './Toast';

interface LinksCardProps {
  links: QuickLink[];
  onRefresh: () => Promise<void> | void;
}

export function LinksCard({ links, onRefresh }: LinksCardProps) {
  const { notify } = useToast();
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState('');
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<number | null>(null);

  async function add(event: FormEvent) {
    event.preventDefault();
    if (!label.trim() || !url.trim()) return;
    setBusy(true);
    try {
      await api.links.create(label.trim(), url.trim());
      setLabel('');
      setUrl('');
      setOpen(false);
      await onRefresh();
      notify('Link aggiunto', 'success');
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : 'Link non salvato', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function remove(link: QuickLink) {
    setRemoving(link.id);
    try {
      await api.links.remove(link.id);
      await onRefresh();
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : 'Link non eliminato', 'error');
    } finally {
      setRemoving(null);
    }
  }

  return (
    <section className="glass-card card-pad" aria-labelledby="links-title">
      <div className="card-header">
        <h2 id="links-title" className="card-title">
          <Link2 size={17} aria-hidden="true" />
          Link rapidi
        </h2>
        <button
          type="button"
          className="icon-btn h-8 w-8"
          onClick={() => setOpen(value => !value)}
          aria-label={open ? 'Chiudi aggiunta link' : 'Aggiungi link'}
          aria-expanded={open}
        >
          <Plus size={16} />
        </button>
      </div>

      {open ? (
        <form onSubmit={add} className="mb-3 grid gap-2 rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-2.5">
          <input
            className="input min-h-9"
            value={label}
            onChange={event => setLabel(event.target.value)}
            placeholder="Nome"
            maxLength={80}
            required
            aria-label="Nome del link"
          />
          <input
            className="input min-h-9"
            type="url"
            value={url}
            onChange={event => setUrl(event.target.value)}
            placeholder="https://…"
            required
            aria-label="URL del link"
          />
          <div className="flex justify-end gap-2">
            <button type="button" className="btn btn-ghost min-h-8 px-3" onClick={() => setOpen(false)}>Annulla</button>
            <button type="submit" className="btn btn-primary min-h-8 px-3" disabled={busy}>
              {busy ? <Loader2 size={13} className="spin" aria-hidden="true" /> : null}
              Aggiungi
            </button>
          </div>
        </form>
      ) : null}

      {links.length === 0 && !open ? (
        <p className="m-0 py-2 text-[12.5px] text-[var(--muted)]">Nessun link salvato. Aggiungi i tuoi accessi frequenti.</p>
      ) : (
        <div className="flex flex-col gap-1.5">
          {links.map(link => (
            <div key={link.id} className="group flex items-center gap-1">
              <a
                className="link-chip min-w-0 flex-1"
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                title={link.url}
              >
                <ExternalLink size={13} className="shrink-0" aria-hidden="true" />
                <span className="truncate">{link.label}</span>
              </a>
              <button
                type="button"
                className="icon-btn danger h-7 w-7 opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100 max-sm:opacity-100"
                onClick={() => remove(link)}
                disabled={removing === link.id}
                aria-label={`Elimina link ${link.label}`}
              >
                {removing === link.id ? <Loader2 size={13} className="spin" /> : <Trash2 size={13} />}
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
