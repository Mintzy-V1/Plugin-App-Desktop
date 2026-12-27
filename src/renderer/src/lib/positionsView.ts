/** Ordering, filtering and counts for the session's positions list. No trading calculations here. */

export interface PositionRow {
  symbol: string;
  side?: string;
  /** Unsigned quantity; 0 when flat. */
  qty: number;
  booked: number;
  open: number;
  total: number;
  phase: 'live' | 'simulation';
  /** Holds shares right now. */
  isOpen: boolean;
  locked?: boolean;
}

export type PositionFilter = 'all' | 'open' | 'losing' | 'closed' | 'simulation';
export type PositionSortKey = 'status' | 'symbol' | 'booked' | 'open' | 'total';
export interface PositionSort { key: PositionSortKey; dir: 'asc' | 'desc' }

export const DEFAULT_SORT: PositionSort = { key: 'status', dir: 'asc' };

const TEST: Record<PositionFilter, (r: PositionRow) => boolean> = {
  all: () => true,
  open: (r) => r.isOpen,
  losing: (r) => r.total < 0,
  closed: (r) => !r.isOpen && r.phase === 'live',
  simulation: (r) => r.phase === 'simulation',
};

export function filterPositions(rows: PositionRow[], filter: PositionFilter, query = ''): PositionRow[] {
  const q = query.trim().toLowerCase();
  return rows.filter((r) => TEST[filter](r) && (!q || r.symbol.toLowerCase().includes(q)));
}

export function countPositions(rows: PositionRow[]): Record<PositionFilter, number> {
  const count = (f: PositionFilter) => rows.filter(TEST[f]).length;
  return { all: rows.length, open: count('open'), losing: count('losing'), closed: count('closed'), simulation: count('simulation') };
}

/** Default order: open positions, then finished, then simulation-only; A to Z inside each. */
const group = (r: PositionRow) => (r.isOpen ? 0 : r.phase === 'live' ? 1 : 2);

const GROUP_LABELS = ['Open', 'Closed', 'Simulation'];

/** The board's sections, in the order the rows are given. Empty sections are left out. */
export function groupPositions(rows: PositionRow[]): Array<{ label: string; rows: PositionRow[]; total: number }> {
  return GROUP_LABELS.map((label, i) => {
    const members = rows.filter((r) => group(r) === i);
    return { label, rows: members, total: members.reduce((sum, r) => sum + r.total, 0) };
  }).filter((g) => g.rows.length > 0);
}

/** Tile colour strength in percent. Square root, so one outlier does not wash out the rest. */
export function heat(total: number, largest: number): number {
  if (!total || !largest) return 0;
  return Math.round(6 + 34 * Math.sqrt(Math.min(1, Math.abs(total) / largest)));
}

export function orderPositions(rows: PositionRow[], sort: PositionSort): string[] {
  const sign = sort.dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const byName = a.symbol.localeCompare(b.symbol);
    if (sort.key === 'status') return group(a) - group(b) || byName;
    if (sort.key === 'symbol') return sign * byName;
    return sign * (a[sort.key] - b[sort.key]) || byName;
  }).map((r) => r.symbol);
}

/**
 * What must change before the list is re-ordered. Prices are left out on purpose:
 * rows never move under the pointer just because a P&L ticked.
 */
export function orderSignature(rows: PositionRow[], sort: PositionSort): string {
  const members = rows.map((r) => (sort.key === 'status' ? `${r.symbol}:${group(r)}` : r.symbol)).sort().join(',');
  return `${sort.key}:${sort.dir}|${members}`;
}

export function applyOrder(rows: PositionRow[], order: string[]): PositionRow[] {
  const at = new Map(order.map((s, i) => [s, i]));
  return [...rows].sort((a, b) => (at.get(a.symbol) ?? order.length) - (at.get(b.symbol) ?? order.length));
}

/** First click on a figure shows the worst first; a third click returns to the default order. */
export function nextSort(current: PositionSort, key: PositionSortKey): PositionSort {
  if (current.key !== key) return { key, dir: 'asc' };
  return current.dir === 'asc' ? { key, dir: 'desc' } : DEFAULT_SORT;
}
