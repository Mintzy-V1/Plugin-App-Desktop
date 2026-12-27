import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SORT, applyOrder, countPositions, filterPositions, groupPositions, heat, nextSort, orderPositions, orderSignature } from '../src/renderer/src/lib/positionsView.ts';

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

test('board sections keep the given order and add up; empty ones are left out', () => {
  const groups = groupPositions(rows);
  assert.deepEqual(groups.map((g) => [g.label, g.rows.map((r) => r.symbol), g.total]), [['Open', ['WIPRO', 'INFY'], -260], ['Closed', ['ACC'], -10], ['Simulation', ['BEL'], -90]]);
  assert.deepEqual(groupPositions([rows[1]]).map((g) => g.label), ['Closed']);
});

test('tile colour grows with the size of the result and stays readable', () => {
  assert.equal(heat(0, 500), 0);
  assert.equal(heat(-500, 500), 40);
  assert.equal(heat(500, 500), 40);
  assert.ok(heat(50, 500) > heat(5, 500));
});
