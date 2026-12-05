import { useEffect, useState } from 'react';
import { adminApi, type DayReportSession } from '../../lib/adminApi';
import { EmptyState, LoadError, Spinner, brokerLabel, inputClass } from '../../components/admin/adminFormat';

const todayIst = () => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
/** HH:MM in IST: trade rows are already IST wall-clock strings; admin audit times are UTC instants. */
const istTime = (at: unknown) => {
  const s = String(at ?? '');
  return /(Z|[+-]\d\d:?\d\d)$/.test(s)
    ? new Date(s).toLocaleTimeString('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    : s.slice(11, 16);
};
const money = (n: number) => `${n < 0 ? '−' : ''}₹${Math.abs(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

/**
 * After the close: per live session, what filled, how far fills were from the
 * bar price, what did not fill, how each stock was exited, the day's P&L, the
 * alerts raised and every manual action. A row needing a look is outlined red.
 */
export default function AdminDayReportPage({ onOpenSession }: { onOpenSession: (id: string) => void }) {
  const [date, setDate] = useState(todayIst);
  const [rows, setRows] = useState<DayReportSession[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    setRows(null);
    setFailed(false);
    adminApi.getDayReport(date)
      .then((res) => { if (alive) setRows(res.data.sessions || []); })
      .catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [date, tick]);

  return (
    <div className="page-stack">
      <div className="flex items-center gap-2">
        <label htmlFor="day-report-date" className="text-[12px] font-medium text-muted">Trading day</label>
        <input id="day-report-date" type="date" value={date} max={todayIst()} onChange={(e) => setDate(e.target.value)} className={`${inputClass} w-auto`} />
      </div>
      {failed && <LoadError title="Could not load the day report" onRetry={() => setTick((n) => n + 1)} />}
      {!failed && rows == null && <div className="flex items-center gap-2 py-10 text-sm text-muted"><Spinner /> Loading…</div>}
      {rows && rows.length === 0 && <EmptyState title="No live trading on this day" />}
      {rows?.map((s) => {
        const attention = s.alerts.critical > 0 || s.orders.notFilled > 0 || (s.slippage.worstBps ?? 0) > 50;
        return (
          <div key={s.sessionId} className={`rounded-xl border bg-surface p-4 shadow-sm ${attention ? 'border-loss/40' : 'border-line'}`}>
            <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <button type="button" onClick={() => onOpenSession(s.sessionId)} className="text-left text-[15px] font-semibold text-ink hover:underline">
                {s.account || 'Unknown account'}
              </button>
              <span className="text-[12px] text-muted">{s.broker ? brokerLabel(s.broker as never) : '—'}</span>
              <span className="flex-1" />
              <span className={`font-mono text-[15px] font-semibold ${s.realizedPnl >= 0 ? 'text-gain' : 'text-loss'}`}>{money(s.realizedPnl)}</span>
            </div>
            <div className="mt-3 grid gap-3 text-[12px] sm:grid-cols-4">
              <div><p className="text-muted">Orders</p><p className="font-semibold">{s.orders.filled} filled · {s.orders.partial} partly · <span className={s.orders.notFilled ? 'text-loss' : ''}>{s.orders.notFilled} not filled</span></p></div>
              <div><p className="text-muted">Slippage vs bar</p><p className="font-semibold">{s.slippage.avgBps == null ? '—' : `avg ${s.slippage.avgBps} bps · worst ${s.slippage.worstBps} bps (${s.slippage.worst})`}</p></div>
              <div><p className="text-muted">Alerts</p><p className="font-semibold"><span className={s.alerts.critical ? 'text-loss' : ''}>{s.alerts.critical} critical</span> · {s.alerts.error} errors · {s.alerts.warning} warnings</p>
                {Object.keys(s.alerts.codes).length > 0 && <p className="mt-0.5 break-words text-muted">{Object.entries(s.alerts.codes).map(([c, n]) => `${c} ×${n}`).join(', ')}</p>}</div>
              <div><p className="text-muted">Manual actions</p><p className="font-semibold">{s.manualActions.length || 'None'}</p>
                {s.manualActions.map((m, i) => <p key={i} className="break-words text-muted">{istTime(m.at)} {m.by}: {m.action.replace(/_/g, ' ')} {m.detail ?? ''}</p>)}</div>
            </div>
            {s.exits.length > 0 && (
              <div className="mt-3 overflow-x-auto">
              <table className="w-full text-[12px]">
                <thead className="text-left text-muted"><tr><th className="py-1 pr-3">Exit</th><th className="pr-3">Side</th><th className="pr-3 text-right">Qty</th><th className="pr-3 text-right">Price</th><th className="pr-3">Reason</th><th className="text-right">P&amp;L</th></tr></thead>
                <tbody>
                  {s.exits.map((x, i) => (
                    <tr key={i} className="border-t border-line">
                      <td className="py-1 pr-3 font-semibold">{x.symbol} <span className="font-normal text-muted">{istTime(x.at)}</span></td>
                      <td className="pr-3">{x.side ?? '—'}</td>
                      <td className="pr-3 text-right font-mono">{x.qty}</td>
                      <td className="pr-3 text-right font-mono">{x.price ?? '—'}</td>
                      <td className="pr-3">{(x.reason ?? '').replace(/_/g, ' ').toLowerCase()}</td>
                      <td className={`whitespace-nowrap text-right font-mono ${x.realizedPnl >= 0 ? 'text-gain' : 'text-loss'}`}>{money(x.realizedPnl)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
