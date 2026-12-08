import { useMemo, useRef, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import {
  adminApi, type AssignmentEffective, type BrokerAccount, type Engine, type PutBrokerAccountBody,
} from '../../lib/adminApi';
import { brokerFromName } from '../../lib/brokers';
import { Spinner, brokerLabel, inputClass } from './adminFormat';
import {
  ENGINE_STATUS_LABELS, HealthBadge, VerificationBadge, engineHealth, engineVerification, fleetErrorMessage, formatIstDay, istTomorrowKey,
} from './fleetFormat';

const UNASSIGN = '__unassign__';
const REASON_MIN = 3;
const REASON_MAX = 500;

/** Same broker, tolerating the gateway's spelling variants ("angle_one" / "angel one"). */
export function sameBroker(a: string | null | undefined, b: string | null | undefined): boolean {
  const ka = brokerFromName(a);
  const kb = brokerFromName(b);
  return ka !== 'unsupported' && ka === kb ? true : String(a ?? '') === String(b ?? '');
}

interface EngineChoice {
  engine: Engine;
  disabled: boolean;
  /** Why it is disabled, or what to know before picking it. */
  note: string | null;
  tone: 'muted' | 'attention' | 'ok';
}

/**
 * Whether `engine` can take the account, mirroring the gateway's refusals so the
 * master sees why before sending. The gateway still decides.
 */
function engineChoice(engine: Engine, accountKey: string, currentEngineKey: string | null, effective: AssignmentEffective, accounts: Map<string, BrokerAccount>): EngineChoice {
  const tomorrow = istTomorrowKey();
  const off = (note: string): EngineChoice => ({ engine, disabled: true, note, tone: 'muted' });

  if (engine.key === currentEngineKey) return off('Current engine');
  if (engine.status !== 'active') return off(`${ENGINE_STATUS_LABELS[engine.status] ?? engine.status}: not taking accounts`);
  if (engineVerification(engine) === 'mismatch') return off(`Reports ${engine.probe?.strategy}, registered for ${engine.strategy}`);
  const health = engineHealth(engine);
  if (health === 'never') return off('Not probed yet: probe it first');
  if (health === 'failed') return off('Last probe failed');
  if (health === 'stale') return off('Last probe older than 5 minutes: probe it first');

  const occupant = engine.occupant && engine.occupant.account_key !== accountKey ? engine.occupant : null;
  if (occupant) {
    const who = occupant.label || occupant.account_key;
    const pending = accounts.get(occupant.account_key)?.pending;
    const leaving = !!pending && pending.engine_key !== engine.key && pending.effective_from <= tomorrow;
    if (leaving && effective === 'next_day') {
      return { engine, disabled: false, note: `${who} moves off it ${formatIstDay(pending.effective_from)}`, tone: 'attention' };
    }
    if (leaving) return off(`Occupied by ${who} until ${formatIstDay(pending.effective_from)}: choose "Next day"`);
    return off(`Occupied by ${who}`);
  }
  if (engine.incoming && engine.incoming.account_key !== accountKey) {
    return off(`Reserved for ${engine.incoming.label || accounts.get(engine.incoming.account_key)?.label || engine.incoming.account_key} from ${formatIstDay(engine.incoming.effective_from)}`);
  }
  if (engineVerification(engine) === 'unverified') {
    return { engine, disabled: false, note: 'Free · strategy not reported (old release)', tone: 'attention' };
  }
  return { engine, disabled: false, note: 'Free', tone: 'ok' };
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-line pt-4 first:border-t-0 first:pt-0">
      <h4 className="flex items-center gap-2 text-[13px] font-semibold text-ink">
        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-subtle text-[11px] text-secondary">{n}</span>
        {title}
      </h4>
      <div className="mt-2.5">{children}</div>
    </section>
  );
}

/**
 * Change a broker account's engine (master only). One dialog: pick
 * the engine (or unassign), when it takes effect, a reason, then type the
 * account key to confirm. Sends the `version` the page loaded; a conflict offers
 * a reload, after which the dialog shows the fresh account.
 */
export default function AssignmentDialog({ account, accounts, engines, onDone, onCancel, onReload }: {
  account: BrokerAccount;
  accounts: BrokerAccount[];
  engines: Engine[];
  onDone: (message: string) => void;
  onCancel: () => void;
  onReload: () => Promise<void>;
}) {
  const [selected, setSelected] = useState<string>('');
  const [effective, setEffective] = useState<AssignmentEffective>(account.active_session ? 'next_day' : 'now');
  const [reason, setReason] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const [busy, setBusy] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [error, setError] = useState<{ code: string | null; message: string } | null>(null);

  const formRef = useRef<HTMLFormElement>(null);
  const engineListRef = useRef<HTMLDivElement>(null);
  useDialogFocus(true, formRef, engineListRef, onCancel, !busy);

  const accountKey = account.account_key;
  const accountBroker = account.broker;
  const sessionOpen = !!account.active_session;
  const nowBlocked = sessionOpen;
  const currentEngineKey = account.engine?.key ?? null;

  const accountsByKey = useMemo(() => new Map(accounts.map(a => [a.account_key, a])), [accounts]);
  const choices = useMemo(() => {
    if (!accountBroker) return [];
    return engines
      .filter(e => sameBroker(e.broker, accountBroker))
      .map(e => engineChoice(e, accountKey, currentEngineKey, effective, accountsByKey))
      .sort((a, b) => Number(a.disabled) - Number(b.disabled) || a.engine.name.localeCompare(b.engine.name));
  }, [engines, accountBroker, accountKey, currentEngineKey, effective, accountsByKey]);

  const selectedChoice = choices.find(c => c.engine.key === selected) ?? null;
  const canUnassign = !!account.engine || !!account.pending;
  const engineValid = selected === UNASSIGN ? canUnassign : !!selectedChoice && !selectedChoice.disabled;
  const reasonLength = reason.trim().length;
  const reasonValid = reasonLength >= REASON_MIN && reasonLength <= REASON_MAX;
  const confirmed = confirmText.trim() === accountKey;
  const effectiveValid = effective === 'next_day' || !nowBlocked;
  const canSubmit = engineValid && reasonValid && effectiveValid && confirmed && !busy && !reloading;

  const targetName = selected === UNASSIGN ? null : selectedChoice?.engine.name ?? selected;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    const body: PutBrokerAccountBody = {
      engine_key: selected === UNASSIGN ? null : selected,
      effective,
      reason: reason.trim(),
      version: account.version,
    };
    try {
      const res = await adminApi.putBrokerAccount(accountKey, body);
      const what = targetName ? `runs on ${targetName}` : 'is unassigned';
      onDone(res.data.applied === 'scheduled'
        ? `${accountKey} ${targetName ? `moves to ${targetName}` : 'will be unassigned'} from ${formatIstDay(res.data.effective_from)}`
        : `${accountKey} now ${what} from its next login`);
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
      setConfirmText('');
    } catch {
      setError({ code: null, message: 'Could not reload. Check the connection and try again.' });
    }
    setReloading(false);
  };

  return (
    <div className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4 backdrop-blur-sm"
      onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onCancel(); }}>
      <form ref={formRef} role="dialog" aria-modal="true" aria-labelledby="assignment-title" onSubmit={submit}
        className="animate-scale-in flex max-h-full w-full max-w-xl flex-col rounded-xl border border-line bg-surface shadow-xl">
        <div className="shrink-0 border-b border-line px-5 py-4">
          <h3 id="assignment-title" className="text-[15px] font-semibold text-ink">Change engine</h3>
          <p className="mt-0.5 text-[12px] text-muted">
            {account.label && <span className="font-semibold text-ink">{account.label} · </span>}
            <span className="font-mono">{account.account_key}</span>
            {' '}· now on {account.engine ? `${account.engine.name} (${account.engine.strategy})` : 'no engine'}
          </p>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          <Step n={1} title="Engine">
            {!accountBroker && <p className="text-[12px] text-muted">Choose the broker first.</p>}
            {accountBroker && choices.length === 0 && (
              <p className="text-[12px] text-muted">No engine is registered for {brokerLabel(accountBroker)}.</p>
            )}
            <div ref={engineListRef} tabIndex={-1} role="radiogroup" aria-label="Engine" className="space-y-1.5 outline-none">
              {choices.map(({ engine, disabled, note, tone }) => {
                const isSelected = selected === engine.key;
                return (
                  <label key={engine.key}
                    className={`flex items-start gap-3 rounded-lg border px-3 py-2.5 ${disabled ? 'cursor-not-allowed border-line opacity-60' : isSelected ? 'cursor-pointer border-gain bg-gain-soft' : 'cursor-pointer border-line hover:bg-subtle'}`}>
                    <input type="radio" name="assign-engine" value={engine.key} checked={isSelected} disabled={disabled || busy}
                      onChange={() => setSelected(engine.key)} className="mt-1 accent-brand" />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="font-semibold text-ink">{engine.name}</span>
                        <span className="font-mono text-[11px] text-muted">{engine.key}</span>
                      </span>
                      <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] text-secondary">
                        <span className="font-mono">{engine.strategy}</span>
                        <VerificationBadge engine={engine} />
                        <HealthBadge engine={engine} detail={false} />
                      </span>
                      {note && <span className={`mt-1 block text-[12px] ${tone === 'ok' ? 'text-gain' : tone === 'attention' ? 'text-attention' : 'text-muted'}`}>{note}</span>}
                    </span>
                  </label>
                );
              })}
              {choices.some(c => c.disabled && c.engine.occupant && c.engine.occupant.account_key !== accountKey) && (
                <p className="px-1 text-[11px] text-muted">
                  One account per engine. To swap two accounts, schedule the other account’s move off its engine for the next day first; its engine then becomes available here under “Next day”.
                </p>
              )}
              {accountBroker && canUnassign && (
                <label className={`flex items-start gap-3 rounded-lg border px-3 py-2.5 ${selected === UNASSIGN ? 'cursor-pointer border-loss/40 bg-loss-soft' : 'cursor-pointer border-line hover:bg-subtle'}`}>
                  <input type="radio" name="assign-engine" value={UNASSIGN} checked={selected === UNASSIGN} disabled={busy}
                    onChange={() => setSelected(UNASSIGN)} className="mt-1 accent-brand" />
                  <span className="min-w-0 flex-1">
                    <span className="font-semibold text-ink">Unassign</span>
                    <span className="mt-1 block text-[12px] text-muted">
                      No engine. Once the gateway routes from the database only, this account cannot log in.
                    </span>
                  </span>
                </label>
              )}
            </div>
          </Step>

          <Step n={2} title="Takes effect">
            <div className="grid gap-1.5 sm:grid-cols-2" role="radiogroup" aria-label="Takes effect">
              <label className={`flex items-start gap-3 rounded-lg border px-3 py-2.5 ${nowBlocked ? 'cursor-not-allowed border-line opacity-60' : effective === 'now' ? 'cursor-pointer border-gain bg-gain-soft' : 'cursor-pointer border-line hover:bg-subtle'}`}>
                <input type="radio" name="assign-effective" value="now" checked={effective === 'now'} disabled={nowBlocked || busy}
                  onChange={() => setEffective('now')} className="mt-1 accent-brand" />
                <span>
                  <span className="font-semibold text-ink">Now</span>
                  <span className="mt-0.5 block text-[12px] text-muted">
                    {nowBlocked ? 'Not while the account has a session open today: a running session never moves.' : 'From the account’s next broker login.'}
                  </span>
                </span>
              </label>
              <label className={`flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 ${effective === 'next_day' ? 'border-gain bg-gain-soft' : 'border-line hover:bg-subtle'}`}>
                <input type="radio" name="assign-effective" value="next_day" checked={effective === 'next_day'} disabled={busy}
                  onChange={() => setEffective('next_day')} className="mt-1 accent-brand" />
                <span>
                  <span className="font-semibold text-ink">Next day</span>
                  <span className="mt-0.5 block text-[12px] text-muted">
                    From {formatIstDay(istTomorrowKey())} (IST).{account.pending ? ' Replaces the change already scheduled.' : ''}
                  </span>
                </span>
              </label>
            </div>
            {sessionOpen && account.active_session && (
              <p className="mt-2 flex items-start gap-1.5 text-[12px] text-attention">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Session open today ({account.active_session.status}); the change applies from the next day.
              </p>
            )}
          </Step>

          <Step n={3} title="Reason">
            <label htmlFor="assign-reason" className="sr-only">Reason</label>
            <textarea id="assign-reason" value={reason} disabled={busy} onChange={(e) => setReason(e.target.value)}
              maxLength={REASON_MAX} rows={2} placeholder="Why this account moves (kept in its history and the audit log)"
              className={`${inputClass} w-full resize-y`} />
            <p className={`mt-1 text-right text-[11px] ${reasonLength > 0 && !reasonValid ? 'text-loss' : 'text-muted'}`}>
              {reasonLength < REASON_MIN ? `At least ${REASON_MIN} characters` : `${reasonLength}/${REASON_MAX}`}
            </p>
          </Step>

          <Step n={4} title="Confirm">
            <label htmlFor="assign-confirm" className="block text-[12px] text-secondary">
              Type <span className="select-all font-mono font-semibold text-ink">{accountKey}</span> to confirm.
            </label>
            <input id="assign-confirm" value={confirmText} disabled={busy} onChange={(e) => setConfirmText(e.target.value)}
              autoComplete="off" spellCheck={false} className={`${inputClass} mt-1 w-full font-mono`} />
          </Step>

          {error && (
            <div role="alert" className="rounded-lg border border-loss/25 bg-loss-soft px-3 py-2.5 text-[12px] text-loss">
              <p>{error.message}</p>
              {error.code === 'version_conflict' && (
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
            {busy ? 'Saving…' : effective === 'now' ? 'Change now' : 'Schedule change'}
          </button>
        </div>
      </form>
    </div>
  );
}
