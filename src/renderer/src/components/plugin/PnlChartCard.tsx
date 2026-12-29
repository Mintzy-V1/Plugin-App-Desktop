import { useMemo, type ReactNode } from 'react';
import SessionTradingChart from './SessionTradingChart';
import { bucketForCandles, downsamplePoints, formatAxisTick, formatMoney, type CandleMinutes, type ChartType, type PnlPoint } from '../../lib/livePnlModel';

interface Props {
  kind: 'live' | 'simulation';
  points: PnlPoint[];
  chartType: ChartType;
  candleMinutes: CandleMinutes;
  /** Chart type and candle length buttons, repeated in the enlarged view. */
  controls: ReactNode;
  /** The result to headline; null while unknown. */
  total: number | null;
  /** Extra line of figures, such as booked and open. */
  detail?: string;
  /** When live trading began. */
  since?: number | null;
  /** The session is over, so nothing more will arrive. */
  ended: boolean;
  /** The whole session is still in simulation. */
  running?: boolean;
  /** Another chart shares the page, so take only part of the height. */
  shared: boolean;
}

const tone = (n: number | null) => (n == null || n === 0 ? 'text-ink' : n < 0 ? 'text-loss' : 'text-gain');

/** One phase of the session with its own scale, time range and result. */
export default function PnlChartCard({ kind, points, chartType, candleMinutes, controls, total, detail, since, running, ended, shared }: Props) {
  const practice = kind === 'simulation';
  const line = useMemo(() => downsamplePoints(points).map((p) => ({ ts: p.ts, value: p.total })), [points]);
  const candles = useMemo(() => bucketForCandles(points, candleMinutes), [points, candleMinutes]);
  const enough = line.length > 1;
  const from = since ?? points[0]?.ts;
  const to = points[points.length - 1]?.ts;
  const clock = (ts: number) => formatAxisTick(ts, 0);

  const height = !shared ? 'h-[clamp(18rem,calc(100vh-29rem),40rem)]'
    : practice ? 'h-36' : 'h-[clamp(15rem,calc(100vh-42rem),32rem)]';

  const header = (
    <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
      <h3 className="text-sm font-semibold text-ink">{practice ? 'Simulation' : 'Live'}</h3>
      <p className={`whitespace-nowrap font-semibold tabular-nums ${practice ? 'text-sm text-info' : `text-xl ${tone(total)}`}`}>
        {total == null ? '—' : formatMoney(total)}
      </p>
      <p className="text-xs tabular-nums text-muted">
        {practice
          ? `${from != null && to != null ? `${clock(from)} to ${clock(to)}. ` : ''}${running ? 'Practice only, no real money' : 'Practice only, not in your P&L'}`
          : [from != null && `Since ${clock(from)}`, detail].filter(Boolean).join('. ')}
      </p>
    </div>
  );

  return (
    <section aria-label={practice ? 'Simulation chart' : 'Live chart'} className="min-w-0 rounded-xl border border-line bg-surface p-4">
      {enough ? (
        <SessionTradingChart mode={chartType} line={line} candles={candles} candleMinutes={candleMinutes} controls={controls} practice={practice} height={height} header={header} />
      ) : (
        <>
          {header}
          <p className="mt-3 rounded-lg bg-subtle px-4 py-10 text-center text-[13px] text-secondary">
            {ended ? `No ${kind} chart was recorded.` : `The chart starts here after the first few ${practice ? 'simulation' : 'live'} updates.`}
          </p>
        </>
      )}
    </section>
  );
}
