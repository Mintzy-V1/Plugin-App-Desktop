import { CandlestickChart, LineChart } from 'lucide-react';
import { CANDLE_MINUTES, type CandleMinutes, type ChartType } from '../../lib/livePnlModel';

const KEY = 'mintzy.session.candleMinutes';
export const readCandleMinutes = (): CandleMinutes => {
  try { return CANDLE_MINUTES.find((m) => String(m) === localStorage.getItem(KEY)) ?? 5; } catch { return 5; }
};
export const saveCandleMinutes = (minutes: CandleMinutes) => {
  try { localStorage.setItem(KEY, String(minutes)); } catch { /* ignore */ }
};

const button = (on: boolean) => `flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${
  on ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-secondary'}`;

/** Line or candles, and how long each candle is. */
export default function ChartControls({ type, onType, minutes, onMinutes }: {
  type: ChartType;
  onType: (type: ChartType) => void;
  minutes: CandleMinutes;
  onMinutes: (minutes: CandleMinutes) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {type === 'candle' && (
        <div role="group" aria-label="Candle length" className="flex gap-0.5 rounded-lg bg-subtle p-0.5">
          {CANDLE_MINUTES.map((m) => (
            <button key={m} type="button" aria-pressed={minutes === m} aria-label={`${m} minute candles`} onClick={() => onMinutes(m)}
              className={`tabular-nums ${button(minutes === m)}`}>{m}m</button>
          ))}
        </div>
      )}
      <div role="group" aria-label="Chart type" className="flex gap-0.5 rounded-lg bg-subtle p-0.5">
        <button type="button" aria-pressed={type === 'area'} onClick={() => onType('area')} className={button(type === 'area')}>
          <LineChart className="h-3.5 w-3.5" aria-hidden="true" /> Line
        </button>
        <button type="button" aria-pressed={type === 'candle'} onClick={() => onType('candle')} className={button(type === 'candle')}>
          <CandlestickChart className="h-3.5 w-3.5" aria-hidden="true" /> Candle
        </button>
      </div>
    </div>
  );
}
