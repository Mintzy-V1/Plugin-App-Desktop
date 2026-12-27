import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Search } from 'lucide-react';
import { formatMoney } from '../../lib/livePnlModel';
import { formatTradeLabel } from '../../lib/tradeSignals';
import {
  DEFAULT_SORT, applyOrder, countPositions, filterPositions, nextSort, orderPositions, orderSignature,
  type PositionFilter, type PositionRow, type PositionSort, type PositionSortKey,
} from '../../lib/positionsView';

const FILTERS: Array<{ id: PositionFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'open', label: 'Open' },
  { id: 'losing', label: 'In loss' },
  { id: 'closed', label: 'Closed' },
  { id: 'simulation', label: 'Simulation' },
];

const money = (n: number) => (n > 0 ? 'text-gain' : n < 0 ? 'text-loss' : 'text-muted');

interface Props {
  rows: PositionRow[];
  selected: ReadonlySet<string> | null;
  onSelect: (symbol: string) => void;
  /** Undefined when this viewer cannot exit positions. */
  onExit?: (symbol: string, qty: number) => void;
  exiting?: ReadonlySet<string>;
}

/** One slim row per stock. Rows re-order only when asked, or when a stock joins or changes state. */
export default function PositionsTable({ rows, selected, onSelect, onExit, exiting }: Props) {
  const [filter, setFilter] = useState<PositionFilter>('all');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<PositionSort>(DEFAULT_SORT);
  const [resort, setResort] = useState(0);

  const counts = countPositions(rows);
  const signature = `${orderSignature(rows, sort)}|${resort}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps -- frozen on purpose: see orderSignature
  const order = useMemo(() => orderPositions(rows, sort), [signature]);
  const stale = sort.key !== 'status' && orderPositions(rows, sort).join() !== order.join();
  const shown = applyOrder(filterPositions(rows, filter, query), order);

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
    <section aria-label="Positions" className="flex min-w-0 flex-col rounded-xl border border-line bg-surface">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-line p-3">
        <label className="relative min-w-40 flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a stock" aria-label="Find a stock"
            className="w-full rounded-lg border border-line bg-surface py-1.5 pl-8 pr-3 text-[13px] text-ink" />
        </label>
        <div role="group" aria-label="Show positions" className="flex flex-wrap gap-0.5">
          {FILTERS.filter((f) => f.id === 'all' || f.id === filter || counts[f.id] > 0).map((f) => (
            <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}
              className={`rounded-md px-2.5 py-1.5 text-[13px] font-medium ${filter === f.id ? 'bg-primary text-on-primary' : 'text-secondary hover:bg-subtle hover:text-ink'}`}>
              {f.label} <span className="tabular-nums opacity-70">{counts[f.id]}</span>
            </button>
          ))}
        </div>
      </div>

      <div className={`overflow-auto ${rows.length > 8 ? 'h-[clamp(20rem,calc(100vh-28rem),46rem)]' : ''}`}>
        <table className="w-full text-left text-[13px]">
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
                  className={`h-10 cursor-pointer border-b border-line/60 ${on ? 'bg-gain-soft/60' : 'hover:bg-subtle'}`}>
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
        </table>
        {shown.length === 0 && (
          <p className="px-6 py-14 text-center text-[13px] text-secondary">
            {rows.length === 0 ? 'Stocks appear here as soon as the engine reports them.' : 'No stocks match. Clear the search or choose All.'}
          </p>
        )}
      </div>

      <div className="flex min-h-10 items-center justify-between gap-3 border-t border-line px-3 text-xs text-secondary">
        <span className="tabular-nums">{shown.length === rows.length ? `${rows.length} stocks` : `${shown.length} of ${rows.length} stocks`}</span>
        {stale && <button type="button" onClick={() => setResort((n) => n + 1)} className="font-semibold text-brand hover:underline">P&amp;L moved. Sort again</button>}
      </div>
    </section>
  );
}
