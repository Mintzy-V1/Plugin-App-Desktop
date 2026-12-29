import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import {
  createChart,
  CandlestickSeries,
  BaselineSeries,
  ColorType,
  CrosshairMode,
  LineStyle,
  TickMarkType,
  type IChartApi,
  type ISeriesApi,
  type ITimeScaleApi,
  type UTCTimestamp,
  type Time,
  type Logical,
} from 'lightweight-charts';
import { ZoomIn, ZoomOut, Maximize2, Minimize2 } from 'lucide-react';

const themeColor = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(`--ui-${name}`).trim();
const IST = 'Asia/Kolkata';
const MAX_CANDLE_SPACING = 48;

/** Real money is green above zero and red below; practice is one calm colour, so the two are never confused. */
const lineColors = (practice: boolean) => {
  const up = themeColor(practice ? 'info' : 'gain'), down = themeColor(practice ? 'info' : 'loss');
  const strong = practice ? '26' : '40';
  return {
    topLineColor: up, topFillColor1: `${up}${strong}`, topFillColor2: `${up}05`,
    bottomLineColor: down, bottomFillColor1: `${down}05`, bottomFillColor2: `${down}${strong}`,
  };
};
const candleColors = (practice: boolean) => {
  const up = themeColor(practice ? 'info' : 'gain'), down = themeColor(practice ? 'info' : 'loss');
  // Practice candles: hollow when rising, filled when falling
  return { upColor: practice ? themeColor('surface') : up, downColor: down, borderUpColor: up, borderDownColor: down, wickUpColor: up, wickDownColor: down };
};

export interface ChartLinePoint {
  ts: number;
  value: number;
}

export interface ChartCandle {
  ts: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

interface Props {
  mode: 'area' | 'candle';
  line: ChartLinePoint[];
  candles: ChartCandle[];
  /** Candle length: changing it shows the whole range again. */
  candleMinutes: number;
  /** Shown in the enlarged view, which covers the page's own controls. */
  controls: ReactNode;
  practice?: boolean;
  /** Height class of the plot. */
  height: string;
  /** Title and figures, shown beside the zoom buttons and in the full-window view. */
  header: ReactNode;
}

function asUtc(tsMs: number): UTCTimestamp {
  return Math.floor(tsMs / 1000) as UTCTimestamp;
}

function formatIstClock(time: Time, withSeconds = false): string {
  const sec = typeof time === 'number' ? time : 0;
  const opts: Intl.DateTimeFormatOptions = {
    timeZone: IST,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  };
  if (withSeconds) opts.second = '2-digit';
  return new Date(sec * 1000).toLocaleTimeString('en-IN', opts);
}

function formatIstTick(time: Time, tickMarkType: TickMarkType): string {
  const sec = typeof time === 'number' ? time : 0;
  const d = new Date(sec * 1000);
  if (tickMarkType === TickMarkType.Year) {
    return d.toLocaleDateString('en-IN', { timeZone: IST, year: 'numeric' });
  }
  if (tickMarkType === TickMarkType.Month) {
    return d.toLocaleDateString('en-IN', { timeZone: IST, month: 'short' });
  }
  if (tickMarkType === TickMarkType.DayOfMonth) {
    return d.toLocaleDateString('en-IN', { timeZone: IST, day: 'numeric', month: 'short' });
  }
  return formatIstClock(time, tickMarkType === TickMarkType.TimeWithSeconds);
}

function formatPnl(value: number): string {
  const sign = value > 0 ? '+' : value < 0 ? '−' : '';
  return `${sign}₹${Math.abs(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function uniqueTimes<T extends { time: UTCTimestamp }>(rows: T[]): T[] {
  const byTime = new Map<number, T>();
  for (const row of rows) byTime.set(row.time as number, row);
  return Array.from(byTime.values()).sort((a, b) => (a.time as number) - (b.time as number));
}

export default function SessionTradingChart({ mode, line, candles, candleMinutes, controls, practice = false, height, header }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const seriesRef = useRef<ISeriesApi<'Baseline'> | ISeriesApi<'Candlestick'> | null>(null);
  const barCountRef = useRef(0);
  const clampingRef = useRef(false);
  const frameRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);

  const applyData = (
    series: ISeriesApi<'Baseline'> | ISeriesApi<'Candlestick'>,
    nextMode: 'area' | 'candle',
    nextLine: ChartLinePoint[],
    nextCandles: ChartCandle[],
  ) => {
    if (nextMode === 'candle') {
      const rows = uniqueTimes(nextCandles.map((c) => ({
        time: asUtc(c.ts),
        open: c.open,
        high: Math.max(c.high, c.open, c.close),
        low: Math.min(c.low, c.open, c.close),
        close: c.close,
      })));
      barCountRef.current = rows.length;
      (series as ISeriesApi<'Candlestick'>).setData(rows);
      return;
    }
    const rows = uniqueTimes(nextLine.map((p) => ({
      time: asUtc(p.ts),
      value: p.value,
    })));
    barCountRef.current = rows.length;
    (series as ISeriesApi<'Baseline'>).setData(rows);
  };

  /**
   * The right end of the chart. A few long candles would stretch into slabs across the
   * window, so they start from the left at a sensible width with room for more to come.
   */
  const lastSlot = (ts: ITimeScaleApi<Time>) => {
    const last = barCountRef.current - 1;
    return mode === 'candle' ? Math.max(last, Math.floor(ts.width() / MAX_CANDLE_SPACING) - 1) : last;
  };

  const setRange = (ts: ITimeScaleApi<Time>, from: number, to: number) => {
    clampingRef.current = true;
    ts.setVisibleLogicalRange({ from: from as Logical, to: to as Logical });
    clampingRef.current = false;
  };

  const showAll = (ts: ITimeScaleApi<Time>) => {
    const last = lastSlot(ts);
    if (last > barCountRef.current - 1) { setRange(ts, 0, last); return; }
    clampingRef.current = true;
    ts.fitContent();
    clampingRef.current = false;
  };

  const clampVisibleRange = (ts: ITimeScaleApi<Time>) => {
    if (clampingRef.current || barCountRef.current < 2) return;
    const range = ts.getVisibleLogicalRange();
    if (!range) return;
    const last = lastSlot(ts);
    const span = range.to - range.from;
    if (!Number.isFinite(span) || span <= 0 || span > last) { showAll(ts); return; }
    const width = Math.max(span, Math.min(4, last));
    const from = Math.min(Math.max(0, (range.from + range.to - width) / 2), last - width);
    if (Math.abs(from - range.from) > 0.02 || Math.abs(from + width - range.to) > 0.02) setRange(ts, from, from + width);
  };

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    const chart = createChart(el, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: themeColor('surface') },
        textColor: themeColor('secondary'),
        fontFamily: 'Plus Jakarta Sans, ui-sans-serif, system-ui, sans-serif',
        fontSize: 11,
        attributionLogo: false,
      },
      grid: {
        vertLines: { visible: false },
        horzLines: { color: themeColor('line') },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: themeColor('muted'), width: 1, style: LineStyle.Dashed, labelBackgroundColor: themeColor('primary') },
        horzLine: { color: themeColor('muted'), width: 1, style: LineStyle.Dashed, labelBackgroundColor: themeColor('primary') },
      },
      rightPriceScale: {
        borderVisible: false,
        minimumWidth: 88,
        scaleMargins: { top: 0.12, bottom: 0.12 },
      },
      timeScale: {
        borderColor: themeColor('line'),
        timeVisible: true,
        secondsVisible: false,
        rightOffset: 0,
        barSpacing: mode === 'candle' ? 8 : 6,
        minBarSpacing: 3,
        fixLeftEdge: true,
        fixRightEdge: mode !== 'candle', // candles may leave room on the right: see lastSlot
        lockVisibleTimeRangeOnResize: false,
        shiftVisibleRangeOnNewBar: false,
        tickMarkMaxCharacterLength: 12,
        tickMarkFormatter: formatIstTick,
      },
      localization: {
        locale: 'en-IN',
        timeFormatter: (time: Time) => formatIstClock(time),
        priceFormatter: formatPnl,
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: false,
      },
      handleScale: {
        axisPressedMouseMove: true,
        mouseWheel: true,
        pinch: true,
      },
    });

    chartRef.current = chart;

    const priceFormat = {
      type: 'custom' as const,
      minMove: 0.01,
      formatter: formatPnl,
    };

    const series = mode === 'candle'
      ? chart.addSeries(CandlestickSeries, { ...candleColors(practice), priceFormat })
      : chart.addSeries(BaselineSeries, { ...lineColors(practice), baseValue: { type: 'price', price: 0 }, lineWidth: 2, priceFormat });

    seriesRef.current = series;
    applyData(series, mode, line, candles);

    const applyTheme = () => {
      chart.applyOptions({
        layout: { background: { type: ColorType.Solid, color: themeColor('surface') }, textColor: themeColor('secondary') },
        grid: { horzLines: { color: themeColor('line') } },
        timeScale: { borderColor: themeColor('line') },
        crosshair: { vertLine: { color: themeColor('muted'), labelBackgroundColor: themeColor('primary') }, horzLine: { color: themeColor('muted'), labelBackgroundColor: themeColor('primary') } },
      });
      if (mode === 'candle') (series as ISeriesApi<'Candlestick'>).applyOptions(candleColors(practice));
      else (series as ISeriesApi<'Baseline'>).applyOptions(lineColors(practice));
    };
    const themeObserver = new MutationObserver(applyTheme);
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

    const ts = chart.timeScale();
    showAll(ts);
    const onRangeChange = () => clampVisibleRange(ts);
    ts.subscribeVisibleLogicalRangeChange(onRangeChange);

    return () => {
      themeObserver.disconnect();
      ts.unsubscribeVisibleLogicalRangeChange(onRangeChange);
      seriesRef.current = null;
      chart.remove();
      chartRef.current = null;
    };
    // Recreate when series type changes. Data ticks update below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, practice]);

  useEffect(() => {
    const series = seriesRef.current;
    if (!series) return;
    const ts = chartRef.current?.timeScale();
    const range = ts?.getVisibleLogicalRange();
    // Showing everything? Keep doing so as points arrive, or a new session stays zoomed on its first minutes.
    const showedAll = !range || (range.from <= 1 && range.to >= barCountRef.current - 2);
    applyData(series, mode, line, candles);
    if (ts && showedAll) showAll(ts);
    else if (ts) clampVisibleRange(ts);
  }, [mode, line, candles]);

  useEffect(() => {
    const ts = chartRef.current?.timeScale();
    if (ts) showAll(ts);
  }, [candleMinutes]);

  const zoom = (factor: number) => {
    const ts = chartRef.current?.timeScale();
    if (!ts) return;
    const range = ts.getVisibleLogicalRange();
    const last = lastSlot(ts);
    const span = range ? Math.max((range.to - range.from) * factor, 4) : last;
    if (!range || span >= last) { showAll(ts); return; }
    const from = Math.min(Math.max(0, (range.from + range.to - span) / 2), last - span);
    setRange(ts, from, from + span);
  };

  // The browser's top layer: a z-index cannot lift the chart over the sidebar from inside the page's own layer.
  useLayoutEffect(() => {
    if (expanded) frameRef.current?.showPopover();
  }, [expanded]);

  const hasData = mode === 'candle' ? candles.length > 1 : line.length > 1;

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setExpanded(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [expanded]);

  useEffect(() => {
    const el = hostRef.current;
    const chart = chartRef.current;
    if (!el || !chart) return;
    const applySize = () => {
      const width = el.clientWidth;
      const height = el.clientHeight;
      if (width < 2 || height < 2) return;
      chart.resize(width, height, true);
      chart.priceScale('right').applyOptions({ autoScale: true });
      showAll(chart.timeScale());
    };
    const id = window.requestAnimationFrame(() => {
      window.requestAnimationFrame(applySize);
    });
    return () => window.cancelAnimationFrame(id);
  }, [expanded]);

  return (
    <div className={expanded ? height : undefined}>
      <div
        ref={frameRef}
        popover={expanded ? 'manual' : undefined}
        className={
          expanded
            ? 'fixed inset-0 m-0 flex h-screen max-h-none w-screen max-w-none flex-col border-0 bg-surface px-6 py-5 text-ink'
            : undefined
        }
      >
        <div className="mb-3 flex items-start justify-between gap-4">
          <div className="min-w-0">{header}</div>
          <div className="flex shrink-0 items-center gap-1">
          {expanded && <div className="mr-3">{controls}</div>}
          <button
            type="button"
            onClick={() => zoom(0.6)}
            disabled={!hasData}
            title="Zoom in"
            aria-label="Zoom in"
            className="rounded-md border border-line p-1.5 text-muted transition-colors hover:bg-subtle hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:opacity-40"
          >
            <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => zoom(1.6)}
            disabled={!hasData}
            title="Zoom out"
            aria-label="Zoom out"
            className="rounded-md border border-line p-1.5 text-muted transition-colors hover:bg-subtle hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:opacity-40"
          >
            <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setExpanded((open) => !open)}
            disabled={!hasData}
            title={expanded ? 'Exit full chart' : 'Expand chart'}
            aria-label={expanded ? 'Exit full chart' : 'Expand chart'}
            aria-pressed={expanded}
            className="rounded-md border border-line p-1.5 text-muted transition-colors hover:bg-subtle hover:text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/40 disabled:opacity-40"
          >
            {expanded
              ? <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
              : <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />}
          </button>
          </div>
        </div>
        <div
          ref={hostRef}
          className={expanded ? 'min-h-0 w-full flex-1' : `${height} w-full`}
          onWheel={(e) => e.stopPropagation()}
        />
      </div>
    </div>
  );
}
