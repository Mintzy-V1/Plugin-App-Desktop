// Runs with Node's built-in TypeScript type stripping (Node 22.18+): npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { isBlockedForNoCash, withTimeout } from '../src/renderer/src/lib/noCashDecision.ts';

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
