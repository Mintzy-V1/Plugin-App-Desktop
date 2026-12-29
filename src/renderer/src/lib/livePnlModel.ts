import { isWaitAction } from './tradeSignals';

export interface PnlPoint {
  ts: number;
  total: number;
  realized: number;
  unrealized: number;
  symbols?: Record<string, SymbolRow>;
}

export interface SymbolRow {
  unrealized_pnl: number;
  realized_pnl?: number;
  qty?: number;
  side?: string;
}

export interface LogTickerHint {
  symbol: string;
  quantity: string | number;
  pnl: string | number;
  price?: string | number;
  signal: string;
  action: string;
  timeMs?: number | null;
  chartTimeMs?: number | null;
  capital?: string | number;
  simulation?: boolean | null;
}



/**
 * Live P&L poll interval. The owner sees 1s updates; an admin watching any
 * account polls every 3s; an ended or stopped session only every 30s. One
 * request is in flight at a time, so a slow gateway never stacks calls. After failed
 * polls in a row the wait doubles, up to 15s, so a struggling gateway can recover.
 */
export function livePnlPollMs({ viewOnly, readOnly, stopped, failures = 0 }: { viewOnly: boolean; readOnly: boolean; stopped: boolean; failures?: number }): number {
  if (readOnly || stopped) return 30000;
  const base = viewOnly ? 3000 : 1000;
  return failures > 0 ? Math.min(base * 2 ** Math.min(failures, 4), 15000) : base;
}

export type ChartType = 'area' | 'candle';

export const IST = 'Asia/Kolkata';
export const IST_OFFSET_MS = 5.5 * 3600 * 1000;

export function parseChartTimeMs(raw: unknown): number | null {
  if (raw == null || raw === '') return null;
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    if (raw <= 0) return null;
    return raw < 1e12 ? Math.round(raw * 1000) : Math.round(raw);
  }
  if (typeof raw === 'object') {
    const o = raw as Record<string, unknown>;
    return parseChartTimeMs(o.$date ?? o.$numberLong ?? o.$numberInt);
  }
  const s = String(raw).trim();
  if (!s) return null;
  if (/[zZ]|[+-]\d{2}:?\d{2}$/.test(s)) {
    const ms = Date.parse(s);
    return Number.isNaN(ms) ? null : ms;
  }
  const normalized = s.includes('T') ? s : s.replace(' ', 'T');
  const ist = Date.parse(`${normalized}+05:30`);
  if (!Number.isNaN(ist)) return ist;
  const fallback = Date.parse(normalized);
  return Number.isNaN(fallback) ? null : fallback;
}

export function isPlausibleTs(ms: number): boolean {
  const min = Date.parse('2020-01-01T00:00:00+05:30');
  const max = Date.now() + 36 * 3600 * 1000;
  return ms >= min && ms <= max;
}

export function roundTs(ms: number): number {
  return Math.round(ms / 1000) * 1000;
}

export function mergeBySecond(existing: PnlPoint[], incoming: PnlPoint[]): PnlPoint[] {
  const byTs = new Map<number, PnlPoint>();
  for (const p of existing) {
    if (!isPlausibleTs(p.ts)) continue;
    byTs.set(roundTs(p.ts), { ...p, ts: roundTs(p.ts) });
  }
  for (const p of incoming) {
    if (!isPlausibleTs(p.ts)) continue;
    byTs.set(roundTs(p.ts), { ...p, ts: roundTs(p.ts) });
  }
  return Array.from(byTs.values()).sort((a, b) => a.ts - b.ts);
}

export function downsamplePoints(points: PnlPoint[], maxPoints = 220): PnlPoint[] {
  if (points.length <= maxPoints) return points;
  const start = points[0].ts;
  const end = points[points.length - 1].ts;
  const bucketMs = Math.max(Math.ceil((end - start) / (maxPoints - 2)), 1000);
  const picked = new Map<number, PnlPoint>();
  for (const p of points) picked.set(Math.floor((p.ts - start) / bucketMs), p);
  const out = Array.from(picked.values()).sort((a, b) => a.ts - b.ts);
  if (out[0]?.ts !== points[0].ts) out.unshift(points[0]);
  return out;
}

export interface CandlePoint {
  ts: number;
  label: string;
  open: number;
  high: number;
  low: number;
  close: number;
  total: number;
}

export function alignBucketStart(ts: number, bucketMs: number): number {
  return Math.floor((ts + IST_OFFSET_MS) / bucketMs) * bucketMs - IST_OFFSET_MS;
}

export function candlesFromSegment(
  points: PnlPoint[],
  bucketMs: number,
  spanForLabel: number,
): CandlePoint[] {
  if (points.length === 0) return [];
  const buckets = new Map<number, PnlPoint[]>();
  for (const p of points) {
    const key = alignBucketStart(p.ts, bucketMs);
    const list = buckets.get(key);
    if (list) list.push(p);
    else buckets.set(key, [p]);
  }

  return Array.from(buckets.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([bucketStart, samples]) => {
      const ordered = [...samples].sort((a, b) => a.ts - b.ts);
      const totals = ordered.map((s) => s.total);
      const open = ordered[0].total;
      const close = ordered[ordered.length - 1].total;
      return {
        ts: bucketStart,
        label: formatAxisTick(bucketStart, spanForLabel),
        open,
        high: Math.max(...totals),
        low: Math.min(...totals),
        close,
        total: close,
      };
    });
}

/** Bucket P&L samples into fixed-width OHLC candles on an IST-aligned clock. */
export function bucketForCandles(points: PnlPoint[]): CandlePoint[] {
  if (points.length === 0) return [];
  const span = Math.max(points[points.length - 1].ts - points[0].ts, 1);
  // Five minutes once there is enough to fill them: thinner candles hold one sample each and show no range.
  return candlesFromSegment(points, span > 45 * 60 * 1000 ? 5 * 60 * 1000 : 60 * 1000, span);
}

export function formatAxisTick(ts: number, spanMs: number) {
  const d = new Date(ts);
  if (spanMs > 14 * 3600 * 1000) {
    return d.toLocaleString('en-IN', {
      timeZone: IST,
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  }
  return d.toLocaleTimeString('en-IN', {
    timeZone: IST,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

export function formatMoney(n: number) {
  const sign = n > 0 ? '+' : n < 0 ? '−' : '';
  return `${sign}₹${Math.abs(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export const POSITION_QTY_KEYS = [
  'net_qty', 'NetQty', 'netqty', 'position_qty',
  'qty', 'quantity', 'Quantity', 'QTY', 'Qty',
];

/** Open position. An explicit 0 is flat — do not replace it with filled/traded/order qty. */
export function pickPositionQty(row: Record<string, unknown> | null | undefined): number | undefined {
  if (!row) return undefined;
  for (const key of POSITION_QTY_KEYS) {
    if (!(key in row)) continue;
    const n = Number(row[key]);
    if (!Number.isFinite(n)) continue;
    return n;
  }
  return undefined;
}

export function normalizeSymbols(raw: unknown): Record<string, SymbolRow> {
  if (!raw || typeof raw !== 'object') return {};
  const mapped: Record<string, SymbolRow> = {};
  const entries = Array.isArray(raw)
    ? (raw as unknown[]).map((item) => {
        const row = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        return [String(row.symbol ?? row.Symbol ?? ''), row] as const;
      })
    : Object.entries(raw as Record<string, unknown>);

  for (const [sym, data] of entries) {
    const key = String(sym || '').toUpperCase();
    if (!key) continue;
    const row = (data && typeof data === 'object' ? data : {}) as Record<string, unknown>;
    const unrealized = Number(row.unrealized_pnl ?? row.live_unrealized_pnl ?? row.pnl ?? 0);
    const realized = Number(row.realized_pnl ?? 0);
    const qty = pickPositionQty(row);
    const side = row.side != null ? String(row.side) : undefined;
    mapped[key] = {
      unrealized_pnl: Number.isFinite(unrealized) ? unrealized : 0,
      realized_pnl: Number.isFinite(realized) ? realized : 0,
      qty,
      side,
    };
  }
  return mapped;
}

export function symbolNet(row: SymbolRow | undefined): { realized: number; unrealized: number; total: number } {
  if (!row) return { realized: 0, unrealized: 0, total: 0 };
  const realized = Number(row.realized_pnl) || 0;
  const unrealized = Number(row.unrealized_pnl) || 0;
  return { realized, unrealized, total: realized + unrealized };
}

export function carrySymbolMaps(points: PnlPoint[], liveAt: number | null = null): PnlPoint[] {
  const last: Record<string, SymbolRow> = {};
  let crossed = false;
  return points.map((p) => {
    if (liveAt != null && !crossed && p.ts >= liveAt) {
      crossed = true;
      for (const key of Object.keys(last)) delete last[key];
    }
    if (p.symbols) {
      for (const [k, v] of Object.entries(p.symbols)) last[k] = v;
    }
    return { ...p, symbols: { ...last, ...(p.symbols ?? {}) } };
  });
}

export function scopedPoint(p: PnlPoint, selected: Set<string>): PnlPoint {
  let realized = 0;
  let unrealized = 0;
  for (const sym of selected) {
    const part = symbolNet(p.symbols?.[sym]);
    realized += part.realized;
    unrealized += part.unrealized;
  }
  return { ...p, total: realized + unrealized, realized, unrealized };
}

export function pnlSeriesFromLogs(
  logs: LogTickerHint[] | undefined,
  selected: Set<string> | null = null,
): PnlPoint[] {
  if (!logs?.length) return [];
  const events: Array<{ ts: number; symbol: string; pnl: number }> = [];
  for (const row of logs) {
    const ts = parseChartTimeMs(row.chartTimeMs ?? row.timeMs);
    if (ts == null || !isPlausibleTs(ts)) continue;
    const pnl = Number(row.pnl);
    if (!Number.isFinite(pnl)) continue;
    const sym = String(row.symbol || '').toUpperCase();
    if (!sym || sym === '-') continue;
    if (selected && !selected.has(sym)) continue;
    events.push({ ts: roundTs(ts), symbol: sym, pnl });
  }
  events.sort((a, b) => a.ts - b.ts);
  const lastBySym = new Map<string, number>();
  const byTs = new Map<number, number>();
  for (const ev of events) {
    lastBySym.set(ev.symbol, ev.pnl);
    let total = 0;
    for (const v of lastBySym.values()) total += v;
    byTs.set(ev.ts, total);
  }
  return Array.from(byTs.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([ts, total]) => ({ ts, total, realized: 0, unrealized: total }));
}

export function snapshotPoint(s: {
  sampled_at?: string;
  source_ts?: number;
  data: { total_pnl: number; realized_pnl: number; live_unrealized_pnl: number; symbols?: Record<string, unknown>; ts?: number };
}): PnlPoint | null {
  const ts = parseChartTimeMs(s.data?.ts)
    ?? parseChartTimeMs(s.source_ts)
    ?? parseChartTimeMs(s.sampled_at);
  if (ts == null || !isPlausibleTs(ts)) return null;
  const total = Number(s.data.total_pnl);
  if (!Number.isFinite(total)) return null;
  return {
    ts: roundTs(ts),
    total,
    realized: Number(s.data.realized_pnl) || 0,
    unrealized: Number(s.data.live_unrealized_pnl) || 0,
    symbols: normalizeSymbols(s.data.symbols),
  };
}

/**
 * When simulation figures end. Simulation closes at 12:59 IST and the switch to live is
 * recorded once live trading is confirmed, shortly after 1 pm: figures in between are
 * neither, and would end the simulation line with a false jump.
 */
export function simulationEnd(liveAt: number): number {
  const onePm = Math.floor((liveAt + IST_OFFSET_MS) / 86400000) * 86400000 - IST_OFFSET_MS + 13 * 3600 * 1000;
  return liveAt > onePm && liveAt <= onePm + 30 * 60 * 1000 ? onePm : liveAt;
}

export interface SessionSeries {
  simulation: PnlPoint[];
  live: PnlPoint[];
}

/**
 * The session's P&L over time as two separate lines. Practice and real money are
 * different amounts on different scales, so no point is ever in both.
 */
export function buildSessionSeries({ logs, snapshots, livePoint, liveAt: switchedAt, selected = null, simulating = false }: {
  logs: LogTickerHint[] | undefined;
  snapshots: PnlPoint[];
  livePoint: PnlPoint | null;
  liveAt: number | null;
  selected?: Set<string> | null;
  /** Without a switch time: whether the session is still in simulation. */
  simulating?: boolean;
}): SessionSeries {
  // Points are rounded to the second, so the switch must be too: otherwise the first live
  // figure can land just before it and end the simulation line with a jump.
  const liveAt = switchedAt == null ? null : roundTs(switchedAt);
  const goodSnaps = carrySymbolMaps(snapshots.filter((p) => isPlausibleTs(p.ts)), liveAt);
  const lastSnapSymbols = goodSnaps[goodSnaps.length - 1]?.symbols;
  const latest = livePoint && isPlausibleTs(livePoint.ts)
    ? [{ ...livePoint, symbols: { ...(lastSnapSymbols ?? {}), ...(livePoint.symbols ?? {}) } }]
    : [];
  const scope = (pts: PnlPoint[]) => (selected ? pts.map((p) => scopedPoint(p, selected)) : pts);
  const recorded = scope(mergeBySecond(goodSnaps, latest));

  if (liveAt == null) {
    const all = downsamplePoints(recorded.length > 0 ? recorded : pnlSeriesFromLogs(logs, selected));
    return simulating ? { simulation: all, live: [] } : { simulation: [], live: all };
  }

  const simEnd = simulationEnd(liveAt);
  const simSnaps = recorded.filter((p) => p.ts < simEnd);
  // Logs and snapshots total a moment differently, so interleaving them draws false drops:
  // logs only fill the time before the first snapshot.
  const simLogs = pnlSeriesFromLogs(logs?.filter((r) => resolveLogSimulation(r, liveAt)), selected)
    .filter((p) => p.ts < (simSnaps[0]?.ts ?? simEnd));
  let live = recorded.filter((p) => p.ts >= liveAt);
  if (live.length < 2) {
    // No recorded history to draw from, at most the latest figure: the logs fill in before it
    const end = live[0]?.ts ?? Infinity;
    const fromLogs = pnlSeriesFromLogs(logs?.filter((r) => !resolveLogSimulation(r, liveAt)), selected);
    live = [...fromLogs.filter((p) => p.ts >= liveAt && p.ts < end), ...live];
  }
  return { simulation: downsamplePoints([...simLogs, ...simSnaps]), live: downsamplePoints(live) };
}

export function inferLiveStartedAt(explicit: number | null | undefined, logs?: LogTickerHint[]): number | null {
  if (explicit != null && Number.isFinite(explicit) && isPlausibleTs(explicit)) return explicit;
  if (!logs?.length) return null;
  const liveTimes = logs
    .filter((r) => r.simulation === false)
    .map((r) => parseChartTimeMs(r.chartTimeMs ?? r.timeMs))
    .filter((n): n is number => n != null && isPlausibleTs(n));
  if (liveTimes.length === 0) return null;
  return Math.min(...liveTimes);
}

/**
 * When live trading began, or null while there is only simulation. A session that runs a
 * simulation is live only once the switch is recorded: during it, log rows often do not
 * say which phase they belong to, and must not be taken for real trades.
 */
export function resolveLiveStart({ recorded, simulationStatus, logs }: {
  recorded: number | null | undefined;
  /** The session's simulation status; empty for sessions that have no simulation. */
  simulationStatus: string | null | undefined;
  logs?: LogTickerHint[];
}): { liveAt: number | null; simulating: boolean } {
  const status = (simulationStatus || '').toLowerCase();
  const mayInfer = status === '' || status === 'completed';
  const liveAt = inferLiveStartedAt(recorded, mayInfer ? logs : undefined);
  return { liveAt, simulating: liveAt == null && status !== '' };
}

export function parseSessionLiveStart(raw: unknown): number | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const session = (o.session && typeof o.session === 'object' ? o.session : o) as Record<string, unknown>;
  const ms = parseChartTimeMs(session.simulation_live_started_at);
  return ms != null && isPlausibleTs(ms) ? ms : null;
}

export function resolveLogSimulation(row: LogTickerHint, liveAt: number | null): boolean {
  if (row.simulation === true) return true;
  if (row.simulation === false) return false;
  return liveAt != null && row.timeMs != null && row.timeMs < liveAt;
}

/** Live if the ticker has any post-pyramid log; otherwise it stayed in simulation. */
export function tickerPhaseMap(
  logs: LogTickerHint[] | undefined,
  liveAt: number | null,
): Record<string, 'live' | 'simulation'> {
  const out: Record<string, 'live' | 'simulation'> = {};
  if (!logs?.length) return out;
  for (const row of logs) {
    const sym = String(row.symbol || '').toUpperCase();
    if (!sym || sym === '-') continue;
    if (!resolveLogSimulation(row, liveAt)) out[sym] = 'live';
    else if (out[sym] !== 'live') out[sym] = 'simulation';
  }
  return out;
}

export function tickerPhaseFor(
  symbol: string,
  phases: Record<string, 'live' | 'simulation'>,
  pyramidFlow: boolean,
): 'live' | 'simulation' {
  if (phases[symbol] === 'live') return 'live';
  if (phases[symbol] === 'simulation') return 'simulation';
  return pyramidFlow ? 'simulation' : 'live';
}


export function sumSimClosePnl(
  rows: Array<{ symbol: string; pnl: string | number }> | undefined,
  selected: Set<string> | null,
): number | null {
  if (!rows?.length) return null;
  const last = new Map<string, number>();
  for (const row of rows) {
    const sym = String(row.symbol || '').toUpperCase();
    if (!sym || sym === '-') continue;
    if (selected && !selected.has(sym)) continue;
    const pnl = Number(row.pnl);
    if (!Number.isFinite(pnl)) continue;
    last.set(sym, pnl);
  }
  if (last.size === 0) return null;
  let total = 0;
  for (const v of last.values()) total += v;
  return total;
}

export function tickersFromLogs(
  logs: LogTickerHint[] | undefined,
  accept: (row: LogTickerHint) => boolean = () => true,
): Record<string, SymbolRow> {
  if (!logs?.length) return {};
  const lastBySym = new Map<string, LogTickerHint>();
  const lastQtyBySym = new Map<string, number>();
  for (const row of logs) {
    if (!accept(row)) continue;
    const sym = String(row.symbol || '').toUpperCase();
    if (!sym || sym === '-') continue;
    lastBySym.set(sym, row);
    if (isWaitAction(row.action) || isWaitAction(row.signal)) continue;
    const qty = Number(row.quantity);
    lastQtyBySym.set(sym, Number.isFinite(qty) ? qty : Number.NaN);
  }
  const mapped: Record<string, SymbolRow> = {};
  for (const [sym, row] of lastBySym) {
    const qty = lastQtyBySym.get(sym);
    const pnl = Number(row.pnl);
    mapped[sym] = {
      unrealized_pnl: Number.isFinite(pnl) ? pnl : 0,
      realized_pnl: 0,
      qty: qty != null && Number.isFinite(qty) ? qty : undefined,
      side: row.signal && row.signal !== '-' ? String(row.signal) : undefined,
    };
  }
  return mapped;
}

export function mergeSymbolRow(prev: SymbolRow | undefined, row: SymbolRow): SymbolRow {
  if (!prev) return { ...row };
  const prevNet = symbolNet(prev).total;
  const nextNet = symbolNet(row).total;
  const incomingFlatZero =
    (row.qty == null || row.qty === 0)
    && nextNet === 0
    && prevNet !== 0;
  return {
    unrealized_pnl: incomingFlatZero
      ? prev.unrealized_pnl
      : (Number.isFinite(row.unrealized_pnl) ? row.unrealized_pnl : prev.unrealized_pnl),
    realized_pnl: incomingFlatZero
      ? prev.realized_pnl
      : (Number.isFinite(row.realized_pnl as number) ? row.realized_pnl : prev.realized_pnl),
    qty: Number.isFinite(row.qty as number) ? row.qty : (prev.qty ?? row.qty),
    side: row.side || prev.side,
  };
}

export function mergeSymbolMaps(...maps: Array<Record<string, SymbolRow> | undefined>): Record<string, SymbolRow> {
  const out: Record<string, SymbolRow> = {};
  for (const map of maps) {
    if (!map) continue;
    for (const [sym, row] of Object.entries(map)) {
      out[sym] = mergeSymbolRow(out[sym], row);
    }
  }
  return out;
}

export function overlaySimClosePnl(
  map: Record<string, SymbolRow>,
  simCloseRows: Array<{ symbol: string; pnl: string | number }> | undefined,
  phases: Record<string, 'live' | 'simulation'>,
  pyramidFlow: boolean,
): Record<string, SymbolRow> {
  if (!simCloseRows?.length) return map;
  const simPnl = new Map<string, number>();
  for (const row of simCloseRows) {
    const sym = String(row.symbol || '').toUpperCase();
    if (!sym || sym === '-') continue;
    const pnl = Number(row.pnl);
    if (!Number.isFinite(pnl)) continue;
    simPnl.set(sym, pnl);
  }
  if (simPnl.size === 0) return map;

  const out: Record<string, SymbolRow> = { ...map };
  for (const [sym, pnl] of simPnl) {
    const phase = tickerPhaseFor(sym, phases, pyramidFlow);
    if (phase !== 'simulation') continue;
    const cur = out[sym];
    out[sym] = {
      unrealized_pnl: pnl,
      realized_pnl: 0,
      qty: cur?.qty,
      side: cur?.side,
    };
  }
  return out;
}
