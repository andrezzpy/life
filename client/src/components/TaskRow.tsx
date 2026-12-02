import { Check, Pencil, Trash2 } from 'lucide-react';
import type { Task } from '../types';
import { formatDue, priorityLabel } from '../lib/format';

interface TaskRowProps {
  task: Task;
  onToggle: (task: Task) => void;
  onEdit: (task: Task) => void;
  onDelete: (task: Task) => void;
  compact?: boolean;
}

export function TaskRow({ task, onToggle, onEdit, onDelete, compact }: TaskRowProps) {
  const done = task.status === 'done';
  return (
    <div className={`task-row group ${compact ? 'py-2' : ''}`}>
      <button
        type="button"
        className="task-check"
        data-done={done}
        onClick={() => onToggle(task)}
        aria-label={done ? `Riapri ${task.title}` : `Completa ${task.title}`}
        aria-pressed={done}
      >
        {done ? <Check size={13} strokeWidth={3} aria-hidden="true" /> : null}
      </button>
      <div className="min-w-0 flex-1">
        <button
          type="button"
          className="block w-full text-left"
          onClick={() => onEdit(task)}
          aria-label={`Modifica ${task.title}`}
        >
          <span className="task-title block" data-done={done}>{task.title}</span>
          <span className="task-meta">
            <span className={task.overdue ? 'text-[var(--danger)]' : undefined}>{formatDue(task)}</span>
            <span className={`pill pill-${task.priority}`}>{priorityLabel(task.priority)}</span>
            {task.project ? <span className="pill pill-neutral">{task.project}</span> : null}
          </span>
        </button>
      </div>
      <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 max-sm:opacity-100">
        <button type="button" className="icon-btn h-8 w-8" onClick={() => onEdit(task)} aria-label={`Modifica ${task.title}`}>
          <Pencil size={14} />
        </button>
        <button type="button" className="icon-btn danger h-8 w-8" onClick={() => onDelete(task)} aria-label={`Elimina ${task.title}`}>
          <Trash2 size={14} />
        </button>
      </div>
    </div>
  );
}
