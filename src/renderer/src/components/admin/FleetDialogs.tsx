import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import { adminApi, type BrokerAccount, type BrokerAccountHistoryRow } from '../../lib/adminApi';
import { EmptyState, LoadError, Spinner, formatDateTime, inputClass, secondaryButtonClass } from './adminFormat';
import { accountText, fleetErrorMessage, formatIstDay, strategyLabel } from './fleetFormat';

/** Dialog chrome shared by the Fleet page's small forms. */
function DialogShell({ titleId, busy, onCancel, initialFocus, onSubmit, children, maxWidth = 'max-w-md' }: {
  titleId: string;
  busy: boolean;
  onCancel: () => void;
  initialFocus: React.RefObject<HTMLElement | null>;
  onSubmit: (e: React.FormEvent) => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  useDialogFocus(true, formRef, initialFocus, onCancel, !busy);
  return (
    <div className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4 backdrop-blur-sm"
      onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onCancel(); }}>
      <form ref={formRef} role="dialog" aria-modal="true" aria-labelledby={titleId} onSubmit={onSubmit}
        className={`animate-scale-in max-h-full w-full ${maxWidth} overflow-y-auto rounded-xl border border-line bg-surface p-5 shadow-xl`}>
        {children}
      </form>
    </div>
  );
}

function DialogButtons({ busy, canSubmit, label, busyLabel, onCancel, tone = 'primary' }: {
  busy: boolean; canSubmit: boolean; label: string; busyLabel: string; onCancel: () => void; tone?: 'primary' | 'danger';
}) {
  return (
    <div className="mt-5 flex gap-2.5">
      <button type="button" onClick={onCancel} disabled={busy}
        className="flex-1 rounded-lg border border-line px-3 py-2 text-sm font-semibold text-secondary hover:bg-subtle disabled:opacity-50">Cancel</button>
      <button type="submit" disabled={busy || !canSubmit}
        className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold disabled:opacity-50 ${tone === 'danger' ? 'bg-loss-soft text-loss hover:brightness-95' : 'bg-primary text-on-primary'}`}>
        {busy && <Spinner className="h-4 w-4" />}
        {busy ? busyLabel : label}
      </button>
    </div>
  );
}

/** Name a broker account after the person it belongs to (master only); nothing else changes. */
export function RenameAccountDialog({ account, onDone, onCancel, onReload }: {
  account: BrokerAccount;
  onDone: (account: BrokerAccount) => void;
  onCancel: () => void;
  onReload: () => Promise<void>;
}) {
  const [name, setName] = useState(account.label ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ code: string | null; message: string } | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const trimmed = name.trim();
  const canSubmit = trimmed !== (account.label ?? '').trim() && trimmed.length <= 120;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await adminApi.renameBrokerAccount(account.account_key, { label: trimmed, version: account.version });
      onDone(res.data.account);
    } catch (err) {
      setError(fleetErrorMessage(err, 'Could not rename the account. Please try again.'));
      setBusy(false);
    }
  };

  const reload = async () => {
    setBusy(true);
    try { await onReload(); setError(null); } catch { /* the error stays on screen */ }
    setBusy(false);
  };

  return (
    <DialogShell titleId="rename-account-title" busy={busy} onCancel={onCancel} initialFocus={nameRef} onSubmit={submit}>
      <h3 id="rename-account-title" className="text-[15px] font-semibold text-ink">{account.label ? 'Rename account' : 'Name this account'}</h3>
      <p className="mt-1 font-mono text-[12px] text-muted">{account.account_key}</p>
      <label htmlFor="rename-account-name" className="mt-4 block text-[11px] font-medium text-muted">Account holder’s name</label>
      <input ref={nameRef} id="rename-account-name" value={name} disabled={busy} onChange={(e) => setName(e.target.value)}
        maxLength={120} autoComplete="off" placeholder="e.g. Aarav Sharma" className={`${inputClass} mt-1 w-full`} />
      <p className="mt-1 text-[11px] text-muted">Only how the account is shown here. Its engine and strategy do not change.</p>
      {error && (
        <div role="alert" className="mt-2 text-[12px] text-loss">
          <p>{error.message}</p>
          {error.code === 'version_conflict' && (
            <button type="button" onClick={reload} disabled={busy} className="mt-1.5 inline-flex items-center gap-1.5 font-semibold underline">
              <RefreshCw className="h-3 w-3" aria-hidden="true" /> Reload account
            </button>
          )}
        </div>
      )}
      <DialogButtons busy={busy} canSubmit={canSubmit} label="Save name" busyLabel="Saving…" onCancel={onCancel} />
    </DialogShell>
  );
}

/** Cancel an account's scheduled strategy change (master only); needs a reason and the version read. */
export function CancelPendingDialog({ account, onDone, onCancel, onReload }: {
  account: BrokerAccount;
  onDone: (account: BrokerAccount) => void;
  onCancel: () => void;
  onReload: () => Promise<void>;
}) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ code: string | null; message: string } | null>(null);
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const pending = account.pending;
  const len = reason.trim().length;
  const canSubmit = len >= 3 && len <= 500;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await adminApi.cancelPendingBrokerAccount(account.account_key, { reason: reason.trim(), version: account.version });
      onDone(res.data.account);
    } catch (err) {
      setError(fleetErrorMessage(err, 'Could not cancel the change. Please try again.'));
      setBusy(false);
    }
  };

  const reload = async () => {
    setBusy(true);
    try { await onReload(); setError(null); } catch { /* the error stays on screen */ }
    setBusy(false);
  };

  return (
    <DialogShell titleId="cancel-pending-title" busy={busy} onCancel={onCancel} initialFocus={reasonRef} onSubmit={submit}>
      <h3 id="cancel-pending-title" className="text-[15px] font-semibold text-ink">Cancel scheduled change?</h3>
      <p className="mt-1.5 text-sm leading-relaxed text-muted">
        {pending
          ? <><span className="text-ink">{accountText(account.account_key, account.label)}</span> keeps running {strategyLabel(account.strategy)} instead of switching to {strategyLabel(pending.strategy)} from {formatIstDay(pending.effective_from)}.</>
          : 'This account has no scheduled change any more.'}
      </p>
      <label htmlFor="cancel-pending-reason" className="mt-4 block text-[11px] font-medium text-muted">Reason</label>
      <textarea ref={reasonRef} id="cancel-pending-reason" value={reason} disabled={busy} onChange={(e) => setReason(e.target.value)}
        maxLength={500} rows={2} placeholder="Why the change is called off" className={`${inputClass} mt-1 w-full resize-y`} />
      {error && (
        <div role="alert" className="mt-2 text-[12px] text-loss">
          <p>{error.message}</p>
          {error.code === 'version_conflict' && (
            <button type="button" onClick={reload} disabled={busy} className="mt-1.5 inline-flex items-center gap-1.5 font-semibold underline">
              <RefreshCw className="h-3 w-3" aria-hidden="true" /> Reload account
            </button>
          )}
        </div>
      )}
      <DialogButtons busy={busy} canSubmit={canSubmit && !!pending} label="Cancel change" busyLabel="Cancelling…" onCancel={onCancel} tone="danger" />
    </DialogShell>
  );
}

const HISTORY_ACTIONS: Record<string, string> = {
  create: 'Set up',
  strategy: 'Strategy changed',
  schedule: 'Strategy change scheduled',
  apply: 'Scheduled change applied',
  cancel: 'Scheduled change cancelled',
  label: 'Name changed',
};

/** Side panel with one account's strategy history, newest first. */
export function AccountHistoryDrawer({ account, onClose }: {
  account: BrokerAccount;
  onClose: () => void;
}) {
  const [rows, setRows] = useState<BrokerAccountHistoryRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, panelRef, closeRef, onClose);

  const load = useCallback(() => {
    setFailed(false);
    adminApi.getBrokerAccountHistory(account.account_key)
      .then((res) => setRows([...res.data.history].sort((a, b) => String(b.at ?? '').localeCompare(String(a.at ?? '')))))
      .catch(() => setFailed(true));
  }, [account.account_key]);
  useEffect(() => { load(); }, [load]);

  return (
    <div className="animate-fade-in fixed inset-0 z-50 flex justify-end bg-overlay backdrop-blur-sm"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={panelRef} role="dialog" aria-modal="true" aria-labelledby="history-title"
        className="flex h-full w-full max-w-md flex-col border-l border-line bg-surface shadow-xl">
        <div className="flex shrink-0 items-start gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0 flex-1">
            <h3 id="history-title" className="text-[15px] font-semibold text-ink">Strategy history</h3>
            {account.label && <p className="mt-0.5 truncate text-[13px] text-ink">{account.label}</p>}
            <p className="mt-0.5 truncate font-mono text-[12px] text-muted" title={account.account_key}>{account.account_key}</p>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close history"
            className="rounded-md p-1.5 text-muted hover:bg-subtle hover:text-ink focus-visible:ring-2 focus-visible:ring-brand">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {!rows && !failed && <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted"><Spinner /> Loading history…</div>}
          {!rows && failed && <LoadError title="Could not load the history" onRetry={load} />}
          {rows && rows.length === 0 && <EmptyState title="No history yet" />}
          {rows && rows.length > 0 && (
            <ol className="space-y-3">
              {rows.map((row, i) => (
                <li key={`${row.at}:${i}`} className="rounded-lg border border-line px-3 py-2.5">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                    <p className="text-[13px] font-semibold text-ink">{HISTORY_ACTIONS[row.action] ?? row.action}</p>
                    <p className="text-[11px] text-muted">{formatDateTime(row.at)}</p>
                  </div>
                  {row.to_strategy && (
                    <p className="mt-1 font-mono text-[12px] text-secondary">
                      {row.from_strategy ? `${strategyLabel(row.from_strategy)} → ` : ''}{strategyLabel(row.to_strategy)}
                      <span className="font-sans">
                        {row.action === 'create' && row.engine_key ? ` on ${row.engine_key}` : ''}
                        {row.effective_from ? ` · from ${formatIstDay(row.effective_from)}` : ''}
                      </span>
                    </p>
                  )}
                  {row.reason && <p className="mt-1 break-words text-[12px] text-muted">“{row.reason}”</p>}
                  {row.actor && <p className="mt-1 text-[11px] text-muted">by {row.actor.adminName || row.actor.role}</p>}
                </li>
              ))}
            </ol>
          )}
        </div>
        <div className="shrink-0 border-t border-line px-5 py-3">
          <button type="button" onClick={load} className={secondaryButtonClass}><RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Refresh</button>
        </div>
      </div>
    </div>
  );
}
