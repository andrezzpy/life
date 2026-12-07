import type { Db } from './db.js';
import { getReminderLeadMinutes } from './settings.js';
import { isOverdue, isSameLocalDay, parseLocalDateTime } from './time.js';

export type TaskPriority = 'high' | 'medium' | 'low';
export type TaskStatus = 'open' | 'done';

export interface Task {
  id: number;
  title: string;
  notes: string | null;
  dueAt: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  project: string | null;
  reminderMinutes: number | null;
  preReminderSentAt: string | null;
  dueReminderSentAt: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
  overdue: boolean;
  dueToday: boolean;
}

interface TaskRow {
  id: number;
  title: string;
  notes: string | null;
  due_at: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  project: string | null;
  reminder_minutes: number | null;
  pre_reminder_sent_at: string | null;
  due_reminder_sent_at: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
}

function toTask(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    notes: row.notes,
    dueAt: row.due_at,
    priority: row.priority,
    status: row.status,
    project: row.project,
    reminderMinutes: row.reminder_minutes,
    preReminderSentAt: row.pre_reminder_sent_at,
    dueReminderSentAt: row.due_reminder_sent_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    completedAt: row.completed_at,
    overdue: row.status === 'open' && Boolean(row.due_at) && isOverdue(row.due_at!),
    dueToday: row.status === 'open' && Boolean(row.due_at) && isSameLocalDay(row.due_at!),
  };
}

export function normalizeDueAt(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(trimmed) && !/[zZ]|[+-]\d{2}:\d{2}$/.test(trimmed)) {
    const parsed = parseLocalDateTime(trimmed);
    return parsed ? parsed.toISOString() : null;
  }
  const date = new Date(trimmed);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function listTasks(db: Db): Task[] {
  const rows = db.prepare(`
    SELECT *
      FROM tasks
     ORDER BY
       CASE WHEN status = 'open' THEN 0 ELSE 1 END,
       CASE WHEN due_at IS NULL THEN 1 ELSE 0 END,
       due_at ASC,
       CASE priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END,
       id DESC
  `).all() as TaskRow[];
  return rows.map(toTask);
}

export function getTask(db: Db, id: number): Task | null {
  const row = db.prepare('SELECT * FROM tasks WHERE id = ?').get(id) as TaskRow | undefined;
  return row ? toTask(row) : null;
}

export interface TaskInput {
  title: string;
  notes?: string | null;
  dueAt?: string | null;
  priority?: TaskPriority;
  project?: string | null;
  reminderMinutes?: number | null;
}

export function createTask(db: Db, input: TaskInput): Task {
  const result = db.prepare(`
    INSERT INTO tasks (title, notes, due_at, priority, project, reminder_minutes)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    input.title.trim(),
    input.notes?.trim() || null,
    normalizeDueAt(input.dueAt),
    input.priority ?? 'medium',
    input.project?.trim() || null,
    input.reminderMinutes ?? null,
  );
  return getTask(db, Number(result.lastInsertRowid))!;
}

export function updateTask(db: Db, id: number, input: Partial<TaskInput & { status: TaskStatus }>): Task | null {
  const current = getTask(db, id);
  if (!current) return null;
  const dueAt = input.dueAt === undefined ? current.dueAt : normalizeDueAt(input.dueAt);
  const dueChanged = dueAt !== current.dueAt;
  db.prepare(`
    UPDATE tasks SET
      title = ?,
      notes = ?,
      due_at = ?,
      priority = ?,
      project = ?,
      reminder_minutes = ?,
      status = ?,
      completed_at = CASE WHEN ? = 'done' THEN COALESCE(completed_at, datetime('now')) ELSE NULL END,
      pre_reminder_sent_at = CASE WHEN ? THEN NULL ELSE pre_reminder_sent_at END,
      due_reminder_sent_at = CASE WHEN ? THEN NULL ELSE due_reminder_sent_at END,
      updated_at = datetime('now')
    WHERE id = ?
  `).run(
    input.title === undefined ? current.title : input.title.trim(),
    input.notes === undefined ? current.notes : (input.notes?.trim() || null),
    dueAt,
    input.priority ?? current.priority,
    input.project === undefined ? current.project : (input.project?.trim() || null),
    input.reminderMinutes === undefined ? current.reminderMinutes : input.reminderMinutes,
    input.status ?? current.status,
    input.status ?? current.status,
    dueChanged ? 1 : 0,
    dueChanged ? 1 : 0,
    id,
  );
  return getTask(db, id);
}

export function deleteTask(db: Db, id: number): boolean {
  return db.prepare('DELETE FROM tasks WHERE id = ?').run(id).changes > 0;
}

export function toggleTask(db: Db, id: number): Task | null {
  const current = getTask(db, id);
  if (!current) return null;
  return updateTask(db, id, { status: current.status === 'open' ? 'done' : 'open' });
}

export interface DueReminder {
  task: Task;
  kind: 'pre' | 'due';
}

export function getDueReminders(db: Db, now = new Date()): DueReminder[] {
  const rows = db.prepare(`
    SELECT * FROM tasks
     WHERE status = 'open' AND due_at IS NOT NULL
  `).all() as TaskRow[];
  const defaultLead = getReminderLeadMinutes(db);
  const reminders: DueReminder[] = [];
  for (const row of rows) {
    const task = toTask(row);
    const dueMs = new Date(task.dueAt!).getTime();
    if (!Number.isFinite(dueMs)) continue;
    const lead = task.reminderMinutes ?? defaultLead;
    const preMs = dueMs - lead * 60 * 1000;
    if (now.getTime() >= dueMs && !task.dueReminderSentAt) {
      reminders.push({ task, kind: 'due' });
    } else if (now.getTime() >= preMs && now.getTime() < dueMs && !task.preReminderSentAt) {
      reminders.push({ task, kind: 'pre' });
    }
  }
  return reminders;
}

export function markReminderSent(db: Db, taskId: number, kind: 'pre' | 'due'): void {
  const column = kind === 'pre' ? 'pre_reminder_sent_at' : 'due_reminder_sent_at';
  db.prepare(`UPDATE tasks SET ${column} = datetime('now') WHERE id = ?`).run(taskId);
}

export function getPriorityTasks(db: Db, limit = 3): Task[] {
  const rows = db.prepare(`
    SELECT * FROM tasks
     WHERE status = 'open'
     ORDER BY
       CASE priority WHEN 'high' THEN 0 WHEN 'medium' THEN 1 ELSE 2 END,
       CASE WHEN due_at IS NULL THEN 1 ELSE 0 END,
       due_at ASC,
       id DESC
     LIMIT ?
  `).all(limit) as TaskRow[];
  return rows.map(toTask);
}

export function getSummaryTasks(db: Db): { overdue: Task[]; today: Task[]; priorities: Task[] } {
  const all = listTasks(db).filter(task => task.status === 'open');
  return {
    overdue: all.filter(task => task.overdue),
    today: all.filter(task => task.dueToday && !task.overdue),
    priorities: getPriorityTasks(db, 3),
  };
}
