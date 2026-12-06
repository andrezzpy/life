import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  ListTodo,
  Loader2,
  LogOut,
  Monitor,
  Moon,
  Plus,
  Settings,
  Sun,
  Sunrise,
} from 'lucide-react';
import { api, ApiError } from '../api';
import type { DashboardData, Task } from '../types';
import {
  formatDue,
  formatTime,
  formatWeekday,
  greeting,
  priorityLabel,
} from '../lib/format';
import { useTheme } from '../lib/theme';
import { useToast } from './Toast';
import { TaskRow } from './TaskRow';
import { TaskEditor } from './TaskEditor';
import { EmailCard } from './EmailCard';
import { CalendarCard } from './CalendarCard';
import { WeatherCard } from './WeatherCard';
import { NotesCard } from './NotesCard';
import { LinksCard } from './LinksCard';
import { SummaryCard } from './SummaryCard';
import { SettingsDialog } from './SettingsDialog';

interface DashboardProps {
  onLoggedOut: () => void;
  onSessionExpired: () => void;
}

const priorityRank = { high: 0, medium: 1, low: 2 } as const;

function sortPriorities(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    const rank = priorityRank[a.priority] - priorityRank[b.priority];
    if (rank !== 0) return rank;
    const aDue = a.dueAt ? new Date(a.dueAt).getTime() : Number.POSITIVE_INFINITY;
    const bDue = b.dueAt ? new Date(b.dueAt).getTime() : Number.POSITIVE_INFINITY;
    return aDue - bDue || b.id - a.id;
  });
}

export function Dashboard({ onLoggedOut, onSessionExpired }: DashboardProps) {
  const { notify } = useToast();
  const { theme, cycle } = useTheme();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [quick, setQuick] = useState('');
  const [quickBusy, setQuickBusy] = useState(false);
  const [editor, setEditor] = useState<{ task?: Task; initialTitle?: string } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [showDone, setShowDone] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const next = await api.dashboard.get();
      setData(next);
      setError(null);
    } catch (caught) {
      if (caught instanceof ApiError && caught.status === 401) {
        onSessionExpired();
        return;
      }
      setError(caught instanceof ApiError ? caught.message : 'Impossibile caricare la dashboard');
    } finally {
      setLoading(false);
    }
  }, [onSessionExpired]);

  useEffect(() => {
    void load();
  }, [load]);

  const refresh = useCallback(async () => {
    await load(true);
  }, [load]);

  async function addQuick(event: FormEvent) {
    event.preventDefault();
    const title = quick.trim();
    if (!title) return;
    setQuickBusy(true);
    try {
      await api.tasks.create({ title });
      setQuick('');
      await refresh();
      notify('Attività aggiunta', 'success');
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : 'Attività non aggiunta', 'error');
    } finally {
      setQuickBusy(false);
    }
  }

  function openDetails() {
    setEditor({ initialTitle: quick.trim() });
    setQuick('');
  }

  async function toggleTask(task: Task) {
    try {
      await api.tasks.toggle(task.id);
      await refresh();
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : 'Attività non aggiornata', 'error');
    }
  }

  async function deleteTask(task: Task) {
    if (!window.confirm(`Eliminare “${task.title}”?`)) return;
    try {
      await api.tasks.remove(task.id);
      await refresh();
      notify('Attività eliminata', 'success');
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : 'Attività non eliminata', 'error');
    }
  }

  async function logout() {
    try {
      await api.auth.logout();
    } catch {
      // The local session is gone even if the request failed.
    }
    onLoggedOut();
  }

  if (loading && !data) return <DashboardSkeleton />;

  if (!data) {
    return (
      <main className="auth-wrap">
        <div className="glass-card card-pad w-full max-w-[420px] text-center">
          <AlertCircle size={26} className="mx-auto text-[var(--danger)]" aria-hidden="true" />
          <h1 className="mt-3 text-[18px] font-semibold">Dashboard non disponibile</h1>
          <p className="mt-1 text-[13px] text-[var(--muted)]">{error ?? 'Errore sconosciuto'}</p>
          <button type="button" className="btn btn-primary mt-4" onClick={() => void load()}>Riprova</button>
        </div>
      </main>
    );
  }

  const openTasks = data.tasks.filter(task => task.status === 'open');
  const doneTasks = data.tasks.filter(task => task.status === 'done');
  const todayTasks = openTasks
    .filter(task => task.overdue || task.dueToday)
    .sort((a, b) => {
      if (a.overdue !== b.overdue) return a.overdue ? -1 : 1;
      return (a.dueAt ?? '').localeCompare(b.dueAt ?? '');
    });
  const upcomingTasks = openTasks
    .filter(task => !task.overdue && !task.dueToday && task.dueAt)
    .sort((a, b) => (a.dueAt ?? '').localeCompare(b.dueAt ?? ''));
  const noDateTasks = openTasks.filter(task => !task.dueAt);
  const priorities = sortPriorities(openTasks).slice(0, 3);
  const overdueCount = openTasks.filter(task => task.overdue).length;
  const todayCount = openTasks.filter(task => task.dueToday).length;
  const unread = data.email.status.counts.focusUnseen;
  const nextSummary = new Date(data.summary.nextAt);

  return (
    <div className="app-shell">
      <a href="#main" className="skip-link">Vai al contenuto</a>
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="auth-mark h-11 w-11 rounded-[14px]">
            <Sunrise size={22} strokeWidth={1.7} aria-hidden="true" />
          </span>
          <div>
            <p className="m-0 text-[16px] font-semibold tracking-[-0.02em]">Life</p>
            <p className="m-0 text-[11.5px] text-[var(--muted)]">Il suo assistente personale</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            className="icon-btn"
            onClick={cycle}
            aria-label={`Tema: ${theme === 'light' ? 'chiaro' : theme === 'dark' ? 'scuro' : 'sistema'}. Cambia tema`}
            title={`Tema: ${theme}`}
          >
            {theme === 'light' ? <Sun size={17} /> : theme === 'dark' ? <Moon size={17} /> : <Monitor size={17} />}
          </button>
          <button type="button" className="icon-btn" onClick={() => setSettingsOpen(true)} aria-label="Apri impostazioni" title="Impostazioni">
            <Settings size={17} />
          </button>
          <button type="button" className="icon-btn" onClick={logout} aria-label="Esci" title="Esci">
            <LogOut size={17} />
          </button>
        </div>
      </header>

      <main id="main">
        <section className="summary-band glass-card card-pad mb-4" aria-labelledby="day-title">
          <div className="relative z-10 flex flex-wrap items-end justify-between gap-5">
            <div>
              <p className="eyebrow">Oggi</p>
              <h1 id="day-title" className="mb-1 mt-1.5 text-[clamp(25px,4vw,34px)] font-semibold leading-[1.05] tracking-[-0.045em]">
                {greeting()}, signore.
              </h1>
              <p className="m-0 text-[13px] text-[var(--muted)]">{data.date} · {data.time}</p>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-xl bg-[var(--panel-strong)] px-3 py-2.5 shadow-[var(--shadow-soft)]">
                <p className="m-0 text-[18px] font-semibold leading-none">{openTasks.length}</p>
                <p className="mt-1 text-[10.5px] text-[var(--muted)]">attività aperte</p>
              </div>
              <div className="rounded-xl bg-[var(--danger-soft)] px-3 py-2.5">
                <p className="m-0 text-[18px] font-semibold leading-none text-[var(--danger)]">{overdueCount}</p>
                <p className="mt-1 text-[10.5px] text-[var(--muted)]">scadute</p>
              </div>
              <div className="rounded-xl bg-[var(--accent-soft)] px-3 py-2.5">
                <p className="m-0 text-[18px] font-semibold leading-none text-[var(--accent)]">{todayCount}</p>
                <p className="mt-1 text-[10.5px] text-[var(--muted)]">oggi</p>
              </div>
              <div className="rounded-xl bg-[var(--panel-strong)] px-3 py-2.5 shadow-[var(--shadow-soft)]">
                <p className="m-0 text-[18px] font-semibold leading-none">{unread}</p>
                <p className="mt-1 text-[10.5px] text-[var(--muted)]">email da gestire</p>
              </div>
            </div>
          </div>
          <p className="relative z-10 mb-0 mt-4 flex flex-wrap items-center gap-1.5 text-[11.5px] text-[var(--muted)]">
            <Sunrise size={13} aria-hidden="true" />
            Prossimo riepilogo {formatWeekday(nextSummary)} alle {formatTime(nextSummary)}
            {data.summary.enabled ? '' : ' · automatico disattivato'}
          </p>
        </section>

        {error ? (
          <div className="mb-4 flex items-center gap-2 rounded-xl border border-[var(--danger-soft)] bg-[var(--danger-soft)] px-3 py-2.5 text-[12.5px] text-[var(--danger)]" role="alert">
            <AlertCircle size={15} aria-hidden="true" />
            {error}
            <button type="button" className="ml-auto font-semibold underline" onClick={() => void load()}>Riprova</button>
          </div>
        ) : null}

        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(320px,0.9fr)]">
          <div className="grid gap-4">
            <section className="glass-card card-pad" aria-labelledby="agenda-title">
              <div className="card-header">
                <div>
                  <h2 id="agenda-title" className="card-title">
                    <CalendarDays size={17} aria-hidden="true" />
                    Agenda
                  </h2>
                  <p className="mb-0 mt-1 text-[11.5px] text-[var(--muted)]">Scadenze di oggi e prossime attività</p>
                </div>
              </div>

              <form onSubmit={addQuick} className="flex flex-wrap gap-2">
                <input
                  className="input min-w-[180px] flex-1"
                  value={quick}
                  onChange={event => setQuick(event.target.value)}
                  placeholder="Aggiungi un’attività e premi Invio"
                  aria-label="Titolo nuova attività"
                  maxLength={200}
                />
                <button type="submit" className="btn btn-primary" disabled={quickBusy || !quick.trim()}>
                  {quickBusy ? <Loader2 size={15} className="spin" aria-hidden="true" /> : <Plus size={15} aria-hidden="true" />}
                  Aggiungi
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={openDetails}
                  disabled={!quick.trim()}
                  title="Aggiungi con scadenza, priorità e note"
                >
                  Dettagli
                </button>
              </form>

              <div className="mt-5">
                <p className="eyebrow mb-2">Oggi</p>
                {todayTasks.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-[var(--line-strong)] px-4 py-5 text-center">
                    <p className="m-0 text-[13px] font-medium">Nessuna scadenza per oggi.</p>
                    <p className="m-0 mt-1 text-[11.5px] text-[var(--muted)]">Aggiungi un’attività o controlla gli impegni nel calendario.</p>
                  </div>
                ) : (
                  <div className="timeline">
                    {todayTasks.map(task => (
                      <div key={task.id} className="timeline-item">
                        <span
                          className="timeline-dot"
                          style={task.overdue ? { background: 'var(--danger)', boxShadow: '0 0 0 1px var(--danger)' } : undefined}
                          aria-hidden="true"
                        />
                        <span className={`timeline-time ${task.overdue ? 'text-[var(--danger)]' : ''}`}>
                          {task.overdue ? 'Scaduto' : formatTime(task.dueAt)}
                        </span>
                        <div className="timeline-body flex items-start gap-2">
                          <button
                            type="button"
                            className="min-w-0 flex-1 text-left"
                            onClick={() => setEditor({ task })}
                          >
                            <span className="task-title block">{task.title}</span>
                            <span className="task-meta">
                              <span className={task.overdue ? 'text-[var(--danger)]' : undefined}>{formatDue(task)}</span>
                              <span className={`pill pill-${task.priority}`}>{priorityLabel(task.priority)}</span>
                              {task.project ? <span className="pill pill-neutral">{task.project}</span> : null}
                            </span>
                          </button>
                          <button
                            type="button"
                            className="task-check"
                            onClick={() => void toggleTask(task)}
                            aria-label={`Completa ${task.title}`}
                          >
                            <Check size={13} strokeWidth={3} aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-5 border-t border-[var(--line)] pt-4">
                <p className="eyebrow mb-1">Prossime</p>
                {upcomingTasks.length === 0 && noDateTasks.length === 0 ? (
                  <p className="m-0 py-2 text-[12.5px] text-[var(--muted)]">Nessuna attività in programma.</p>
                ) : (
                  <>
                    {upcomingTasks.map(task => (
                      <TaskRow
                        key={task.id}
                        task={task}
                        onToggle={task => void toggleTask(task)}
                        onEdit={task => setEditor({ task })}
                        onDelete={task => void deleteTask(task)}
                      />
                    ))}
                    {noDateTasks.length > 0 ? (
                      <>
                        <p className="mb-1 mt-3 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">Senza data</p>
                        {noDateTasks.map(task => (
                          <TaskRow
                            key={task.id}
                            task={task}
                            onToggle={task => void toggleTask(task)}
                            onEdit={task => setEditor({ task })}
                            onDelete={task => void deleteTask(task)}
                          />
                        ))}
                      </>
                    ) : null}
                  </>
                )}
              </div>

              {doneTasks.length > 0 ? (
                <div className="mt-4 border-t border-[var(--line)] pt-3">
                  <button
                    type="button"
                    className="flex w-full items-center gap-2 text-left text-[12px] font-semibold text-[var(--muted)]"
                    onClick={() => setShowDone(value => !value)}
                    aria-expanded={showDone}
                  >
                    {showDone ? <ChevronDown size={15} aria-hidden="true" /> : <ChevronRight size={15} aria-hidden="true" />}
                    Completate ({doneTasks.length})
                  </button>
                  {showDone ? (
                    <div className="mt-1">
                      {doneTasks.map(task => (
                        <TaskRow
                          key={task.id}
                          task={task}
                          onToggle={task => void toggleTask(task)}
                          onEdit={task => setEditor({ task })}
                          onDelete={task => void deleteTask(task)}
                        />
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </section>

            <div className="grid gap-4 md:grid-cols-2">
              <NotesCard notes={data.notes} onRefresh={refresh} />
              <LinksCard links={data.links} onRefresh={refresh} />
            </div>
          </div>

          <aside className="grid gap-4">
            <section className="glass-card card-pad" aria-labelledby="priorities-title">
              <div className="card-header">
                <h2 id="priorities-title" className="card-title">
                  <ListTodo size={17} aria-hidden="true" />
                  Priorità
                </h2>
                <span className="pill pill-neutral">Top 3</span>
              </div>
              {priorities.length === 0 ? (
                <p className="m-0 py-2 text-[12.5px] text-[var(--muted)]">Nessuna attività aperta. Goditi la calma.</p>
              ) : (
                <div className="grid gap-1.5">
                  {priorities.map((task, index) => (
                    <button
                      key={task.id}
                      type="button"
                      className="flex w-full items-start gap-2.5 rounded-xl px-2 py-2 text-left transition-colors hover:bg-[var(--accent-soft)]"
                      onClick={() => setEditor({ task })}
                    >
                      <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                        task.priority === 'high' ? 'bg-[var(--danger-soft)] text-[var(--danger)]' : task.priority === 'medium' ? 'bg-[var(--warning-soft)] text-[var(--warning)]' : 'bg-[rgba(120,120,128,0.12)] text-[var(--muted-strong)]'
                      }`}>
                        {index + 1}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13px] font-medium">{task.title}</span>
                        <span className={`mt-0.5 block text-[11px] ${task.overdue ? 'text-[var(--danger)]' : 'text-[var(--muted)]'}`}>
                          {formatDue(task)}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </section>

            <CalendarCard
              snapshot={data.calendar}
              onChange={calendar => setData(current => current ? { ...current, calendar } : current)}
              onOpenSettings={() => setSettingsOpen(true)}
            />
            <EmailCard
              snapshot={data.email}
              onChange={email => setData(current => current ? { ...current, email } : current)}
              onOpenSettings={() => setSettingsOpen(true)}
            />
            <WeatherCard weather={data.weather} onRefresh={refresh} />
            <SummaryCard status={data.summary} onRefresh={refresh} />
          </aside>
        </div>
      </main>

      {editor ? (
        <TaskEditor
          task={editor.task}
          initialTitle={editor.initialTitle}
          onClose={() => setEditor(null)}
          onSaved={() => void refresh()}
        />
      ) : null}
      {settingsOpen ? (
        <SettingsDialog onClose={() => setSettingsOpen(false)} onChanged={refresh} />
      ) : null}
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="app-shell" aria-busy="true" aria-label="Caricamento dashboard">
      <div className="mb-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="skeleton h-11 w-11 rounded-[14px]" />
          <div className="grid gap-1.5">
            <div className="skeleton h-3.5 w-20" />
            <div className="skeleton h-2.5 w-36" />
          </div>
        </div>
        <div className="skeleton h-9 w-28 rounded-full" />
      </div>
      <div className="skeleton mb-4 h-[168px] rounded-[18px]" />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.55fr)_minmax(320px,0.9fr)]">
        <div className="grid gap-4">
          <div className="skeleton h-[420px] rounded-[18px]" />
          <div className="grid gap-4 md:grid-cols-2">
            <div className="skeleton h-48 rounded-[18px]" />
            <div className="skeleton h-48 rounded-[18px]" />
          </div>
        </div>
        <div className="grid gap-4">
          <div className="skeleton h-40 rounded-[18px]" />
          <div className="skeleton h-56 rounded-[18px]" />
          <div className="skeleton h-52 rounded-[18px]" />
          <div className="skeleton h-44 rounded-[18px]" />
          <div className="skeleton h-40 rounded-[18px]" />
        </div>
      </div>
    </div>
  );
}
