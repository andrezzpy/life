import { useState, type FormEvent } from 'react';
import { Loader2, Plus, StickyNote, Trash2 } from 'lucide-react';
import { api, ApiError } from '../api';
import type { Note } from '../types';
import { useToast } from './Toast';

interface NotesCardProps {
  notes: Note[];
  onRefresh: () => Promise<void> | void;
}

export function NotesCard({ notes, onRefresh }: NotesCardProps) {
  const { notify } = useToast();
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState<number | null>(null);

  async function add(event: FormEvent) {
    event.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    try {
      await api.notes.create(body.trim());
      setBody('');
      await onRefresh();
      notify('Note saved', 'success');
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : 'Note not saved', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function remove(note: Note) {
    setRemoving(note.id);
    try {
      await api.notes.remove(note.id);
      await onRefresh();
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : 'Note not deleted', 'error');
    } finally {
      setRemoving(null);
    }
  }

  return (
    <section className="glass-card card-pad" aria-labelledby="notes-title">
      <div className="card-header">
        <h2 id="notes-title" className="card-title">
          <StickyNote size={17} aria-hidden="true" />
          Quick notes
        </h2>
      </div>

      <form onSubmit={add} className="flex gap-2">
        <input
          className="input min-h-9"
          value={body}
          onChange={event => setBody(event.target.value)}
          placeholder="Write a note…"
          maxLength={2000}
          aria-label="New note"
        />
        <button type="submit" className="btn btn-secondary min-h-9 px-3" disabled={busy || !body.trim()} aria-label="Save note">
          {busy ? <Loader2 size={14} className="spin" aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}
        </button>
      </form>

      <div className="mt-2">
        {notes.length === 0 ? (
          <p className="m-0 py-3 text-[12.5px] text-[var(--muted)]">No notes. Notes remain until you delete them.</p>
        ) : (
          notes.slice(0, 5).map(note => (
            <div key={note.id} className="group flex items-start gap-2">
              <p className="note-item min-w-0 flex-1">{note.body}</p>
              <button
                type="button"
                className="icon-btn danger mt-1 h-7 w-7 opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100 max-sm:opacity-100"
                onClick={() => remove(note)}
                disabled={removing === note.id}
                aria-label="Delete note"
              >
                {removing === note.id ? <Loader2 size={13} className="spin" /> : <Trash2 size={13} />}
              </button>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
