import { useState, type FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import { api, ApiError, type TaskInput } from '../api';
import type { Priority, Task } from '../types';
import { toDateTimeLocal } from '../lib/format';
import { Modal } from './Modal';
import { useToast } from './Toast';

interface TaskEditorProps {
  task?: Task;
  initialTitle?: string;
  onClose: () => void;
  onSaved: () => void;
}

export function TaskEditor({ task, initialTitle = '', onClose, onSaved }: TaskEditorProps) {
  const { notify } = useToast();
  const [title, setTitle] = useState(task?.title ?? initialTitle);
  const [notes, setNotes] = useState(task?.notes ?? '');
  const [dueAt, setDueAt] = useState(toDateTimeLocal(task?.dueAt ?? null));
  const [priority, setPriority] = useState<Priority>(task?.priority ?? 'medium');
  const [project, setProject] = useState(task?.project ?? '');
  const [reminder, setReminder] = useState(
    task?.reminderMinutes === null || task?.reminderMinutes === undefined
      ? 'default'
      : String(task.reminderMinutes),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError('Il titolo è obbligatorio');
      return;
    }
    const input: TaskInput = {
      title: title.trim(),
      notes: notes.trim() || null,
      dueAt: dueAt || null,
      priority,
      project: project.trim() || null,
      reminderMinutes: reminder === 'default' ? null : Number(reminder),
    };
    setBusy(true);
    try {
      if (task) {
        await api.tasks.update(task.id, input);
        notify('Attività aggiornata', 'success');
      } else {
        await api.tasks.create(input);
        notify('Attività aggiunta', 'success');
      }
      onSaved();
      onClose();
    } catch (caught) {
      setError(caught instanceof ApiError ? caught.message : 'Salvataggio non riuscito');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title={task ? 'Modifica attività' : 'Nuova attività'}
      description="Titolo, scadenza e priorità. Il resto è opzionale."
      onClose={onClose}
    >
      <form onSubmit={submit} className="grid gap-4">
        <label className="field">
          <span className="label">Titolo</span>
          <input
            className="input"
            value={title}
            onChange={event => setTitle(event.target.value)}
            placeholder="Cosa devi fare?"
            maxLength={200}
            required
            autoFocus
          />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="field">
            <span className="label">Scadenza</span>
            <input
              className="input"
              type="datetime-local"
              value={dueAt}
              onChange={event => setDueAt(event.target.value)}
            />
          </label>
          <label className="field">
            <span className="label">Priorità</span>
            <select className="select" value={priority} onChange={event => setPriority(event.target.value as Priority)}>
              <option value="high">Alta</option>
              <option value="medium">Media</option>
              <option value="low">Bassa</option>
            </select>
          </label>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="field">
            <span className="label">Progetto / tag</span>
            <input
              className="input"
              value={project}
              onChange={event => setProject(event.target.value)}
              placeholder="Facoltativo"
              maxLength={80}
            />
          </label>
          <label className="field">
            <span className="label">Promemoria</span>
            <select className="select" value={reminder} onChange={event => setReminder(event.target.value)}>
              <option value="default">Predefinito</option>
              <option value="0">Alla scadenza</option>
              <option value="15">15 minuti prima</option>
              <option value="30">30 minuti prima</option>
              <option value="60">1 ora prima</option>
              <option value="120">2 ore prima</option>
              <option value="1440">1 giorno prima</option>
              <option value="2880">2 giorni prima</option>
            </select>
          </label>
        </div>
        <label className="field">
          <span className="label">Note</span>
          <textarea
            className="textarea"
            value={notes}
            onChange={event => setNotes(event.target.value)}
            placeholder="Dettagli, link, promemoria…"
            maxLength={5000}
          />
        </label>
        {error ? (
          <p className="m-0 rounded-xl border border-[var(--danger-soft)] bg-[var(--danger-soft)] px-3 py-2.5 text-[12.5px] text-[var(--danger)]" role="alert">
            {error}
          </p>
        ) : null}
        <div className="mt-1 flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>Annulla</button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? <Loader2 size={15} className="spin" aria-hidden="true" /> : null}
            {task ? 'Salva' : 'Aggiungi'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
