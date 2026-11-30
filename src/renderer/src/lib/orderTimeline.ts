import type { TradeLogRow } from './liveSessionModel';
import type { SessionEvent } from './sessionEvents';
import { formatTradeLabel } from './tradeSignals';

export interface TimelineItem {
  ms: number;
  kind: 'trade' | 'alert';
  title: string;
  detail: string;
  tone: 'ok' | 'warn' | 'bad' | 'neutral';
}

const toneForAction = (action: string): TimelineItem['tone'] => {
  const a = action.toLowerCase();
  if (/not filled|reject|failed/.test(a)) return 'bad';
  if (/partly|pending|order sent/.test(a)) return 'warn';
  if (/filled|exit|closed/.test(a)) return 'ok';
  return 'neutral';
};

/**
 * One stock's day in order: each trade-log row (order sent, filled, partly filled,
 * not filled, exit) and each alert raised for it. Simulation rows are left out.
 */
export function buildOrderTimeline(symbol: string, logs: TradeLogRow[], events: SessionEvent[]): TimelineItem[] {
  const sym = symbol.toUpperCase();
  const items: TimelineItem[] = [];
  for (const r of logs) {
    if (String(r.symbol).toUpperCase() !== sym || r.timeMs == null || r.simulation === true) continue;
    const action = formatTradeLabel(r.action).label;
    const side = formatTradeLabel(r.signal).label;
    const qty = r.quantity !== '-' && r.quantity !== '' ? `${r.quantity} ` : '';
    const price = r.price !== '-' && r.price !== '' ? ` @ ₹${r.price}` : '';
    items.push({ ms: r.timeMs, kind: 'trade', title: `${side !== '—' ? `${side} ` : ''}${action}`, detail: `${qty}${price}`.trim(), tone: toneForAction(String(r.action)) });
  }
  for (const e of events) {
    if (String(e.symbol || '').toUpperCase() !== sym) continue;
    const ms = Date.parse(e.last_at || e.first_at);
    if (!Number.isFinite(ms)) continue;
    items.push({ ms, kind: 'alert', title: e.title, detail: e.count > 1 ? `${e.message} (${e.count} times)` : e.message,
      tone: e.severity === 'critical' || e.severity === 'error' ? 'bad' : e.severity === 'warning' ? 'warn' : 'neutral' });
  }
  return items.sort((a, b) => a.ms - b.ms);
}
