import { useMemo, useState } from 'react';
import { formatMoney } from '../../lib/livePnlModel';
import { applyOrder, orderPositions, orderSignature, type PositionRow } from '../../lib/positionsView';

const RANK: { key: 'total'; dir: 'desc' } = { key: 'total', dir: 'desc' };
const RERANK_MS = 30000;

/**
 * Every stock in the session as one bar around zero, best to worst. The shape shows
 * whether a result comes from the whole book or from one or two stocks.
 * The positions table carries the same data for keyboard and screen-reader users.
 */
export default function PnlSpread({ rows, selected, onSelect }: {
  rows: PositionRow[]; selected: ReadonlySet<string> | null; onSelect: (symbol: string) => void;
}) {
  const [hovered, setHovered] = useState<string | null>(null);
  // Re-rank twice a minute, not on every tick
  const signature = `${orderSignature(rows, RANK)}|${Math.floor(Date.now() / RERANK_MS)}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const order = useMemo(() => orderPositions(rows, RANK), [signature]);
  const bars = applyOrder(rows, order);
  if (bars.length === 0) return null;

  const up = Math.max(0, ...bars.map((r) => r.total));
  const down = Math.max(0, ...bars.map((r) => -r.total));
  const range = up + down || 1;
  const zero = (up / range) * 100;
  const winning = bars.filter((r) => r.total > 0).length;
  const losing = bars.filter((r) => r.total < 0).length;
  const focus = bars.find((r) => r.symbol === hovered);

  return (
    <div>
      <div aria-hidden="true" className="relative flex h-16 items-stretch gap-[3px]" onMouseLeave={() => setHovered(null)}>
        <span className="pointer-events-none absolute inset-x-0 h-px bg-line" style={{ top: `${zero}%` }} />
        {bars.map((r) => {
          const size = (Math.abs(r.total) / range) * 100;
          const dim = hovered ? hovered !== r.symbol : selected != null && !selected.has(r.symbol);
          return (
            <button key={r.symbol} type="button" tabIndex={-1} onClick={() => onSelect(r.symbol)}
              onMouseEnter={() => setHovered(r.symbol)}
              className={`relative min-w-0 max-w-6 flex-1 transition-opacity ${dim ? 'opacity-30' : ''}`}>
              <span className={`absolute inset-x-0 min-h-[2px] rounded-[2px] ${r.total > 0 ? 'bg-gain' : r.total < 0 ? 'bg-loss' : 'bg-muted'}`}
                style={r.total >= 0 ? { bottom: `${100 - zero}%`, height: `${size}%` } : { top: `${zero}%`, height: `${size}%` }} />
            </button>
          );
        })}
      </div>
      <p className="mt-2 h-4 text-xs text-secondary">
        {focus ? (
          <><span className="font-semibold text-ink">{focus.symbol}</span>{' '}
            <span className={`tabular-nums ${focus.total < 0 ? 'text-loss' : 'text-gain'}`}>{formatMoney(focus.total)}</span></>
        ) : <><span className="text-gain">{winning} in profit</span>, <span className="text-loss">{losing} in loss</span></>}
      </p>
    </div>
  );
}
