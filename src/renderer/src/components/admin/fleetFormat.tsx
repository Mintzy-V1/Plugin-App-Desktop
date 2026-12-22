import { adminErrorCode, type Engine, type EngineStatus } from '../../lib/adminApi';
import { istDateKey } from '../../lib/istClock';
import { pluginErrorMessage } from '../../lib/pluginErrors';
import { StatusPill } from '../ui/StatusPill';
import { formatDateTime } from './adminFormat';

export const ENGINE_STATUS_LABELS: Record<EngineStatus, string> = {
  active: 'Active',
  disabled: 'Disabled',
};

/** "exp104" -> "EXP104": how strategies are named in the team. */
export function strategyLabel(id: string | null | undefined): string {
  return id ? id.toUpperCase() : '—';
}

/** IST calendar day of tomorrow, YYYY-MM-DD (IST has no DST, so +24h is safe). */
export function istTomorrowKey(now = Date.now()): string {
  return istDateKey(now + 24 * 60 * 60 * 1000);
}

/** "9 Dec" for an IST YYYY-MM-DD, with "today" / "tomorrow" when it is one. */
export function formatIstDay(day: string | null | undefined): string {
  if (!day) return '—';
  if (day === istDateKey()) return 'today';
  if (day === istTomorrowKey()) return 'tomorrow';
  const d = new Date(`${day}T00:00:00+05:30`);
  if (Number.isNaN(d.getTime())) return day;
  return d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' });
}

export function shortSha(release: string | null | undefined): string {
  if (!release) return '—';
  return /^[0-9a-f]{8,}$/i.test(release) ? release.slice(0, 7) : release;
}

export type EngineHealth = 'ok' | 'failed' | 'stale' | 'never';

export function engineHealth(engine: Pick<Engine, 'probe' | 'healthy'>): EngineHealth {
  if (!engine.probe) return 'never';
  if (!engine.probe.ok) return 'failed';
  return engine.healthy ? 'ok' : 'stale';
}

export function HealthBadge({ engine, detail = true }: { engine: Engine; detail?: boolean }) {
  const health = engineHealth(engine);
  const pill = {
    ok: <StatusPill tone="ok">OK</StatusPill>,
    failed: <StatusPill tone="problem">Down</StatusPill>,
    stale: <StatusPill tone="attention">Stale</StatusPill>,
    never: <StatusPill tone="neutral">Not probed</StatusPill>,
  }[health];
  if (!detail) return pill;
  return (
    <div className="min-w-0">
      {pill}
      {engine.probe && <p className="mt-1 whitespace-nowrap text-xs text-muted">Checked {formatDateTime(engine.probe.checked_at)}</p>}
      {health === 'failed' && engine.probe?.error && (
        <p className="mt-1 max-w-56 break-words text-xs text-loss" title={engine.probe.error}>{engine.probe.error}</p>
      )}
    </div>
  );
}

/** The strategies an engine can run, as chips; a note when it never reported. */
export function StrategyChips({ strategies }: { strategies: string[] | null }) {
  if (!strategies) return <span className="text-xs text-muted">Not reported</span>;
  if (!strategies.length) return <span className="text-xs text-loss">None</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {strategies.map(s => (
        <span key={s} className="rounded-md bg-subtle px-1.5 py-0.5 font-mono text-[11px] font-semibold text-secondary">{strategyLabel(s)}</span>
      ))}
    </span>
  );
}

/** An account shown by its holder's name, with its key under it; the key alone when it has no name. */
export function AccountName({ accountKey, label, strong = false }: { accountKey: string; label?: string | null; strong?: boolean }) {
  const name = label?.trim();
  if (!name) return <p className={`font-mono text-xs text-ink ${strong ? 'font-semibold' : ''}`}>{accountKey}</p>;
  return (
    <div className="min-w-0">
      <p className={`text-ink ${strong ? 'font-semibold' : ''}`}>{name}</p>
      <p className="mt-0.5 font-mono text-[11px] text-muted">{accountKey}</p>
    </div>
  );
}

/** "Name (key)" in running text, or the key alone. */
export function accountText(accountKey: string, label?: string | null): string {
  const name = label?.trim();
  return name ? `${name} (${accountKey})` : accountKey;
}

export function EngineStatusBadge({ status }: { status: EngineStatus }) {
  return <StatusPill tone={status === 'active' ? 'ok' : 'neutral'}>{ENGINE_STATUS_LABELS[status] ?? status}</StatusPill>;
}

const FLEET_ERRORS: Record<string, string> = {
  validation: 'The gateway rejected the details. Check the fields and try again.',
  account_not_found: 'That account no longer exists. Reload the list.',
  no_engine: 'This account is not set up on an engine VM yet, so it has no strategy to change.',
  engine_not_found: 'This account’s engine VM no longer exists. Reload the list.',
  engine_inactive: 'This account’s engine VM is disabled. Set it to active first.',
  strategy_unverified: 'This account’s engine VM has not reported which strategies it runs yet. It needs a release with /api/engine/info; probe it, then try again.',
  strategy_unsupported: 'This account’s engine VM does not run that strategy. Reload to see what it runs now.',
  session_active: 'This account has a session open today, so the change cannot take effect now. Choose "Next day".',
  market_hours: 'Strategies cannot be changed during market hours (10:30 AM–3:30 PM IST, Monday to Friday). Try again after the close.',
  version_conflict: 'Someone changed this account since you opened it. Reload to see the latest state, then try again.',
};

/** Plain message for a refused engine / broker-account write, from its `details.code`. */
export function fleetErrorMessage(err: unknown, fallback: string): { code: string | null; message: string } {
  const code = adminErrorCode(err);
  const status = (err as { response?: { status?: number } })?.response?.status;
  if (status === 403) return { code, message: 'Only the master key can change the fleet.' };
  if (code && FLEET_ERRORS[code]) {
    // A validation error names the field; keep the gateway's own text for it.
    if (code === 'validation') {
      const raw = (err as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
      return { code, message: typeof raw === 'string' && raw.trim() ? raw.trim() : FLEET_ERRORS.validation };
    }
    return { code, message: FLEET_ERRORS[code] };
  }
  return { code, message: pluginErrorMessage(err, fallback) };
}
