import { useEffect, useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, Clock, Pause, Play, RefreshCw, XCircle } from 'lucide-react';
import { useSessionDataSource } from '../../context/SessionDataSourceContext';
import {
  EXIT_ACTIONS, engineHealth, ordersHealth, parseEngineState, pricesHealth,
  type EngineState, type Health,
} from '../../lib/engineState';
import ConfirmDialog from '../ui/ConfirmDialog';

const POLL_MS = 5000;

export type EngineAction = 'cancel_order' | 'pause' | 'resume' | 'exit_urgent' | 'adopt' | 'mark_closed' | 'preflight';

interface Props {
  sessionId: string;
  /** Runs an action as the owner (or admin with the owner's key); undefined = view only. */
  runAction?: (action: EngineAction, body?: Record<string, unknown>) => Promise<void>;
}

interface Ask {
  action: EngineAction;
  body?: Record<string, unknown>;
  title: string;
  description: string;
  label: string;
  tone: 'danger' | 'warning';
}

const CHIP: Record<Health, string> = {
  ok: 'bg-gain-soft text-gain ring-gain/25',
  warn: 'bg-attention-soft text-attention ring-attention/25',
  bad: 'bg-loss-soft text-loss ring-loss/25',
};

function Chip({ health, icon, label, title }: { health: Health; icon: React.ReactNode; label: string; title?: string }) {
  return (
    <span title={title} className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[12px] font-semibold ring-1 ${CHIP[health]}`}>
      {icon}
      {label}
    </span>
  );
}

const sec = (s: number) => (s < 90 ? `${Math.round(s)}s` : `${Math.round(s / 60)}m`);
const btn = 'rounded-md border border-line px-2 py-1 text-[12px] font-semibold text-secondary hover:bg-subtle disabled:opacity-50';
const dangerBtn = 'rounded-md bg-loss-soft px-2 py-1 text-[12px] font-semibold text-loss ring-1 ring-loss/25 hover:brightness-95 disabled:opacity-50';

/**
 * Live session health and the engine's working orders, refreshed every 5 s, with
 * one-click fixes: cancel a stuck order, exit now at a wider price, adopt a
 * broker position the engine does not own, mark one closed at the broker,
 * pause / resume new entries and re-run the pre-live check.
 */
export default function EngineStatePanel({ sessionId, runAction }: Props) {
  const source = useSessionDataSource();
  const [state, setState] = useState<EngineState | null>(null);
  const [error, setError] = useState(false);
  const [ask, setAsk] = useState<Ask | null>(null);
  const [busy, setBusy] = useState(false);
  const [, tick] = useState(0);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await source.getEngineState(sessionId);
        if (!alive) return;
        setState(parseEngineState(res.data));
        setError(false);
      } catch {
        if (alive) setError(true);
      }
    };
    void load();
    const id = setInterval(() => { void load(); tick((n) => n + 1); }, POLL_MS);
    return () => { alive = false; clearInterval(id); };
  }, [sessionId, source]);

  const run = async (a: Ask) => {
    if (!runAction) return;
    setBusy(true);
    try {
      await runAction(a.action, a.body);
    } finally {
      setBusy(false);
      setAsk(null);
    }
  };

  const engine = error ? 'bad' : engineHealth(state);
  const prices = pricesHealth(state);
  const orders = ordersHealth(state);
  const mismatched = state?.positions.filter((p) => p.mismatch) ?? [];
  const canAct = !!runAction && engine !== 'bad';

  return (
    <div className="rounded-xl border border-line bg-surface p-4 shadow-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Chip health={engine} icon={<Activity className="h-3.5 w-3.5" aria-hidden="true" />}
          label={engine === 'ok' ? 'Engine running' : error || !state ? 'Engine not reporting' : `Engine quiet ${sec(Date.now() / 1000 - state.at)}`} />
        <Chip health={prices.health} icon={<Clock className="h-3.5 w-3.5" aria-hidden="true" />}
          label={prices.stale.length ? `No live price: ${prices.stale.join(', ')}` : 'Live prices'}
          title={state ? Object.entries(state.ltpAgeS).map(([s, a]) => `${s}: ${a == null ? 'none' : sec(a)}`).join('\n') : undefined} />
        <Chip health={orders} icon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
          label={`${state?.orders.length ?? 0} working order${state?.orders.length === 1 ? '' : 's'}`} />
        <Chip health={mismatched.length ? 'bad' : 'ok'}
          icon={mismatched.length ? <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" /> : <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
          label={mismatched.length ? `${mismatched.length} position${mismatched.length === 1 ? '' : 's'} differ from your broker` : 'Positions match your broker'} />
        {state?.preflight && (
          <Chip health={state.preflight.ok ? 'ok' : 'bad'} icon={<CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
            label={state.preflight.ok ? 'Pre-live check passed' : 'Pre-live check failed'}
            title={Object.entries(state.preflight.checks || {}).map(([k, v]) => `${k}: ${v.detail}`).join('\n')} />
        )}
        {state?.paused && <Chip health="warn" icon={<Pause className="h-3.5 w-3.5" aria-hidden="true" />} label="New entries paused" />}
        {state?.lastCycle && <span className="text-[12px] text-muted">Last cycle {state.lastCycle.slice(11, 16)}</span>}
        <span className="flex-1" />
        {canAct && (
          <>
            <button type="button" className={btn} disabled={busy}
              onClick={() => setAsk({ action: 'preflight', title: 'Run the pre-live check now?', description: 'Checks your broker login, live prices, the prediction service and the databases.', label: 'Run check', tone: 'warning' })}>
              Run check
            </button>
            {state?.paused ? (
              <button type="button" className={btn} disabled={busy}
                onClick={() => setAsk({ action: 'resume', title: 'Resume new entries?', description: 'The engine may open, flip and add to positions again from the next cycle.', label: 'Resume', tone: 'warning' })}>
                <Play className="mr-1 inline h-3 w-3" aria-hidden="true" />Resume
              </button>
            ) : (
              <button type="button" className={btn} disabled={busy}
                onClick={() => setAsk({ action: 'pause', title: 'Pause new entries?', description: 'No new entries, flips or additions. Open positions are still managed: stop loss, RMS and the 15:00 exit keep working.', label: 'Pause entries', tone: 'warning' })}>
                <Pause className="mr-1 inline h-3 w-3" aria-hidden="true" />Pause entries
              </button>
            )}
          </>
        )}
      </div>

      {state?.exitError && (
        <p className="mt-3 rounded-lg bg-loss-soft px-3 py-2 text-[12px] font-medium text-loss">{state.exitError}</p>
      )}

      {state && state.orders.length > 0 && (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead className="text-left text-muted">
              <tr><th className="py-1 pr-3">Stock</th><th className="pr-3">Order</th><th className="pr-3">Side</th><th className="pr-3 text-right">Qty</th><th className="pr-3 text-right">Filled</th><th className="pr-3 text-right">Waiting</th><th className="pr-3">Try</th><th /></tr>
            </thead>
            <tbody>
              {state.orders.map((o) => {
                const exit = EXIT_ACTIONS.has(o.actionType);
                return (
                  <tr key={o.orderId} className="border-t border-line">
                    <td className="py-1.5 pr-3 font-semibold">{o.symbol}</td>
                    <td className="whitespace-nowrap pr-3 font-mono text-muted" title={o.orderId}>{o.actionType.replace(/_/g, ' ').toLowerCase()}</td>
                    <td className="pr-3">{o.side}</td>
                    <td className="pr-3 text-right font-mono">{o.qty}</td>
                    <td className="pr-3 text-right font-mono">{o.filled}</td>
                    <td className={`pr-3 text-right font-mono ${o.ageS > 90 ? 'text-attention' : ''}`}>{sec(o.ageS)}</td>
                    <td className="pr-3">{o.attempt}{o.cancelSent ? ' · cancelling' : ''}{o.blocked ? ` · ${o.blocked}` : ''}</td>
                    <td className="whitespace-nowrap py-1 text-right">
                      {canAct && exit && (
                        <button type="button" className={`${dangerBtn} mr-1.5`} disabled={busy}
                          onClick={() => setAsk({ action: 'exit_urgent', body: { symbol: o.symbol }, title: `Exit ${o.symbol} now at a wider price?`, description: 'The engine sends the exit further through the market so it fills faster. The fill may be a little worse than the screen price.', label: 'Exit now', tone: 'danger' })}>
                          Exit now
                        </button>
                      )}
                      {canAct && !o.cancelSent && (
                        <button type="button" className={btn} disabled={busy}
                          onClick={() => setAsk({ action: 'cancel_order', body: { order_id: o.orderId }, title: `Cancel this ${o.symbol} order?`, description: exit ? 'This cancels the exit order: the position stays open until another exit fills.' : 'Anything already filled stays and is managed as usual.', label: 'Cancel order', tone: exit ? 'danger' : 'warning' })}>
                          <XCircle className="mr-1 inline h-3 w-3" aria-hidden="true" />Cancel
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {mismatched.length > 0 && (
        <div className="mt-3 space-y-1.5">
          {mismatched.map((p) => (
            <div key={p.symbol} className="flex flex-wrap items-center gap-2 rounded-lg bg-loss-soft px-3 py-2 text-[12px] text-loss">
              <span className="font-semibold">{p.symbol}</span>
              <span>Mintzy holds {p.engineQty}, your broker shows {p.brokerQty}.</span>
              <span className="flex-1" />
              {canAct && p.brokerQty !== 0 && (
                <button type="button" className={dangerBtn} disabled={busy}
                  onClick={() => setAsk({ action: 'adopt', body: { symbol: p.symbol }, title: `Let Mintzy manage ${p.symbol}?`, description: `Mintzy takes the broker's ${p.brokerQty} onto its books, so stop loss, RMS, Exit and the 15:00 exit cover it.`, label: 'Adopt broker qty', tone: 'danger' })}>
                  Adopt broker qty
                </button>
              )}
              {canAct && p.brokerQty === 0 && (
                <button type="button" className={btn} disabled={busy}
                  onClick={() => setAsk({ action: 'mark_closed', body: { symbol: p.symbol }, title: `Did you close ${p.symbol} at your broker?`, description: 'Mintzy drops it from its books and stops alerting. It will not trade it again today.', label: 'Yes, I closed it', tone: 'warning' })}>
                  I closed it at my broker
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog open={!!ask} title={ask?.title ?? ''} description={ask?.description ?? ''}
        confirmLabel={ask?.label ?? 'OK'} tone={ask?.tone ?? 'warning'} busy={busy}
        onConfirm={() => { if (ask) void run(ask); }} onCancel={() => { if (!busy) setAsk(null); }} />
    </div>
  );
}
