// Runs with Node's built-in TypeScript type stripping (Node 22.18+): npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildPayload,
  buildStartPayloadFromConfiguration,
  createDefaultConfig,
} from '../src/renderer/src/lib/pluginTradingConfig.ts';

// A "Mintzy Recommended" config as Script-Selection saves it: the alphas are
// repeated in `symbols`, and only `alphas.symbols` is sure to carry role.
const recommended = {
  candle: '5m',
  strategy: 'B',
  use_broker_cash: true,
  symbols: [
    { symbol: 'SBIN', capital: 10000, stop_loss: 0.05, rank: 1 },
    { symbol: 'INFY', capital: 8000, stop_loss: 0.05, rank: 2 },
  ],
  alphas: {
    config_name: 'kelly',
    symbols: [
      { symbol: 'SBIN', capital: 10000, stop_loss: 0.05, rank: 1, role: 'core' },
      { symbol: 'INFY', capital: 8000, stop_loss: 0.05, rank: 2, role: 'OPP' },
      { symbol: 'TCS', capital: 5000, stop_loss: 0.05, rank: 3, role: 'opp' },
    ],
  },
};

test('saved rows that repeat an alpha carry its role', () => {
  const payload = buildStartPayloadFromConfiguration(recommended);
  assert.deepEqual(payload.symbols, [
    { symbol: 'SBIN', capital: 10000, stop_loss: 0.05, role: 'core' },
    { symbol: 'INFY', capital: 8000, stop_loss: 0.05, role: 'opp' },
    { symbol: 'TCS', capital: 5000, stop_loss: 0.05, role: 'opp' },
  ]);
});

test('manual stocks that are not alphas send no role', () => {
  const draft = { ...createDefaultConfig(), stocks: [{ symbol: 'ITC', capital: '2000', stop_loss: 5 }] };
  const payload = buildPayload(draft, {
    symbols: [{ symbol: 'TCS', capital: 5000, stop_loss: 5, role: 'core' }],
  });
  assert.deepEqual(payload.symbols, [
    { symbol: 'ITC', capital: 2000, stop_loss: 0.05 },
    { symbol: 'TCS', capital: 5000, stop_loss: 0.05, role: 'core' },
  ]);
});

test('an alpha without a role sends none', () => {
  const draft = { ...createDefaultConfig(), stocks: [] };
  const payload = buildPayload(draft, { symbols: [{ symbol: 'TCS', capital: 5000, stop_loss: 5 }] });
  assert.deepEqual(payload.symbols, [{ symbol: 'TCS', capital: 5000, stop_loss: 0.05 }]);
});

test('saving without alphas keeps the plain shape', () => {
  const draft = { ...createDefaultConfig(), stocks: [{ symbol: 'ITC', capital: '2000', stop_loss: 5 }] };
  assert.deepEqual(buildPayload(draft).symbols, [{ symbol: 'ITC', capital: 2000, stop_loss: 0.05 }]);
});
