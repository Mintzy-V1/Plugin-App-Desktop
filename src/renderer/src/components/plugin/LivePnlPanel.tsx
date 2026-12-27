export { livePnlPollMs } from '../../lib/livePnlModel';
export type { SymbolRow, LogTickerHint } from '../../lib/livePnlModel';
import {
  type PnlPoint,
  type SymbolRow,
  type LogTickerHint,
  livePnlPollMs,
  type ChartType,
  parseChartTimeMs,
  isPlausibleTs,
  roundTs,
  mergeBySecond,
  bucketForCandles,
  formatAxisTick,
  formatMoney,
  normalizeSymbols,
  symbolNet,
  snapshotPoint,
  buildSyncedSeries,
  inferLiveStartedAt,
  parseSessionLiveStart,
  resolveLogSimulation,
  tickerPhaseMap,
  tickerPhaseFor,
  sumSimClosePnl,
  tickersFromLogs,
  mergeSymbolMaps,
  overlaySimClosePnl
} from '../../lib/livePnlModel';
import { createPortal } from 'react-dom';
import { SessionResult } from './SessionResult';
import { useState, useEffect, useRef, useMemo, type ReactNode } from 'react';
import { Activity, LineChart as LineIcon, CandlestickChart } from 'lucide-react';
import { useSessionDataSource } from '../../context/SessionDataSourceContext';
import { isAfterMarketCloseIST } from '../../lib/brokerCash';
import { loadLivePnlHistory } from '../../lib/livePnlHistory';

import TickerScopeDropdown, { formatTickerScopeLabel } from './TickerScopeDropdown';
import SessionTradingChart from './SessionTradingChart';
import PositionsTable from './PositionsTable';
import type { PositionRow } from '../../lib/positionsView';

interface Props {
  summaryHost?: HTMLElement | null;
  /** Formatted free cash, shown beside the session result. */
  freeCash: string;
  /** Stocks the engine locked for the day (upper case). */
  lockedSymbols?: ReadonlySet<string>;
  /** The Chart tab's panel, and whether that tab is open. */
  chartHost: HTMLElement | null;
  chartOpen: boolean;
  /** A stock was picked: show the Chart tab. */
  onOpenChart: () => void;
  /** Orders and alerts for one stock, shown beside its chart. */
  renderActivity?: (symbol: string) => ReactNode;
  sessionId: string;
  logRows?: LogTickerHint[];
  /** Epoch ms when simulation handed off to live trading. */
  liveStartedAtMs?: number | null;
  /** 12:59 IST sim-close rows (same P&amp;L as the trade log overlay). */
  simCloseRows?: Array<{ symbol: string; pnl: string | number }>;
  /** Ended session: its P&L no longer changes, so poll rarely. */
  readOnly?: boolean;
  /** Owner of a live session: an Exit button on each open position. */
  onExitSymbol?: (symbol: string, qty: number) => void;
  /** Symbols with an exit request in flight (button shows busy). */
  exitingSymbols?: ReadonlySet<string>;
}

function sumNet(symbols: Iterable<string>, map: Record<string, SymbolRow>) {
  let realized = 0;
  let unrealized = 0;
  for (const sym of symbols) {
    const part = symbolNet(map[sym]);
    realized += part.realized;
    unrealized += part.unrealized;
  }
  return { total: realized + unrealized, realized, unrealized };
}

export default function LivePnlPanel({ sessionId, logRows, liveStartedAtMs, simCloseRows, readOnly = false, summaryHost, freeCash, lockedSymbols, renderActivity, chartHost, chartOpen, onOpenChart, onExitSymbol, exitingSymbols }: Props) {
  const source = useSessionDataSource();
  const pyramidFlow = source.supportsPyramidPnl();
  const [totalPnl, setTotalPnl] = useState(0);
  const [realizedPnl, setRealizedPnl] = useState(0);
  const [unrealizedPnl, setUnrealizedPnl] = useState(0);
  const [symbols, setSymbols] = useState<Record<string, SymbolRow>>({});
  const [snapshots, setSnapshots] = useState<PnlPoint[]>([]);
  const [livePoint, setLivePoint] = useState<PnlPoint | null>(null);
  const [stopped, setStopped] = useState(false);
  const [ready, setReady] = useState(false);
  const [connected, setConnected] = useState(true);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [chartType, setChartType] = useState<ChartType>('area');
  const [sessionLiveAt, setSessionLiveAt] = useState<number | null>(null);
  const [selectedTickers, setSelectedTickers] = useState<string[] | null>(null);
  const [historyLoaded, setHistoryLoaded] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const readOnlyRef = useRef(readOnly);
  readOnlyRef.current = readOnly;
  const lastSampledRef = useRef(0);
  const seededRef = useRef(false);
  const liveBookResetRef = useRef(false);
  const liveAtRef = useRef<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    lastSampledRef.current = 0;
    seededRef.current = false;
    liveBookResetRef.current = false;
    setSnapshots([]);
    setLivePoint(null);
    setSessionLiveAt(null);
    setSelectedTickers(null);
    setSymbols({});
    setTotalPnl(0);
    setRealizedPnl(0);
    setUnrealizedPnl(0);
    setStopped(false);
    setReady(false);
    setLastUpdated(null);
    setConnected(true);
    setHistoryLoaded(false);

    const applySnapshot = (point: PnlPoint, markReady = true) => {
      setTotalPnl(point.total);
      setRealizedPnl(point.realized);
      setUnrealizedPnl(point.unrealized);
      if (point.symbols && Object.keys(point.symbols).length > 0) {
        setSymbols((prev) => mergeSymbolMaps(prev, point.symbols));
      }
      if (markReady) {
        setReady(true);
        setLastUpdated(new Date(point.ts));
      }
    };

    const loadHistory = () => {
      loadLivePnlHistory(source, sessionId).then((data) => {
        if (cancelled || !data?.snapshots?.length) return;
        const points = data.snapshots
          .map(snapshotPoint)
          .filter((p): p is PnlPoint => p != null);
        if (points.length === 0) {
          setSnapshots([]);
          return;
        }
        setSnapshots(mergeBySecond([], points));
        const last = points[points.length - 1];
        const liveAtNow = liveAtRef.current;
        const lastIsPreLive = liveAtNow != null && last != null && last.ts < liveAtNow;
        if (last && !lastIsPreLive && !seededRef.current) {
          seededRef.current = true;
          applySnapshot(last);
        } else if (last && !lastIsPreLive) {
          setSymbols((prev) => {
            if (Object.keys(prev).length > 0) return mergeSymbolMaps(prev, last.symbols);
            return last.symbols && Object.keys(last.symbols).length > 0 ? last.symbols : prev;
          });
        }
      }).catch(() => {}).finally(() => {
        if (!cancelled) setHistoryLoaded(true);
      });
    };

    loadHistory();
    const historyRefresh = setInterval(loadHistory, 30000);

    source.getSessionById(sessionId).then((res) => {
      if (cancelled) return;
      const ms = parseSessionLiveStart(res.data);
      if (ms != null) setSessionLiveAt(ms);
    }).catch(() => {});

    let stoppedSeen = false;
    let failures = 0;
    const pollLivePnl = async () => {
      try {
        const res = await source.getLivePnl(sessionId);
        if (cancelled) return;
        failures = 0;
        setConnected(true);
        if (res.data.ready && res.data.data) {
          seededRef.current = true;
          setReady(true);
          setTotalPnl(res.data.data.total_pnl);
          setRealizedPnl(res.data.data.realized_pnl);
          setUnrealizedPnl(res.data.data.live_unrealized_pnl);
          const liveSymbols = normalizeSymbols(res.data.data.symbols);
          const engineTs = parseChartTimeMs(res.data.data.ts);
          const ts = engineTs != null && isPlausibleTs(engineTs) ? engineTs : null;
          const liveAtNow = liveAtRef.current;
          const sampleIsLive = liveAtNow != null && (ts == null || ts >= liveAtNow);
          if (Object.keys(liveSymbols).length > 0) {
            if (sampleIsLive && !liveBookResetRef.current) {
              liveBookResetRef.current = true;
              setSymbols(liveSymbols);
            } else {
              setSymbols((prev) => mergeSymbolMaps(prev, liveSymbols));
            }
          }
          setLastUpdated(ts != null ? new Date(ts) : new Date());
          if (ts != null && ts - lastSampledRef.current >= 2000) {
            lastSampledRef.current = ts;
            setLivePoint({
              ts: roundTs(ts),
              total: res.data.data.total_pnl,
              realized: res.data.data.realized_pnl,
              unrealized: res.data.data.live_unrealized_pnl,
              symbols: liveSymbols,
            });
          }
        }
        if (res.data.stopped) {
          stoppedSeen = true;
          setStopped(true);
        }
      } catch {
        failures += 1;
        if (!cancelled) setConnected(false);
      } finally {
        if (!cancelled) {
          const delay = livePnlPollMs({ viewOnly: source.viewOnly, readOnly: readOnlyRef.current, stopped: stoppedSeen, failures });
          intervalRef.current = setTimeout(pollLivePnl, delay);
        }
      }
    };
    pollLivePnl();

    return () => {
      cancelled = true;
      clearTimeout(intervalRef.current);
      clearInterval(historyRefresh);
    };
  }, [sessionId]);

  const liveAt = inferLiveStartedAt(liveStartedAtMs ?? sessionLiveAt, logRows);
  liveAtRef.current = liveAt;
  const tickerPhases = useMemo(() => tickerPhaseMap(logRows, liveAt), [logRows, liveAt]);
  const logTickers = useMemo(
    () => tickersFromLogs(logRows, (row) => liveAt == null || resolveLogSimulation(row, liveAt)),
    [logRows, liveAt],
  );
  const liveLogTickers = useMemo(
    () => tickersFromLogs(logRows, (row) => liveAt != null && !resolveLogSimulation(row, liveAt)),
    [logRows, liveAt],
  );
  const tickerMap = useMemo(() => {
    if (liveAt == null) {
      return overlaySimClosePnl(
        mergeSymbolMaps(
          logTickers,
          snapshots[snapshots.length - 1]?.symbols,
          livePoint?.symbols,
          symbols,
        ),
        simCloseRows,
        tickerPhases,
        pyramidFlow,
      );
    }
    const preLive = snapshots.filter((p) => p.ts < liveAt);
    const postLive = snapshots.filter((p) => p.ts >= liveAt);
    const simBook = overlaySimClosePnl(
      mergeSymbolMaps(logTickers, preLive[preLive.length - 1]?.symbols),
      simCloseRows,
      tickerPhases,
      pyramidFlow,
    );
    const liveBook = mergeSymbolMaps(
      postLive[postLive.length - 1]?.symbols,
      livePoint && livePoint.ts >= liveAt ? livePoint.symbols : undefined,
      liveBookResetRef.current ? symbols : undefined,
    );
    const names = new Set([
      ...Object.keys(simBook),
      ...Object.keys(liveBook),
      ...Object.keys(tickerPhases),
    ]);
    const out: Record<string, SymbolRow> = {};
    for (const sym of names) {
      if (tickerPhaseFor(sym, tickerPhases, pyramidFlow) === 'live') {
        const logged = liveLogTickers[sym];
        const base = liveBook[sym] ?? {
          unrealized_pnl: 0,
          realized_pnl: 0,
          side: logged?.side ?? simBook[sym]?.side,
        };
        out[sym] = {
          ...base,
          qty: logged && Number.isFinite(logged.qty as number) ? logged.qty : base.qty,
          side: logged?.side || base.side,
        };
      } else if (simBook[sym] || logTickers[sym]) {
        const logged = logTickers[sym];
        const base = simBook[sym] ?? logged;
        out[sym] = {
          ...base!,
          qty: logged && Number.isFinite(logged.qty as number) ? logged.qty : base?.qty,
          side: logged?.side || base?.side,
        };
      }
    }
    return out;
  }, [logTickers, liveLogTickers, livePoint, snapshots, symbols, simCloseRows, tickerPhases, liveAt, pyramidFlow]);
  const tickerList = useMemo(
    () => Object.entries(tickerMap).sort((a, b) => a[0].localeCompare(b[0])),
    [tickerMap],
  );
  const tickerNames = useMemo(() => tickerList.map(([s]) => s), [tickerList]);
  const selectedSet = useMemo(() => {
    if (selectedTickers == null || selectedTickers.length === 0) return null;
    const available = new Set(tickerNames);
    const picked = selectedTickers.filter((s) => available.has(s)).sort((a, b) => a.localeCompare(b));
    if (picked.length === 0 || picked.length === tickerNames.length) return null;
    return new Set(picked);
  }, [selectedTickers, tickerNames]);
  const scopeLabel = formatTickerScopeLabel(selectedSet ? [...selectedSet] : null, tickerNames.length);

  const chartHistory = useMemo(() => {
    // While chart history is still loading and no live point exists yet, hold
    // the graph instead of falling back to trade logs (sparse rows would draw
    // a wrong curve). The log fallback still works once history has genuinely
    // returned empty (pre-snapshot sessions).
    if (!historyLoaded && !livePoint && snapshots.length === 0) return [];
    return buildSyncedSeries(logRows, snapshots, livePoint, liveAt, selectedSet);
  }, [historyLoaded, logRows, snapshots, livePoint, liveAt, selectedSet]);
  const spanMs = chartHistory.length > 1
    ? chartHistory[chartHistory.length - 1].ts - chartHistory[0].ts
    : 0;
  const candleData = useMemo(
    () => bucketForCandles(chartHistory, liveAt).map((c) => ({
      ts: c.ts,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
    })),
    [chartHistory, liveAt],
  );
  const linePoints = useMemo(
    () => chartHistory.map((p) => ({ ts: p.ts, value: p.total })),
    [chartHistory],
  );
  const simEndPoint = useMemo(() => {
    if (liveAt == null) return null;
    let last: PnlPoint | null = null;
    for (const p of chartHistory) {
      if (p.ts <= liveAt) last = p;
    }
    return last;
  }, [chartHistory, liveAt]);
  const simCloseTotal = useMemo(
    () => sumSimClosePnl(simCloseRows, selectedSet),
    [simCloseRows, selectedSet],
  );
  const simPnl = simCloseTotal ?? simEndPoint?.total ?? null;
  const liveEndPoint = useMemo(() => {
    if (chartHistory.length === 0) return null;
    if (liveAt == null) return chartHistory[chartHistory.length - 1];
    const livePts = chartHistory.filter((p) => p.ts >= liveAt);
    return livePts.length ? livePts[livePts.length - 1] : null;
  }, [chartHistory, liveAt]);

  // Header figures: always the whole session, whatever is selected below.
  const bookTotals = useMemo(() => {
    const reported = { total: totalPnl, realized: realizedPnl, unrealized: unrealizedPnl };
    if (liveAt != null) return reported;
    const held = sumNet(Object.keys(tickerMap), tickerMap);
    return totalPnl === 0 && held.total !== 0 ? held : reported;
  }, [totalPnl, realizedPnl, unrealizedPnl, tickerMap, liveAt]);
  const scopeTotals = selectedSet ? sumNet(selectedSet, tickerMap) : bookTotals;

  const ended = readOnly || stopped;
  const rows: PositionRow[] = tickerList.map(([symbol, data]) => {
    const net = symbolNet(data);
    const phase = tickerPhaseFor(symbol, tickerPhases, pyramidFlow);
    const qty = Math.abs(Number(data.qty ?? 0)) || 0;
    return {
      symbol, side: data.side, qty, phase,
      booked: net.realized, open: net.unrealized, total: net.total,
      // The quantity comes from the last log row, so an ended session can still report one
      // for a position whose result is fully booked.
      isOpen: Number.isFinite(qty) && qty > 0 && (liveAt == null || phase === 'live') && !(ended && net.unrealized === 0),
      locked: lockedSymbols?.has(symbol.replace(/-EQ$/, '')),
    };
  });
  const solo = selectedSet?.size === 1 ? [...selectedSet][0] : null;
  const soloRow = rows.find((r) => r.symbol === solo);
  const openSymbol = (symbol: string) => { setSelectedTickers([symbol]); onOpenChart(); };
  const hasFigures = ready || chartHistory.length > 0 || tickerList.length > 0;
  const placeholder = !hasFigures;
  const marketClosed = isAfterMarketCloseIST();

  const summary = (
    <SessionResult total={bookTotals.total} booked={bookTotals.realized} open={bookTotals.unrealized}
      freeCash={freeCash} format={formatMoney} unavailable={placeholder} />
  );

  const notices = (
    <>
      {/* The owner's top bar already shows a market clock */}
      {source.viewOnly && !ended && marketClosed && hasFigures && (
        <p className="text-[13px] text-secondary">Market is closed. These are the last figures from this session.</p>
      )}
      {!stopped && !connected && (
        <div className="rounded-xl border border-attention/25 bg-attention-soft px-4 py-2.5 text-sm font-medium text-attention">
          Connection lost — retrying… {lastUpdated && `Last update ${lastUpdated.toLocaleTimeString('en-IN')}`}
        </div>
      )}
      {!stopped && connected && placeholder && (
        <div className="flex items-center gap-2 rounded-xl border border-brand/25 bg-info-soft px-4 py-2.5 text-sm font-medium text-info">
          <Activity className="h-4 w-4 animate-pulse" aria-hidden="true" />
          Waiting for the first P&amp;L update…
        </div>
      )}
    </>
  );

  const showActivity = solo != null && renderActivity != null;
  const chart = (
    <div className="flex flex-col gap-3">
      {notices}
      <div className={`grid items-start gap-4 ${showActivity ? '@min-[1000px]:grid-cols-[minmax(0,1fr)_20rem]' : ''}`}>
        <section aria-label="P&L detail" className="min-w-0 rounded-xl border border-line bg-surface p-4">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-baseline gap-3">
                <h2 className="truncate text-base font-semibold text-ink">{selectedSet ? scopeLabel : 'All stocks'}</h2>
                {soloRow && !stopped && onExitSymbol && soloRow.isOpen && soloRow.phase === 'live' && (
                  <button type="button" disabled={exitingSymbols?.has(soloRow.symbol)} onClick={() => onExitSymbol(soloRow.symbol, soloRow.qty)}
                    className="shrink-0 rounded-md border border-line px-2.5 py-1 text-xs font-semibold text-loss hover:bg-loss-soft disabled:opacity-50">
                    {exitingSymbols?.has(soloRow.symbol) ? 'Exiting…' : 'Exit position'}
                  </button>
                )}
                {selectedSet && (
                  <button type="button" onClick={() => setSelectedTickers(null)} className="shrink-0 text-xs font-semibold text-brand hover:underline">Show all</button>
                )}
              </div>
              <p className={`mt-1 text-xl font-semibold tabular-nums ${placeholder ? 'text-muted' : scopeTotals.total < 0 ? 'text-loss' : 'text-gain'}`}>
                {placeholder ? '—' : formatMoney(scopeTotals.total)}
              </p>
              {!placeholder && selectedSet && (
                <p className="mt-1 text-xs tabular-nums text-secondary">
                  {formatMoney(scopeTotals.realized)} booked, {formatMoney(scopeTotals.unrealized)} open
                </p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <TickerScopeDropdown
                tickers={tickerList.map(([symbol, row]) => ({
                  symbol,
                  pnl: symbolNet(row).total,
                  phase: tickerPhaseFor(symbol, tickerPhases, pyramidFlow),
                }))}
                selected={selectedSet ? [...selectedSet] : null}
                onChange={setSelectedTickers}
              />
              <div role="group" aria-label="Chart type" className="flex gap-1 rounded-lg bg-subtle p-0.5">
                <button type="button" onClick={() => setChartType('area')}
                  aria-pressed={chartType === 'area'}
                  className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${
                    chartType === 'area' ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-secondary'
                  }`}>
                  <LineIcon className="h-3.5 w-3.5" aria-hidden="true" /> Line
                </button>
                <button type="button" onClick={() => setChartType('candle')}
                  aria-pressed={chartType === 'candle'}
                  className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 ${
                    chartType === 'candle' ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-secondary'
                  }`}>
                  <CandlestickChart className="h-3.5 w-3.5" aria-hidden="true" /> Candle
                </button>
              </div>
            </div>
          </div>

          {liveAt != null && (
            <p className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs tabular-nums text-secondary">
              <span>Live since {formatAxisTick(liveAt, spanMs)}</span>
              {simPnl != null && <span>Simulation {formatMoney(simPnl)}</span>}
              {liveEndPoint && <span>Live {formatMoney(liveEndPoint.total)}</span>}
            </p>
          )}

          {(chartType === 'candle' ? candleData.length > 1 : linePoints.length > 1) ? (
            <SessionTradingChart
              mode={chartType}
              line={linePoints}
              candles={candleData}
              liveAt={liveAt}
            />
          ) : (
            <p className="rounded-xl bg-subtle px-4 py-10 text-center text-sm text-muted">
              {tickerList.length === 0
                ? 'The chart appears here as soon as a ticker reports P&L.'
                : `Not enough samples yet for ${scopeLabel}.`}
            </p>
          )}
        </section>
        {showActivity && (
          <section aria-label={`${solo} orders and alerts`} className="min-w-0 rounded-xl border border-line bg-surface p-4">
            <h2 className="mb-3 text-[13px] font-semibold text-ink">Orders and alerts</h2>
            <div className="max-h-[32rem] overflow-y-auto">{renderActivity(solo)}</div>
          </section>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex flex-col gap-3">
      {summaryHost ? createPortal(summary, summaryHost) : summary}
      {/* Drawn only while its tab is open: a chart sized inside a hidden tab opens blank or badly zoomed. */}
      {chartHost && chartOpen && createPortal(chart, chartHost)}
      {notices}
      <PositionsTable rows={rows} live={liveAt != null} ended={ended} selected={selectedSet} onSelect={openSymbol}
        onExit={stopped ? undefined : onExitSymbol} exiting={exitingSymbols} />
    </div>
  );
}
