import { boardSections, heat, type PositionRow } from '../../lib/positionsView';
import { formatTradeLabel } from '../../lib/tradeSignals';

const rupees = (n: number) => {
  const r = Math.round(n);
  return `${r > 0 ? '+' : r < 0 ? '−' : ''}₹${Math.abs(r).toLocaleString('en-IN')}`;
};
const tone = (n: number) => (n > 0 ? 'text-gain' : n < 0 ? 'text-loss' : 'text-muted');

interface Props {
  /** Already searched and ordered. */
  rows: PositionRow[];
  /** Live trading has begun, so simulation rows are practice results only. */
  live: boolean;
  selected: ReadonlySet<string> | null;
  onSelect: (symbol: string) => void;
  onExit?: (symbol: string, qty: number) => void;
  exiting?: ReadonlySet<string>;
}

/**
 * Every stock on one screen, loudest where money is at stake: real positions are
 * coloured tiles, practice results a plain list, and stocks with no result just names.
 */
export default function PositionsBoard({ rows, live, selected, onSelect, onExit, exiting }: Props) {
  const { main, practice, idle } = boardSections(rows, live);
  const largest = Math.max(0, ...main.flatMap((g) => g.rows.map((r) => Math.abs(r.total))));

  return (
    <div className="flex flex-col gap-7">
      {main.map((g) => (
        <section key={g.label} aria-label={`${g.label} stocks`}>
          <h3 className="mb-2.5 flex items-baseline gap-2 text-sm font-semibold text-ink">
            {g.label}<span className="font-normal tabular-nums text-muted">{g.rows.length}</span>
            {g.rows.length > 1 && <span className={`ml-auto tabular-nums ${tone(g.total)}`}>{rupees(g.total)}</span>}
          </h3>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-2">
            {g.rows.map((r) => {
              const canExit = !!onExit && r.isOpen && r.phase === 'live';
              const busy = exiting?.has(r.symbol) ?? false;
              return (
                <li key={r.symbol} className="group relative">
                  <button type="button" onClick={() => onSelect(r.symbol)} title={`${r.symbol}: open chart`}
                    style={{ backgroundColor: `color-mix(in srgb, var(--ui-${r.total < 0 ? 'loss' : 'gain'}) ${heat(r.total, largest)}%, var(--ui-surface))` }}
                    className={`block w-full rounded-xl px-3 py-2 text-left ring-inset hover:ring-2 hover:ring-ink/40 ${selected?.has(r.symbol) ? 'ring-2 ring-ink' : ''}`}>
                    <span className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="truncate font-semibold text-ink">{r.symbol}</span>
                      {r.isOpen && <span className="shrink-0 text-ink/70">{formatTradeLabel(r.side).label} {r.qty.toLocaleString('en-IN')}</span>}
                    </span>
                    <span className="mt-0.5 block whitespace-nowrap text-base font-bold leading-6 tabular-nums text-ink">{rupees(r.total)}</span>
                  </button>
                  {canExit && (
                    <button type="button" disabled={busy} onClick={() => onExit(r.symbol, r.qty)} aria-label={`Exit ${r.symbol}`} title={`Square off ${r.symbol} (${r.qty} shares) now`}
                      className={`absolute bottom-2 right-2 rounded-md bg-surface px-2 py-0.5 text-xs font-semibold text-loss shadow-sm ring-1 ring-line hover:bg-loss-soft focus-visible:opacity-100 ${busy ? '' : 'opacity-0 group-hover:opacity-100'}`}>
                      {busy ? 'Exiting…' : 'Exit'}
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {practice.rows.length > 0 && (
        <section aria-label="Simulation stocks">
          <h3 className="mb-1.5 flex items-baseline gap-2 text-sm font-semibold text-ink">
            Simulation<span className="font-normal tabular-nums text-muted">{practice.rows.length}</span>
            <span className="text-[13px] font-normal text-muted">Practice only, not in your P&amp;L</span>
            <span className="ml-auto font-medium tabular-nums text-secondary">{rupees(practice.total)}</span>
          </h3>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(12.5rem,1fr))] gap-x-8 border-t border-line pt-1.5">
            {practice.rows.map((r) => (
              <li key={r.symbol}>
                <button type="button" onClick={() => onSelect(r.symbol)} title={`${r.symbol}: open chart`}
                  className={`-mx-2 flex w-[calc(100%+1rem)] items-baseline justify-between gap-3 rounded-md px-2 py-1.5 text-[13px] hover:bg-surface ${selected?.has(r.symbol) ? 'bg-surface font-semibold' : ''}`}>
                  <span className="truncate text-secondary">{r.symbol}</span>
                  <span className={`whitespace-nowrap tabular-nums ${tone(r.total)}`}>{rupees(r.total)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {idle.length > 0 && (
        <section aria-label="Stocks with no result">
          <h3 className="mb-1.5 flex items-baseline gap-2 text-sm font-semibold text-ink">
            No profit or loss<span className="font-normal tabular-nums text-muted">{idle.length}</span>
          </h3>
          <ul className="flex flex-wrap gap-x-5 gap-y-1 border-t border-line pt-2.5 text-[13px]">
            {idle.map((r) => (
              <li key={r.symbol}>
                <button type="button" onClick={() => onSelect(r.symbol)} title={r.locked ? `${r.symbol}: locked for today` : `${r.symbol}: open chart`}
                  className="rounded text-muted hover:text-ink hover:underline">{r.symbol}</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
