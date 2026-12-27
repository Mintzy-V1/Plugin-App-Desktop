import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// livePnlModel imports its sibling without an extension, as the bundler allows
registerHooks({ resolve: (s, c, next) => next(s === './tradeSignals' ? './tradeSignals.ts' : s, c) });
const { buildSyncedSeries } = await import('../src/renderer/src/lib/livePnlModel.ts');

const T0 = Date.parse('2026-12-24T10:30:00+05:30');
const min = (n) => T0 + n * 60000;
const liveAt = min(150);
const snap = (m) => ({ ts: min(m), total: 1000, realized: 0, unrealized: 1000, symbols: {} });
const log = (m, pnl) => ({ symbol: 'TCS', quantity: 1, pnl, signal: 'BUY', action: 'HOLD LONG', timeMs: min(m), simulation: m < 150 });

test('log rows never cut false drops into recorded history', () => {
  const series = buildSyncedSeries([log(5, 100), log(45, 100), log(90, 100)], [30, 60, 120, 160, 200].map(snap), null, liveAt);
  assert.deepEqual(series.filter((p) => p.ts >= min(30)).map((p) => p.total), [1000, 1000, 1000, 1000, 1000]);
  assert.equal(series[0].total, 100); // before the first snapshot, logs still fill in
});

test('without history the simulation part comes from the logs', () => {
  const series = buildSyncedSeries([log(5, 100), log(45, 200)], [], null, liveAt);
  assert.deepEqual(series.map((p) => p.total), [100, 200]);
});

test("one stock's chart never shows the whole session's simulation result", () => {
  const book = { TCS: { realized_pnl: 0, unrealized_pnl: 40 }, INFY: { realized_pnl: 0, unrealized_pnl: 960 } };
  const snaps = [30, 100, 160, 200].map((m) => ({ ...snap(m), symbols: book }));
  assert.deepEqual(buildSyncedSeries([], snaps, null, liveAt, new Set(['TCS'])).map((p) => p.total), [40, 40, 40, 40]);
  assert.deepEqual(buildSyncedSeries([], snaps, null, liveAt).map((p) => p.total), [1000, 1000, 1000, 1000]);
});
