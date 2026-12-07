import { useState } from 'react';
import { CalendarDays, Loader2, MapPin, RefreshCw, Settings } from 'lucide-react';
import { api, ApiError } from '../api';
import type { CalendarEvent, CalendarSnapshot } from '../types';
import { formatRelative, formatTime, formatWeekday, isToday, isTomorrow } from '../lib/format';
import { useToast } from './Toast';

interface CalendarCardProps {
  snapshot: CalendarSnapshot;
  onChange: (snapshot: CalendarSnapshot) => void;
  onOpenSettings: () => void;
}

function dayLabel(event: CalendarEvent): string {
  if (isToday(event.start)) return 'Today';
  if (isTomorrow(event.start)) return 'Tomorrow';
  return formatWeekday(event.start);
}

export function CalendarCard({ snapshot, onChange, onOpenSettings }: CalendarCardProps) {
  const { notify } = useToast();
  const [busy, setBusy] = useState(false);
  const events = snapshot.events;

  async function sync() {
    setBusy(true);
    try {
      const next = await api.calendar.sync();
      onChange(next);
      notify('Calendar refreshed', 'success');
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : 'Calendar not refreshed', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="glass-card card-pad" aria-labelledby="calendar-title">
      <div className="card-header">
        <h2 id="calendar-title" className="card-title">
          <CalendarDays size={17} aria-hidden="true" />
          Calendar
        </h2>
        {snapshot.configured ? (
          <button
            type="button"
            className="icon-btn h-8 w-8"
            onClick={sync}
            disabled={busy}
            aria-label="Sync calendar"
            title="Sync calendar"
          >
            {busy ? <Loader2 size={15} className="spin" /> : <RefreshCw size={15} />}
          </button>
        ) : null}
      </div>

      {!snapshot.configured ? (
        <div className="py-2">
          <p className="m-0 text-[13px] leading-relaxed text-[var(--muted)]">
            Connect your Google Calendar with its secret ICS URL. Life reads it read-only,
            without access to your account.
          </p>
          <button type="button" className="btn btn-secondary mt-3" onClick={onOpenSettings}>
            <Settings size={14} aria-hidden="true" />
            Connect calendar
          </button>
        </div>
      ) : (
        <>
          {snapshot.status.lastError ? (
            <p className="mb-2 mt-0 rounded-lg bg-[var(--danger-soft)] px-2.5 py-2 text-[11.5px] text-[var(--danger)]" role="status">
              ⚠️ {snapshot.status.lastError}
            </p>
          ) : null}

          {events.length === 0 ? (
            <p className="m-0 py-3 text-[12.5px] text-[var(--muted)]">
              No upcoming commitments, sir.
            </p>
          ) : (
            <div className="grid gap-1">
              {events.slice(0, 6).map(event => (
                <div
                  key={event.id}
                  className="flex items-start gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-[var(--accent-soft)]"
                >
                  <div className="w-[78px] shrink-0 pt-0.5">
                    {event.allDay ? (
                      <p className="m-0 whitespace-nowrap text-[10.5px] font-semibold text-[var(--muted-strong)]">
                        All day
                      </p>
                    ) : (
                      <p className="m-0 text-[13px] font-semibold tabular-nums">{formatTime(event.start)}</p>
                    )}
                    <p className="m-0 mt-0.5 text-[10.5px] text-[var(--muted)]">{dayLabel(event)}</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="m-0 text-[13px] font-medium leading-snug">{event.title}</p>
                    <p className="m-0 mt-0.5 flex items-center gap-1 text-[10.5px] text-[var(--muted)]">
                      {event.location ? <MapPin size={11} aria-hidden="true" /> : null}
                      <span className="truncate">
                        {event.location ?? event.calendarName ?? 'Calendar'}
                        {event.recurring ? ' · recurring' : ''}
                      </span>
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}

          <p className="mt-2 text-[10.5px] text-[var(--muted)]">
            {events.length > 6 ? `${events.length - 6} more commitments · ` : ''}
            Updated {formatRelative(snapshot.status.lastSyncAt) || 'never'}
          </p>
        </>
      )}
    </section>
  );
}
