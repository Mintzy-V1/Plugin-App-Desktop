import { useRef, useState } from 'react';
import { AlertTriangle, ArrowRight, RefreshCw } from 'lucide-react';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import { adminApi, type BrokerAccount, type StrategyEffective } from '../../lib/adminApi';
import { Spinner, inputClass } from './adminFormat';
import { fleetErrorMessage, formatIstDay, istTomorrowKey, strategyLabel } from './fleetFormat';

const REASON_MIN = 3;
const REASON_MAX = 500;

/**
 * Confirm a strategy change picked from an account's dropdown (master only): when
 * it takes effect and why. The account stays on its engine VM. Sends the `version`
 * the page loaded; a conflict offers a reload.
 */
export default function StrategyDialog({ account, strategy, onDone, onCancel, onReload }: {
  account: BrokerAccount;
  /** The strategy picked in the dropdown. */
  strategy: string;
  onDone: (message: string) => void;
  onCancel: () => void;
  onReload: () => Promise<void>;
}) {
  const sessionOpen = !!account.active_session;
  const [effective, setEffective] = useState<StrategyEffective>(
    sessionOpen || (strategy === account.strategy && !account.pending) ? 'next_day' : 'now');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [error, setError] = useState<{ code: string | null; message: string } | null>(null);

  const formRef = useRef<HTMLFormElement>(null);
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  useDialogFocus(true, formRef, reasonRef, onCancel, !busy);

  const name = account.label?.trim() || account.account_key;
  const current = account.strategy;
  // "now" back to the current strategy only makes sense to drop a scheduled change.
  const sameAsNow = strategy === current;
  const sameAsScheduled = strategy === (account.pending?.strategy ?? current);
  const nowAllowed = !sessionOpen && !(sameAsNow && !account.pending);
  const nextDayAllowed = !sameAsScheduled;
  const reasonLength = reason.trim().length;
  const reasonValid = reasonLength >= REASON_MIN && reasonLength <= REASON_MAX;
  const effectiveValid = effective === 'now' ? nowAllowed : nextDayAllowed;
  const canSubmit = reasonValid && effectiveValid && !busy && !reloading;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      const res = await adminApi.setBrokerAccountStrategy(account.account_key, {
        strategy, effective, reason: reason.trim(), version: account.version,
      });
      onDone(res.data.applied === 'scheduled'
        ? `${name} runs ${strategyLabel(strategy)} from ${formatIstDay(res.data.effective_from)}`
        : `${name} runs ${strategyLabel(strategy)} from its next login`);
    } catch (err) {
      setError(fleetErrorMessage(err, 'Could not save the change. Please try again.'));
      setBusy(false);
    }
  };

  const reload = async () => {
    setReloading(true);
    try {
      await onReload();
      setError(null);
    } catch {
      setError({ code: null, message: 'Could not reload. Check the connection and try again.' });
    }
    setReloading(false);
  };

  const option = (value: StrategyEffective, title: string, help: string, allowed: boolean) => (
    <label className={`flex items-start gap-3 rounded-lg border px-3 py-2.5 ${!allowed ? 'cursor-not-allowed border-line opacity-60' : effective === value ? 'cursor-pointer border-gain bg-gain-soft' : 'cursor-pointer border-line hover:bg-subtle'}`}>
      <input type="radio" name="strategy-effective" value={value} checked={effective === value} disabled={!allowed || busy}
        onChange={() => setEffective(value)} className="mt-1 accent-brand" />
      <span>
        <span className="font-semibold text-ink">{title}</span>
        <span className="mt-0.5 block text-[12px] text-muted">{help}</span>
      </span>
    </label>
  );

  return (
    <div className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4 backdrop-blur-sm"
      onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onCancel(); }}>
      <form ref={formRef} role="dialog" aria-modal="true" aria-labelledby="strategy-title" onSubmit={submit}
        className="animate-scale-in flex max-h-full w-full max-w-lg flex-col rounded-xl border border-line bg-surface shadow-xl">
        <div className="shrink-0 border-b border-line px-5 py-4">
          <h3 id="strategy-title" className="text-[15px] font-semibold text-ink">Change strategy</h3>
          <p className="mt-0.5 text-[12px] text-muted">
            {account.label && <span className="font-semibold text-ink">{account.label} · </span>}
            <span className="font-mono">{account.account_key}</span>
            {account.engine && <> · on {account.engine.name}</>}
          </p>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <div className="flex items-center gap-3 rounded-lg border border-line bg-subtle px-3 py-3">
            <span className="font-mono text-[13px] font-semibold text-secondary">{strategyLabel(current)}</span>
            <ArrowRight className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />
            <span className="font-mono text-[13px] font-semibold text-ink">{strategyLabel(strategy)}</span>
            <span className="ml-auto text-[11px] text-muted">Same VM, same static IP</span>
          </div>

          <div>
            <p className="text-[13px] font-semibold text-ink">Takes effect</p>
            <div className="mt-2 grid gap-1.5 sm:grid-cols-2" role="radiogroup" aria-label="Takes effect">
              {option('now', 'Now',
                sessionOpen ? 'Not while a session is open today: a running session keeps its strategy.'
                  : sameAsNow ? `Already runs ${strategyLabel(current)} today.` : 'From the account’s next broker login.',
                nowAllowed)}
              {option('next_day', 'Next day',
                !nextDayAllowed ? `Already runs ${strategyLabel(strategy)} from tomorrow.`
                  : `From ${formatIstDay(istTomorrowKey())} (IST).${account.pending ? ' Replaces the change already scheduled.' : ''}`,
                nextDayAllowed)}
            </div>
            {sessionOpen && account.active_session && (
              <p className="mt-2 flex items-start gap-1.5 text-[12px] text-attention">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Session open today ({account.active_session.status}); the change applies from the next day.
              </p>
            )}
          </div>

          <div>
            <label htmlFor="strategy-reason" className="text-[13px] font-semibold text-ink">Reason</label>
            <textarea ref={reasonRef} id="strategy-reason" value={reason} disabled={busy} onChange={(e) => setReason(e.target.value)}
              maxLength={REASON_MAX} rows={2} placeholder="Why this account changes strategy (kept in its history and the audit log)"
              className={`${inputClass} mt-2 w-full resize-y`} />
            <p className={`mt-1 text-right text-[11px] ${reasonLength > 0 && !reasonValid ? 'text-loss' : 'text-muted'}`}>
              {reasonLength < REASON_MIN ? `At least ${REASON_MIN} characters` : `${reasonLength}/${REASON_MAX}`}
            </p>
          </div>

          {error && (
            <div role="alert" className="rounded-lg border border-loss/25 bg-loss-soft px-3 py-2.5 text-[12px] text-loss">
              <p>{error.message}</p>
              {(error.code === 'version_conflict' || error.code === 'strategy_unsupported') && (
                <button type="button" onClick={reload} disabled={reloading}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-loss/25 bg-surface px-2.5 py-1 text-[12px] font-semibold text-loss hover:bg-loss-soft disabled:opacity-60">
                  {reloading ? <Spinner className="h-3 w-3" /> : <RefreshCw className="h-3 w-3" aria-hidden="true" />} Reload account
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex shrink-0 gap-2.5 border-t border-line px-5 py-4">
          <button type="button" onClick={onCancel} disabled={busy}
            className="flex-1 rounded-lg border border-line px-3 py-2 text-sm font-semibold text-secondary hover:bg-subtle disabled:opacity-50">Cancel</button>
          <button type="submit" disabled={!canSubmit}
            className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-on-primary disabled:opacity-50">
            {busy && <Spinner className="h-4 w-4" />}
            {busy ? 'Saving…' : effective === 'now' ? `Switch to ${strategyLabel(strategy)}` : `Schedule ${strategyLabel(strategy)}`}
          </button>
        </div>
      </form>
    </div>
  );
}
