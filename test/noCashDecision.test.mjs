// Runs with Node's built-in TypeScript type stripping (Node 22.18+): npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addLoginCash,
  extractLoginFreeCash,
  findLoginCash,
  isBlockedForNoCash,
  withTimeout,
} from '../src/renderer/src/lib/noCashDecision.ts';

test('a known zero or negative balance blocks', () => {
  assert.equal(isBlockedForNoCash(0, null), true);
  assert.equal(isBlockedForNoCash(-10, null), true);
  assert.equal(isBlockedForNoCash(null, 0), true);
});

test('an unknown balance never blocks', () => {
  assert.equal(isBlockedForNoCash(null, null), false);
  assert.equal(isBlockedForNoCash(Number.NaN, null), false);
  assert.equal(isBlockedForNoCash(null, Number.NaN), false);
});

test("this login's figure wins over the stored one", () => {
  // An engine can show a simulation figure at login while storing the real ₹0.
  assert.equal(isBlockedForNoCash(4000000, 0), false);
  assert.equal(isBlockedForNoCash(0, 50000), true);
  assert.equal(isBlockedForNoCash(null, 50000), false);
});

test('withTimeout gives the fallback when the call is slow or fails', async () => {
  assert.equal(await withTimeout(Promise.resolve(5), 50, null), 5);
  assert.equal(await withTimeout(Promise.reject(new Error('x')), 50, null), null);
  const slow = new Promise((r) => setTimeout(() => r(0), 200));
  const started = Date.now();
  assert.equal(await withTimeout(slow, 20, null), null);
  assert.ok(Date.now() - started < 150);
});

test('the login reply: a flagged or missing balance is unknown, a real 0 is 0', () => {
  assert.equal(extractLoginFreeCash({ free_cash: 250000 }), 250000);
  assert.equal(extractLoginFreeCash({ free_cash: 0 }), 0);
  assert.equal(extractLoginFreeCash({ free_cash: null }), null);
  assert.equal(extractLoginFreeCash({}), null);
  assert.equal(extractLoginFreeCash(null), null);
  assert.equal(extractLoginFreeCash({ account_info: { balance_details: { free_cash: 0, free_cash_known: false } } }), null);
  assert.equal(extractLoginFreeCash({ free_cash: null, account_info: { free_cash: '1200.5' } }), 1200.5);
  assert.equal(extractLoginFreeCash({ free_cash: '', account_info: { balance_details: { free_cash: 75000 } } }), 75000);
});

test("a reopened session still goes by its own login's figure", () => {
  const now = Date.UTC(2026, 11, 16, 4);
  // An account shown a simulation figure at login, with a stored real ₹0.
  let records = addLoginCash([], { sessionId: 's1', userId: 'u1', cash: 4000000, at: now });
  const fromLogin = findLoginCash(records, 's1', 'u1', now + 60_000);
  assert.equal(fromLogin, 4000000);
  assert.equal(isBlockedForNoCash(fromLogin, 0), false);
  // Another session, another user, or no user: nothing.
  assert.equal(findLoginCash(records, 's2', 'u1', now), null);
  assert.equal(findLoginCash(records, 's1', 'u2', now), null);
  assert.equal(findLoginCash(records, 's1', null, now), null);
  // A later login of the same session replaces the figure.
  records = addLoginCash(records, { sessionId: 's1', userId: 'u1', cash: 0, at: now + 1000 });
  assert.equal(records.length, 1);
  assert.equal(findLoginCash(records, 's1', 'u1', now + 2000), 0);
});

test('login figures expire, stay few, and survive junk in storage', () => {
  const now = Date.UTC(2026, 11, 16, 4);
  const old = addLoginCash([], { sessionId: 'old', userId: 'u1', cash: 5, at: now - 3 * 24 * 3600 * 1000 });
  assert.equal(findLoginCash(old, 'old', 'u1', now), null);
  let records = [];
  for (let i = 0; i < 30; i += 1) records = addLoginCash(records, { sessionId: `s${i}`, userId: 'u1', cash: i, at: now + i });
  assert.equal(records.length, 20);
  assert.equal(findLoginCash(records, 's29', 'u1', now + 30), 29);
  assert.equal(findLoginCash(records, 's0', 'u1', now + 30), null);
  assert.equal(findLoginCash('not a list', 's1', 'u1', now), null);
  assert.equal(findLoginCash([null, { sessionId: 's1', userId: 'u1', cash: 'x', at: now }], 's1', 'u1', now), null);
});
