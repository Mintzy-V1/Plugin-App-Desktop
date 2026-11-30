/**
 * The engine's own view of a running session (GET .../engine-state), published
 * every few seconds by the trader worker: health, working orders and the
 * engine-vs-broker position check. See utils/session_control.py in the engines.
 */

export type Health = 'ok' | 'warn' | 'bad';

export interface WorkingOrder {
  symbol: string;
  orderId: string;
  actionType: string;
  side: string;
  qty: number;
  filled: number;
  ageS: number;
  attempt: number;
  cancelSent: boolean;
  blocked?: string | null;
}

export interface PositionCheck {
  symbol: string;
  engineQty: number;
  brokerQty: number;
  mismatch: boolean;
}

export interface EngineState {
  at: number;
  live: boolean;
  paused: boolean;
  lastCycle: string | null;
  ltpAgeS: Record<string, number | null>;
  orders: WorkingOrder[];
  positions: PositionCheck[];
  mismatches: number;
  exitError: string | null;
  preflight: { ok: boolean; checks: Record<string, { ok: boolean; detail: string }> } | null;
}

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : Number(v ?? d) || d);
const str = (v: unknown) => (v == null ? '' : String(v));

export const EXIT_ACTIONS = new Set(['EXIT_LONG', 'COVER_SHORT', 'STOP_LOSS', 'MARKET_CLOSE_EXIT']);

export function parseEngineState(raw: unknown): EngineState | null {
  const r = (raw && typeof raw === 'object' ? raw : null) as Record<string, any> | null;
  if (!r || r.at == null) return null;
  return {
    at: num(r.at),
    live: !!r.live,
    paused: !!r.paused,
    lastCycle: r.last_cycle ? str(r.last_cycle) : null,
    ltpAgeS: Object.fromEntries(Object.entries(r.ltp_age_s || {}).map(([k, v]) => [k, v == null ? null : num(v)])),
    orders: (Array.isArray(r.working_orders) ? r.working_orders : []).map((o: any) => ({
      symbol: str(o.symbol), orderId: str(o.order_id), actionType: str(o.action_type), side: str(o.side),
      qty: num(o.qty), filled: num(o.filled), ageS: num(o.age_s), attempt: num(o.attempt, 1),
      cancelSent: !!o.cancel_sent, blocked: o.blocked ?? null,
    })),
    positions: (Array.isArray(r.positions) ? r.positions : []).map((p: any) => ({
      symbol: str(p.symbol), engineQty: num(p.engine_qty), brokerQty: num(p.broker_qty), mismatch: !!p.mismatch,
    })),
    mismatches: num(r.mismatches),
    exitError: r.exit_error ? str(r.exit_error) : null,
    preflight: r.preflight && typeof r.preflight === 'object' ? r.preflight : null,
  };
}

/** Engine heartbeat: the snapshot is refreshed every 5 s; older than 20 s means the worker is stuck or gone. */
export function engineHealth(state: EngineState | null, nowS = Date.now() / 1000): Health {
  if (!state) return 'bad';
  const age = nowS - state.at;
  return age <= 20 ? 'ok' : age <= 60 ? 'warn' : 'bad';
}

/** Live prices: the stalest stock decides. */
export function pricesHealth(state: EngineState | null): { health: Health; stale: string[] } {
  if (!state) return { health: 'bad', stale: [] };
  const entries = Object.entries(state.ltpAgeS);
  const stale = entries.filter(([, a]) => a == null || a > 120).map(([s]) => s);
  const slow = entries.some(([, a]) => a != null && a > 30);
  return { health: stale.length ? 'bad' : slow ? 'warn' : 'ok', stale };
}

/** An order working longer than 90 s (one try) needs a look. */
export function ordersHealth(state: EngineState | null): Health {
  if (!state || state.orders.length === 0) return 'ok';
  if (state.orders.some((o) => o.blocked)) return 'bad';
  return state.orders.some((o) => o.ageS > 90) ? 'warn' : 'ok';
}
