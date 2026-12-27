import { useRef, useState } from 'react';
import { ArrowDown, ArrowUp, LayoutGrid, List, Search } from 'lucide-react';
import PositionsBoard from './PositionsBoard';
import { formatMoney } from '../../lib/livePnlModel';
import { formatTradeLabel } from '../../lib/tradeSignals';
import {
  applyOrder, countPositions, filterPositions, mayReorder, nextSort, orderPositions, orderSignature,
  type PositionFilter, type PositionRow, type PositionSort, type PositionSortKey,
} from '../../lib/positionsView';

const FILTERS: Array<{ id: PositionFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'open', label: 'Open' },
  { id: 'losing', label: 'In loss' },
  { id: 'closed', label: 'Closed' },
  { id: 'simulation', label: 'Simulation' },
];

const SORTS: Array<{ id: string; label: string; sort: PositionSort }> = [
  { id: 'loss', label: 'Biggest loss first', sort: { key: 'total', dir: 'asc' } },
  { id: 'profit', label: 'Biggest profit first', sort: { key: 'total', dir: 'desc' } },
  { id: 'name', label: 'A to Z', sort: { key: 'symbol', dir: 'asc' } },
];

type View = 'board' | 'table';
const VIEW_KEY = 'mintzy.session.positionsView';
const readView = (): View => {
  try { return localStorage.getItem(VIEW_KEY) === 'table' ? 'table' : 'board'; } catch { return 'board'; }
};

const money = (n: number) => (n > 0 ? 'text-gain' : n < 0 ? 'text-loss' : 'text-muted');

interface Props {
  rows: PositionRow[];
  /** Live trading has begun (simulation rows are practice results only). */
  live: boolean;
  /** The session is over: figures are final. */
  ended: boolean;
  selected: ReadonlySet<string> | null;
  onSelect: (symbol: string) => void;
  /** Undefined when this viewer cannot exit positions. */
  onExit?: (symbol: string, qty: number) => void;
  exiting?: ReadonlySet<string>;
}

/** All stocks as a board or a table. They never re-order while in use (see mayReorder). */
export default function PositionsTable({ rows, live, ended, selected, onSelect, onExit, exiting }: Props) {
  const [filter, setFilter] = useState<PositionFilter>('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<PositionSort>(SORTS[0].sort);
  const [view, setView] = useState<View>(readView);
  const pickView = (next: View) => {
    setView(next);
    try { localStorage.setItem(VIEW_KEY, next); } catch { /* ignore */ }
  };
  const [inUse, setInUse] = useState(false);
  const openedAt = useRef(Date.now());
  const held = useRef({ signature: '', order: [] as string[], at: 0 });

  const counts = countPositions(rows);
  const signature = orderSignature(rows, sort);
  const now = Date.now();
  if (signature !== held.current.signature
    || mayReorder({ inUse, ended, sinceOpenedMs: now - openedAt.current, sinceOrderedMs: now - held.current.at })) {
    held.current = { signature, order: orderPositions(rows, sort), at: now };
  }
  const board = view === 'board';
  const shown = applyOrder(filterPositions(rows, board ? 'all' : filter, query), held.current.order);

  const heading = (key: PositionSortKey, label: string, right = false) => {
    const active = sort.key === key;
    return (
      <th scope="col" aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
        className={`border-b border-line px-3 py-2 font-medium ${right ? 'text-right' : ''}`}>
        <button type="button" onClick={() => setSort(nextSort(sort, key))}
          className={`inline-flex items-center gap-1 rounded hover:text-ink ${active ? 'font-semibold text-ink' : ''}`}>
          {label}
          {active && (sort.dir === 'asc' ? <ArrowUp className="h-3 w-3" aria-hidden="true" /> : <ArrowDown className="h-3 w-3" aria-hidden="true" />)}
        </button>
      </th>
    );
  };

  return (
    <section aria-label="Positions" className={`flex min-w-0 flex-col ${board ? 'gap-5' : 'rounded-xl border border-line bg-surface'}`}>
      <div className={`flex flex-wrap items-center gap-3 ${board ? '' : 'border-b border-line p-3'}`}>
        <label className="relative min-w-40 max-w-60 flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a stock" aria-label="Find a stock"
            className="w-full rounded-lg border border-line bg-surface py-1.5 pl-8 pr-3 text-[13px] text-ink" />
        </label>
        <div role="group" aria-label="Show positions" className="mr-auto flex flex-wrap gap-0.5">
          {!board && FILTERS.filter((f) => f.id === 'all' || f.id === filter || counts[f.id] > 0).map((f) => (
            <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}
              className={`rounded-md px-2.5 py-1.5 text-[13px] font-medium ${filter === f.id ? 'bg-primary text-on-primary' : 'text-secondary hover:bg-subtle hover:text-ink'}`}>
              {f.label} <span className="tabular-nums opacity-70">{counts[f.id]}</span>
            </button>
          ))}
        </div>
        <select value={SORTS.find((x) => x.sort.key === sort.key && x.sort.dir === sort.dir)?.id ?? ''} aria-label="Order"
          onChange={(e) => { const next = SORTS.find((x) => x.id === e.target.value); if (next) setSort(next.sort); }}
          className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[13px] text-ink">
          {SORTS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
          <option value="" hidden>Column order</option>
        </select>
        <div role="group" aria-label="View" className="flex gap-0.5 rounded-lg bg-subtle p-0.5">
          {([['board', 'Board', LayoutGrid], ['table', 'Table', List]] as const).map(([id, label, Icon]) => (
            <button key={id} type="button" aria-pressed={view === id} onClick={() => pickView(id)}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] font-medium ${view === id ? 'bg-surface text-ink shadow-sm' : 'text-secondary hover:text-ink'}`}>
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />{label}
            </button>
          ))}
        </div>
      </div>

      <div onPointerEnter={() => setInUse(true)} onPointerLeave={() => setInUse(false)} onFocus={() => setInUse(true)} onBlur={() => setInUse(false)}
        className={board ? '' : rows.length > 8 ? 'h-[clamp(20rem,calc(100vh-21rem),60rem)] overflow-auto' : 'overflow-x-auto'}>
        {board ? shown.length > 0 && (
          <PositionsBoard rows={shown} live={live} selected={selected}
            onSelect={onSelect} onExit={onExit} exiting={exiting} />
        ) : <table className="w-full text-left text-[13px]">
          <caption className="sr-only">Positions and results for each stock in this session</caption>
          <thead className="sticky top-0 z-10 text-xs text-muted">
            <tr>
              {heading('symbol', 'Stock')}
              <th scope="col" className="border-b border-line px-3 py-2 font-medium">Side</th>
              <th scope="col" className="border-b border-line px-3 py-2 text-right font-medium">Qty</th>
              {heading('booked', 'Booked', true)}
              {heading('open', 'Open', true)}
              {heading('total', 'Total', true)}
              {onExit && <th scope="col" className="border-b border-line px-3 py-2"><span className="sr-only">Exit</span></th>}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => {
              const on = selected?.has(r.symbol) ?? false;
              const busy = exiting?.has(r.symbol) ?? false;
              const quiet = !r.isOpen;
              return (
                <tr key={r.symbol} onClick={() => onSelect(r.symbol)}
                  className={`h-9 cursor-pointer border-b border-line/60 ${on ? 'bg-gain-soft/60' : 'hover:bg-subtle'}`}>
                  <td className={`px-3 ${on ? 'shadow-[inset_3px_0_0_0_var(--ui-brand)]' : ''}`}>
                    <span className="flex items-center gap-2">
                      <button type="button" aria-pressed={on} onClick={(e) => { e.stopPropagation(); onSelect(r.symbol); }}
                        className={`rounded font-semibold ${quiet ? 'text-secondary' : 'text-ink'}`}>{r.symbol}</button>
                      {r.phase === 'simulation' && <span className="text-xs text-muted">Sim</span>}
                      {r.locked && <span className="text-xs font-medium text-attention">Locked</span>}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-3 text-secondary">{r.isOpen ? formatTradeLabel(r.side).label : <span className="text-muted">{r.phase === 'live' ? 'Closed' : '—'}</span>}</td>
                  <td className="px-3 text-right text-secondary">{r.qty ? r.qty.toLocaleString('en-IN') : '—'}</td>
                  <td className={`whitespace-nowrap px-3 text-right ${money(r.booked)}`}>{r.booked ? formatMoney(r.booked) : '—'}</td>
                  <td className={`whitespace-nowrap px-3 text-right ${money(r.open)}`}>{r.open ? formatMoney(r.open) : '—'}</td>
                  <td className={`whitespace-nowrap px-3 text-right font-semibold ${money(r.total)}`}>{formatMoney(r.total)}</td>
                  {onExit && (
                    <td className="w-20 px-3 text-right">
                      {r.isOpen && r.phase === 'live' && (
                        <button type="button" disabled={busy} aria-label={`Exit ${r.symbol}`} title={`Square off ${r.symbol} (${r.qty} shares) now`}
                          onClick={(e) => { e.stopPropagation(); onExit(r.symbol, r.qty); }}
                          className="rounded-md border border-line bg-surface px-2.5 py-1 text-xs font-semibold text-loss hover:border-loss/40 hover:bg-loss-soft disabled:opacity-50">
                          {busy ? 'Exiting…' : 'Exit'}
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>}
        {shown.length === 0 && (
          <p className="px-6 py-14 text-center text-[13px] text-secondary">
            {rows.length === 0 ? 'Stocks appear here as soon as the engine reports them.' : board ? 'No stocks match. Clear the search.' : 'No stocks match. Clear the search or choose All.'}
          </p>
        )}
      </div>
    </section>
  );
}
