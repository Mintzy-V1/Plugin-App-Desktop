import test from 'node:test';
import assert from 'node:assert/strict';
import { loadLivePnlHistory } from '../src/renderer/src/lib/livePnlHistory.ts';

const makeSource = (reply = async (id) => ({ data: id })) => {
  const calls = [];
  return { calls, getLivePnlHistory: (id, _date, step) => { calls.push([id, step]); return reply(id); } };
};

test('two readers share one request, then it refreshes', async () => {
  const s = makeSource();
  assert.deepEqual(await Promise.all([loadLivePnlHistory(s, 'A', 0), loadLivePnlHistory(s, 'A', 10000)]), ['A', 'A']);
  assert.equal(s.calls.length, 1);
  await loadLivePnlHistory(s, 'A', 30000);
  assert.equal(s.calls.length, 2);
});

test('another session or another source is never served the held history', async () => {
  const s = makeSource();
  await loadLivePnlHistory(s, 'A', 0);
  assert.equal(await loadLivePnlHistory(s, 'B', 1), 'B');
  assert.equal(await loadLivePnlHistory(makeSource(async () => ({ data: 'admin' })), 'B', 1), 'admin');
});

test('a failure is not retried until the reuse time has passed', async () => {
  const s = makeSource(async () => { throw new Error('504'); });
  await assert.rejects(loadLivePnlHistory(s, 'A', 0));
  await assert.rejects(loadLivePnlHistory(s, 'A', 10000));
  assert.equal(s.calls.length, 1);
  await assert.rejects(loadLivePnlHistory(s, 'A', 26000));
  assert.equal(s.calls.length, 2);
});
