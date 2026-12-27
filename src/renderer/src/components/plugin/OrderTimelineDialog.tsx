import { useRef } from 'react';
import { AlertTriangle, ArrowRightLeft } from 'lucide-react';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import type { TimelineItem } from '../../lib/orderTimeline';
import { formatLogTime } from '../../lib/liveSessionModel';

const DOT: Record<TimelineItem['tone'], string> = {
  ok: 'bg-gain', warn: 'bg-attention', bad: 'bg-loss', neutral: 'bg-muted',
};

/** One stock's orders and alerts for the day, in the order given. */
export function OrderTimeline({ symbol, items }: { symbol: string; items: TimelineItem[] }) {
  if (items.length === 0) return <p className="text-sm text-muted">Nothing recorded for {symbol} in live trading yet.</p>;
  return (
          <ol className="space-y-3">
            {items.map((it, i) => (
              <li key={i} className="flex gap-3">
                <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${DOT[it.tone]}`} aria-hidden="true" />
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-[13px] font-semibold text-ink">
                    {it.kind === 'alert'
                      ? <AlertTriangle className="h-3.5 w-3.5 text-attention" aria-hidden="true" />
                      : <ArrowRightLeft className="h-3.5 w-3.5 text-muted" aria-hidden="true" />}
                    <span className="text-[12px] font-normal tabular-nums text-muted">{formatLogTime(it.ms)}</span>
                    {it.title}
                  </p>
                  {it.detail && <p className="text-[12px] text-secondary">{it.detail}</p>}
                </div>
              </li>
            ))}
          </ol>
  );
}

/** One stock's orders and alerts for the day, oldest first. */
export default function OrderTimelineDialog({ symbol, items, onClose }: { symbol: string; items: TimelineItem[]; onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useDialogFocus(true, ref, closeRef, onClose);
  return (
    <div className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4 backdrop-blur-sm"
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby="timeline-title"
        className="animate-scale-in max-h-[80vh] w-full max-w-lg overflow-y-auto rounded-xl border border-line bg-surface p-5 shadow-xl">
        <h3 id="timeline-title" className="text-[15px] font-semibold text-ink">{symbol} today</h3>
        <div className="mt-4"><OrderTimeline symbol={symbol} items={items} /></div>
        <button ref={closeRef} type="button" onClick={onClose}
          className="mt-5 w-full rounded-lg border border-line px-3 py-2 text-sm font-semibold text-secondary hover:bg-subtle">Close</button>
      </div>
    </div>
  );
}
