import { adminErrorCode, type Engine, type EngineStatus } from '../../lib/adminApi';
import { istDateKey } from '../../lib/istClock';
import { pluginErrorMessage } from '../../lib/pluginErrors';
import { StatusPill } from '../ui/StatusPill';
import { formatDateTime } from './adminFormat';

export const ENGINE_STATUS_LABELS: Record<EngineStatus, string> = {
  active: 'Active',
  draining: 'Draining',
  disabled: 'Disabled',
};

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

/** verified: reports the expected strategy; mismatch: reports another one (blocks assignment); unverified: reports none. */
export type EngineVerification = 'verified' | 'mismatch' | 'unverified';

export function engineVerification(engine: Engine): EngineVerification {
  if (engine.verified) return 'verified';
  if (engine.probe?.strategy && engine.probe.strategy !== engine.strategy) return 'mismatch';
  return 'unverified';
}

export function VerificationBadge({ engine }: { engine: Engine }) {
  const v = engineVerification(engine);
  if (v === 'verified') return <StatusPill tone="ok">Verified</StatusPill>;
  if (v === 'mismatch') return <StatusPill tone="problem">Mismatch</StatusPill>;
  return <StatusPill tone="neutral">Unverified</StatusPill>;
}

export type EngineHealth = 'ok' | 'failed' | 'stale' | 'never';

export function engineHealth(engine: Engine): EngineHealth {
  if (!engine.probe) return 'never';
  if (!engine.probe.ok) return 'failed';
  return engine.healthy ? 'ok' : 'stale';
}

export function HealthBadge({ engine, detail = true }: { engine: Engine; detail?: boolean }) {
  const health = engineHealth(engine);
  const pill = {
    ok: <StatusPill tone="ok">OK</StatusPill>,
    failed: <StatusPill tone="problem">Failed</StatusPill>,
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
  const tone = status === 'active' ? 'ok' : status === 'draining' ? 'attention' : 'neutral';
  return <StatusPill tone={tone}>{ENGINE_STATUS_LABELS[status] ?? status}</StatusPill>;
}

const ASSIGNMENT_ERRORS: Record<string, string> = {
  validation: 'The gateway rejected the details. Check the fields and try again.',
  engine_not_found: 'That engine no longer exists. Reload the list and pick another.',
  engine_inactive: 'That engine is draining or disabled, so it cannot take an account. Pick an active engine.',
  engine_unhealthy: 'That engine’s last health check failed or is older than 5 minutes. Probe it, then try again.',
  broker_mismatch: 'That engine serves another broker. Pick an engine for this account’s broker.',
  strategy_mismatch: 'That engine reports a different strategy from the one it is registered for, so it cannot be assigned until that is fixed.',
  engine_occupied: 'Another account is on that engine today, or will be once pending changes apply. One account per engine: to swap two accounts, schedule both moves for the next day.',
  session_active: 'This account has a session open today, so the change cannot take effect now. Choose "Next day".',
  version_conflict: 'Someone changed this account since you opened it. Reload to see the latest state, then try again.',
};

/** Plain message for a refused engine / broker-account write, from its `details.code`. */
export function fleetErrorMessage(err: unknown, fallback: string): { code: string | null; message: string } {
  const code = adminErrorCode(err);
  const status = (err as { response?: { status?: number } })?.response?.status;
  if (status === 403) return { code, message: 'Only the master key can change engine routing.' };
  if (code && ASSIGNMENT_ERRORS[code]) {
    // A validation error names the field; keep the gateway's own text for it.
    if (code === 'validation') {
      const raw = (err as { response?: { data?: { message?: unknown } } })?.response?.data?.message;
      return { code, message: typeof raw === 'string' && raw.trim() ? raw.trim() : ASSIGNMENT_ERRORS.validation };
    }
    return { code, message: ASSIGNMENT_ERRORS[code] };
  }
  return { code, message: pluginErrorMessage(err, fallback) };
}
