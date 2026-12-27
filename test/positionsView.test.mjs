import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SORT, applyOrder, boardSections, countPositions, filterPositions, heat, mayReorder, nextSort, orderPositions, orderSignature } from '../src/renderer/src/lib/positionsView.ts';

const row = (symbol, over = {}) => ({ symbol, qty: 0, booked: 0, open: 0, total: 0, phase: 'live', isOpen: false, ...over });
const rows = [
  row('WIPRO', { isOpen: true, qty: 5, total: 40 }),
  row('ACC', { total: -10 }),
  row('BEL', { phase: 'simulation', total: -90 }),
  row('INFY', { isOpen: true, qty: 9, total: -300 }),
];

test('default order: open, finished, simulation, A to Z inside each', () => {
  assert.deepEqual(orderPositions(rows, DEFAULT_SORT), ['INFY', 'WIPRO', 'ACC', 'BEL']);
});

test('sorting by total puts the worst first, then the best', () => {
  assert.deepEqual(orderPositions(rows, { key: 'total', dir: 'asc' }), ['INFY', 'BEL', 'ACC', 'WIPRO']);
  assert.deepEqual(orderPositions(rows, { key: 'total', dir: 'desc' }), ['WIPRO', 'ACC', 'BEL', 'INFY']);
});

test('a P&L tick does not change the order signature; a new stock or a close does', () => {
  for (const sort of [DEFAULT_SORT, { key: 'total', dir: 'asc' }]) {
    const before = orderSignature(rows, sort);
    assert.equal(orderSignature(rows.map((r) => ({ ...r, total: r.total + 500 })), sort), before);
    assert.equal(orderSignature([...rows].reverse(), sort), before);
    assert.notEqual(orderSignature([...rows, row('TCS')], sort), before);
  }
  const closed = rows.map((r) => (r.symbol === 'INFY' ? { ...r, isOpen: false } : r));
  assert.notEqual(orderSignature(closed, DEFAULT_SORT), orderSignature(rows, DEFAULT_SORT));
});

test('rows keep a frozen order and unknown stocks go last', () => {
  assert.deepEqual(applyOrder([row('NEW'), ...rows], ['BEL', 'ACC', 'INFY', 'WIPRO']).map((r) => r.symbol), ['BEL', 'ACC', 'INFY', 'WIPRO', 'NEW']);
});

test('filters and counts agree', () => {
  const counts = countPositions(rows);
  assert.deepEqual(counts, { all: 4, open: 2, losing: 3, closed: 1, simulation: 1 });
  for (const f of Object.keys(counts)) assert.equal(filterPositions(rows, f).length, counts[f]);
  assert.deepEqual(filterPositions(rows, 'open', ' inf ').map((r) => r.symbol), ['INFY']);
});

test('heading clicks go worst first, best first, default', () => {
  const a = nextSort(DEFAULT_SORT, 'total');
  const b = nextSort(a, 'total');
  assert.deepEqual([a.dir, b.dir, nextSort(b, 'total')], ['asc', 'desc', DEFAULT_SORT]);
});

test('board keeps practice results and flat stocks apart from real money', () => {
  const all = [...rows, row('ITC', { locked: true }), row('TVSMOTOR', { phase: 'simulation' }), row('LT', { isOpen: true, qty: 2 })];
  const names = (list) => list.map((r) => r.symbol);
  const live = boardSections(all, true);
  assert.deepEqual(live.main.map((g) => [g.label, names(g.rows), g.total]), [['Open', ['WIPRO', 'INFY', 'LT'], -260], ['Closed', ['ACC'], -10]]);
  assert.deepEqual([names(live.practice.rows), live.practice.total], [['BEL'], -90]);
  assert.deepEqual(names(live.idle), ['ITC', 'TVSMOTOR']); // an open stock at zero is never idle
  const shown = [...live.main.flatMap((g) => g.rows), ...live.practice.rows, ...live.idle];
  assert.deepEqual(names(shown).sort(), names(all).sort()); // nothing lost or repeated
});

test('while the session is still simulating, those stocks are the main board', () => {
  const sim = [row('BEL', { phase: 'simulation', isOpen: true, qty: 3, total: -90 })];
  const { main, practice } = boardSections(sim, false);
  assert.deepEqual(main.map((g) => g.label), ['Simulating']);
  assert.equal(practice.rows.length, 0);
});

test('the list never re-orders under the pointer', () => {
  const at = { inUse: false, ended: false, sinceOpenedMs: 60000, sinceOrderedMs: 5000 };
  assert.equal(mayReorder(at), false);
  assert.equal(mayReorder({ ...at, sinceOrderedMs: 15000 }), true);
  assert.equal(mayReorder({ ...at, sinceOpenedMs: 2000 }), true);
  assert.equal(mayReorder({ ...at, ended: true }), true);
  assert.equal(mayReorder({ inUse: true, ended: true, sinceOpenedMs: 0, sinceOrderedMs: 99999 }), false);
});

test('tile colour grows with the size of the result and stays readable', () => {
  assert.equal(heat(0, 500), 0);
  assert.equal(heat(-500, 500), 40);
  assert.equal(heat(500, 500), 40);
  assert.ok(heat(50, 500) > heat(5, 500));
});
