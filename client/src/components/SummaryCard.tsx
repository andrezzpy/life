import { useState } from 'react';
import { Eye, Loader2, Send, Sunrise } from 'lucide-react';
import { api, ApiError } from '../api';
import type { SummaryStatus } from '../types';
import { formatShortDate, formatTime, formatWeekday } from '../lib/format';
import { Modal } from './Modal';
import { useToast } from './Toast';

interface SummaryCardProps {
  status: SummaryStatus;
  onRefresh: () => Promise<void> | void;
}

interface LastResult {
  sentAt?: string;
  telegram?: { configured?: boolean; ok?: boolean; error?: string };
}

function parseLastResult(raw: string | null): LastResult | null {
  if (!raw) return null;
  try {
    return JSON.parse(raw) as LastResult;
  } catch {
    return null;
  }
}

export function SummaryCard({ status, onRefresh }: SummaryCardProps) {
  const { notify } = useToast();
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const last = parseLastResult(status.lastResult);

  async function sendNow() {
    setBusy(true);
    try {
      const delivery = await api.summary.send();
      const failed = !delivery.telegram.ok;
      notify(failed ? 'Briefing not sent to Telegram' : 'Briefing sent', failed ? 'error' : 'success');
      await onRefresh();
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : 'Delivery failed', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function openPreview() {
    setPreviewBusy(true);
    try {
      const response = await api.summary.get();
      setPreview(response.preview);
    } catch (caught) {
      notify(caught instanceof ApiError ? caught.message : 'Preview unavailable', 'error');
    } finally {
      setPreviewBusy(false);
    }
  }

  const nextDate = new Date(status.nextAt);
  return (
    <section className="glass-card card-pad" aria-labelledby="summary-title">
      <div className="card-header">
        <h2 id="summary-title" className="card-title">
          <Sunrise size={17} aria-hidden="true" />
          Briefing
        </h2>
        <div className="flex items-center gap-1">
          <button
            type="button"
            className="icon-btn h-8 w-8"
            onClick={openPreview}
            disabled={previewBusy}
            aria-label="Preview briefing"
            title="Preview"
          >
            {previewBusy ? <Loader2 size={15} className="spin" /> : <Eye size={15} />}
          </button>
          <button
            type="button"
            className="icon-btn h-8 w-8"
            onClick={sendNow}
            disabled={busy || !status.telegramConfigured}
            aria-label="Send briefing now"
            title="Send now"
          >
            {busy ? <Loader2 size={15} className="spin" /> : <Send size={15} />}
          </button>
        </div>
      </div>

      <p className="m-0 text-[13px] leading-relaxed text-[var(--text-soft)]">
        {status.enabled
          ? <>Next delivery <strong>{formatWeekday(nextDate)}</strong> at <strong>{formatTime(nextDate)}</strong>.</>
          : 'Automatic briefing off.'}
      </p>

      <div className="mt-3 flex flex-wrap gap-1.5">
        <span className={`pill ${status.telegramConfigured ? 'pill-success' : 'pill-neutral'}`}>
          Telegram {status.telegramConfigured ? 'ready' : 'not connected'}
        </span>
      </div>

      {last ? (
        <div className="mt-3 rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] px-3 py-2.5">
          <p className="m-0 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--muted)]">Last delivery</p>
          <p className="m-0 mt-0.5 text-[12.5px]">
            {last.sentAt ? `${formatShortDate(last.sentAt)} · ${formatTime(last.sentAt)}` : '—'}
          </p>
          {last.telegram?.error ? <p className="m-0 mt-1 text-[11.5px] text-[var(--danger)]">{last.telegram.error}</p> : null}
        </div>
      ) : (
        <p className="mt-3 text-[11.5px] text-[var(--muted)]">
          {status.lastSentDate ? `Last recorded delivery: ${status.lastSentDate}` : 'No briefing sent yet.'}
        </p>
      )}

      {!status.telegramConfigured ? (
        <p className="mt-3 text-[11.5px] text-[var(--muted)]">
          Connect Telegram in settings to receive the briefing.
        </p>
      ) : null}

      {preview !== null ? (
        <Modal title="Briefing preview" description="The text that will be sent to Telegram." onClose={() => setPreview(null)} wide>
          <pre className="m-0 max-h-[60vh] overflow-auto whitespace-pre-wrap rounded-xl bg-[var(--bg)] p-4 font-sans text-[12.5px] leading-relaxed">
            {preview}
          </pre>
        </Modal>
      ) : null}
    </section>
  );
}
