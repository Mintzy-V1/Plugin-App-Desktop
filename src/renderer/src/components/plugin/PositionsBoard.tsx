import { groupPositions, heat, type PositionRow } from '../../lib/positionsView';
import { formatTradeLabel } from '../../lib/tradeSignals';

const rupees = (n: number) => {
  const r = Math.round(n);
  return `${r > 0 ? '+' : r < 0 ? '−' : ''}₹${Math.abs(r).toLocaleString('en-IN')}`;
};

/** Every stock on one screen. Colour is the result: stronger means a larger profit or loss. */
export default function PositionsBoard({ rows, largest, selected, onSelect, onExit, exiting }: {
  /** Already filtered and ordered. */
  rows: PositionRow[];
  /** Largest profit or loss in the session, so colours keep their meaning while filtering. */
  largest: number;
  selected: ReadonlySet<string> | null;
  onSelect: (symbol: string) => void;
  onExit?: (symbol: string, qty: number) => void;
  exiting?: ReadonlySet<string>;
}) {
  return (
    <div className="flex flex-col gap-3 p-3">
      {groupPositions(rows).map((g) => (
        <section key={g.label} aria-label={`${g.label} stocks`}>
          <h3 className="mb-1.5 flex items-baseline gap-2 text-[13px] font-semibold text-ink">
            {g.label} <span className="font-normal tabular-nums text-muted">{g.rows.length}</span>
            <span className={`tabular-nums ${g.total < 0 ? 'text-loss' : 'text-gain'}`}>{rupees(g.total)}</span>
          </h3>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(8.75rem,1fr))] gap-1.5">
            {g.rows.map((r) => {
              const canExit = !!onExit && r.isOpen && r.phase === 'live';
              const busy = exiting?.has(r.symbol) ?? false;
              const detail = r.locked ? 'Locked' : r.isOpen ? `${formatTradeLabel(r.side).label} ${r.qty.toLocaleString('en-IN')}` : g.label;
              return (
                <li key={r.symbol} className="group relative">
                  <button type="button" onClick={() => onSelect(r.symbol)} title={`${r.symbol}: open chart`}
                    style={{ backgroundColor: `color-mix(in srgb, var(--ui-${r.total < 0 ? 'loss' : 'gain'}) ${heat(r.total, largest)}%, var(--ui-surface))` }}
                    className={`block w-full rounded-lg px-2.5 py-1.5 text-left ring-inset hover:ring-2 hover:ring-ink/40 ${selected?.has(r.symbol) ? 'ring-2 ring-ink' : 'ring-1 ring-ink/5'}`}>
                    <span className="block truncate text-xs font-semibold text-ink">{r.symbol}</span>
                    <span className="flex items-baseline justify-between gap-1.5">
                      <span className="text-[15px] font-bold leading-6 tabular-nums text-ink">{rupees(r.total)}</span>
                      <span className="truncate text-xs text-ink/75">{detail}</span>
                    </span>
                  </button>
                  {canExit && (
                    <button type="button" disabled={busy} onClick={() => onExit(r.symbol, r.qty)} aria-label={`Exit ${r.symbol}`} title={`Square off ${r.symbol} (${r.qty} shares) now`}
                      className={`absolute bottom-1 right-1.5 rounded-md bg-surface px-2 py-0.5 text-xs font-semibold text-loss shadow-sm ring-1 ring-line hover:bg-loss-soft focus-visible:opacity-100 ${busy ? '' : 'opacity-0 group-hover:opacity-100'}`}>
                      {busy ? 'Exiting…' : 'Exit'}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
