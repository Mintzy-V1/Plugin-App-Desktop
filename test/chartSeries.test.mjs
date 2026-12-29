import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// livePnlModel imports its sibling without an extension, as the bundler allows
registerHooks({ resolve: (s, c, next) => next(s === './tradeSignals' ? './tradeSignals.ts' : s, c) });
const { buildSessionSeries, bucketForCandles, resolveLiveStart, simulationEnd } = await import('../src/renderer/src/lib/livePnlModel.ts');

const T0 = Date.parse('2026-12-24T10:30:00+05:30');
const min = (n) => T0 + n * 60000;
const liveAt = min(152); // 13:02
const snap = (m, total = 1000, symbols = {}) => ({ ts: min(m), total, realized: 0, unrealized: total, symbols });
const log = (m, pnl, over = {}) => ({ symbol: 'TCS', quantity: 1, pnl, signal: 'BUY', action: 'HOLD LONG', timeMs: min(m), simulation: m < 150, ...over });
const build = (over) => buildSessionSeries({ logs: [], snapshots: [], livePoint: null, liveAt, ...over });
const totals = (pts) => pts.map((p) => p.total);

test('practice and real money never share a chart', () => {
  const { simulation, live } = build({ snapshots: [snap(30, -90000), snap(120, -120000), snap(160, -50), snap(200, -118)], livePoint: snap(201, -120) });
  assert.deepEqual(totals(simulation), [-90000, -120000]);
  assert.deepEqual(totals(live), [-50, -118, -120]);
});

test('figures between the 12:59 close and the switch are in neither chart', () => {
  assert.equal(simulationEnd(liveAt), min(150));
  assert.equal(simulationEnd(min(100)), min(100)); // an early switch: simulation runs right up to it
  const { simulation, live } = build({ snapshots: [snap(149, -5000), snap(151, 0), snap(153, 10)] });
  assert.deepEqual([totals(simulation), totals(live)], [[-5000], [10]]);
});

test('a live figure in the same second as the switch stays out of simulation', () => {
  const at = min(100) + 400; // the snapshot at .400 was rounded down to .000
  const { simulation, live } = build({ liveAt: at, snapshots: [snap(90, -5000), snap(100, 3), snap(110, 8)] });
  assert.deepEqual([totals(simulation), totals(live)], [[-5000], [3, 8]]);
});

test('log rows never cut false drops into recorded history', () => {
  const { simulation } = build({ logs: [log(5, 100), log(45, 100), log(90, 100)], snapshots: [30, 60, 120].map((m) => snap(m)) });
  assert.deepEqual(totals(simulation), [100, 1000, 1000, 1000]); // before the first snapshot, logs still fill in
});

test('without history each chart comes from its own log rows', () => {
  const logs = [log(5, 100), log(45, 200), log(160, 7), log(170, 9), log(171, -4000, { symbol: 'NTPC', simulation: true })];
  const { simulation, live } = build({ logs });
  assert.deepEqual([totals(simulation), totals(live)], [[100, 200], [7, 9]]);
  assert.deepEqual(totals(build({ logs, livePoint: snap(180, 12) }).live), [7, 9, 12]); // plus the latest figure
});

test('one stock is scoped in both charts', () => {
  const book = { TCS: { realized_pnl: 0, unrealized_pnl: 40 }, INFY: { realized_pnl: 0, unrealized_pnl: 960 } };
  const { simulation, live } = build({ snapshots: [30, 100, 160, 200].map((m) => snap(m, 1000, book)), selected: new Set(['TCS']) });
  assert.deepEqual([totals(simulation), totals(live)], [[40, 40], [40, 40]]);
});

test('with no switch time the whole line belongs to the phase the session is in', () => {
  const snapshots = [snap(10), snap(20)];
  assert.deepEqual(build({ snapshots, liveAt: null, simulating: true }).live, []);
  assert.deepEqual(build({ snapshots, liveAt: null, simulating: false }).simulation, []);
  assert.equal(build({ snapshots, liveAt: null, simulating: false }).live.length, 2);
});

test('candles hold enough samples to show a range', () => {
  const points = Array.from({ length: 121 }, (_, i) => snap(i, i % 2 ? 100 : -100));
  const candles = bucketForCandles(points);
  assert.equal(candles.length, 25);
  assert.ok(candles.slice(0, -1).every((c) => c.high === 100 && c.low === -100));
});

test('a session is only live once the switch from simulation is recorded', () => {
  const unmarked = [log(5, 100, { simulation: null })];
  const wrong = [log(5, 100, { simulation: false })];
  for (const simulationStatus of ['pending', 'running', 'handoff_in_progress', 'live_start_pending', 'failed']) {
    for (const logs of [unmarked, wrong]) {
      assert.deepEqual(resolveLiveStart({ recorded: null, simulationStatus, logs }), { liveAt: null, simulating: true });
    }
  }
  assert.deepEqual(resolveLiveStart({ recorded: liveAt, simulationStatus: 'running', logs: [] }), { liveAt, simulating: false });
  assert.equal(resolveLiveStart({ recorded: null, simulationStatus: 'completed', logs: wrong }).liveAt, min(5));
  assert.equal(resolveLiveStart({ recorded: null, simulationStatus: 'completed', logs: unmarked }).simulating, true);
  assert.equal(resolveLiveStart({ recorded: null, simulationStatus: null, logs: unmarked }).simulating, false); // no simulation at all
});
