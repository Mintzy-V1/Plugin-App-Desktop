// Runs with Node's built-in TypeScript type stripping (Node 22.18+): npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { MARKET_LOCK_REASON, cancelLockReason, isStrategyLockHours, strategyLockReason } from '../src/renderer/src/lib/strategyLock.ts';

const ist = (local) => new Date(`${local}+05:30`);
const AFTER_CLOSE = ist('2026-12-08T16:30'); // Tuesday
const IN_MARKET = ist('2026-12-08T11:30');

const account = (over = {}) => ({
  account_key: 'angelone:A1',
  broker: 'angle_one',
  client_code: 'A1',
  label: '',
  engine: { key: 'kelly', name: 'kelly', status: 'active', healthy: true, strategies: ['exp104', 'exp123'] },
  strategy: 'exp104',
  pending: null,
  active_session: null,
  version: 1,
  ...over,
});

test('strategy changes are locked from 10:30 to 15:30 IST on weekdays', () => {
  assert.equal(isStrategyLockHours(ist('2026-12-08T09:00')), false);
  assert.equal(isStrategyLockHours(ist('2026-12-08T10:29')), false);
  assert.equal(isStrategyLockHours(ist('2026-12-08T10:30')), true);
  assert.equal(isStrategyLockHours(ist('2026-12-08T15:29')), true);
  assert.equal(isStrategyLockHours(ist('2026-12-08T15:30')), false);
  assert.equal(isStrategyLockHours(ist('2026-12-11T12:00')), true);  // Friday
  assert.equal(isStrategyLockHours(ist('2026-12-12T12:00')), false); // Saturday
  assert.equal(isStrategyLockHours(ist('2026-12-13T12:00')), false); // Sunday
});

test('market hours follow the IST clock whatever the machine time zone', () => {
  assert.equal(isStrategyLockHours(new Date('2026-12-14T04:59:00Z')), false); // Monday 10:29 IST
  assert.equal(isStrategyLockHours(new Date('2026-12-14T05:00:00Z')), true);  // Monday 10:30 IST
  assert.equal(isStrategyLockHours(new Date('2026-12-11T19:00:00Z')), false); // Saturday 00:30 IST
});

test('the strategy dropdown is locked during market hours', () => {
  assert.equal(strategyLockReason(account(), IN_MARKET), MARKET_LOCK_REASON);
  assert.equal(strategyLockReason(account(), AFTER_CLOSE), null);
  assert.equal(strategyLockReason(account(), ist('2026-12-12T11:30')), null);
});

test('an account without an engine says so, in market hours too', () => {
  assert.equal(strategyLockReason(account({ engine: null }), IN_MARKET), 'Not set up on an engine VM');
});

test('outside market hours the engine decides', () => {
  const engine = account().engine;
  assert.equal(strategyLockReason(account({ engine: { ...engine, status: 'disabled' } }), AFTER_CLOSE), 'Its engine VM is disabled');
  assert.equal(strategyLockReason(account({ engine: { ...engine, strategies: null } }), AFTER_CLOSE), 'Its engine VM has not reported which strategies it runs');
  assert.equal(strategyLockReason(account({ engine: { ...engine, strategies: ['exp104'] } }), AFTER_CLOSE), 'Its engine VM runs only EXP104');
});

test('a scheduled change cannot be cancelled during market hours', () => {
  assert.equal(cancelLockReason(IN_MARKET), MARKET_LOCK_REASON);
  assert.equal(cancelLockReason(AFTER_CLOSE), null);
});
