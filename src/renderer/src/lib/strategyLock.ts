import type { BrokerAccount } from './adminApi';

/**
 * When an account's strategy may not be changed. The gateway enforces all of this
 * (services/engineRouting/marketHours.js and decide.js); the panel mirrors it so the
 * controls are locked before anyone tries.
 *
 * Market hours: from 10:30, when the day's sessions start, to the 15:30 close, IST,
 * Monday to Friday. Nobody, the master included, changes or cancels a strategy then;
 * a change made before 10:30 applies to that day's session. Exchange holidays
 * are not known, so a weekday holiday is locked too.
 */
export const MARKET_LOCK_TEXT = '10:30 AM–3:30 PM IST, Monday to Friday';
export const MARKET_LOCK_REASON = 'Locked during market hours';

const LOCK_FROM_MINUTES = 10 * 60 + 30;
const LOCK_UNTIL_MINUTES = 15 * 60 + 30;
const WEEKDAYS = new Set(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);

/** True while strategy changes are locked: a weekday, 10:30 <= IST time < 15:30. */
export function isStrategyLockHours(now: Date = new Date()): boolean {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  if (!WEEKDAYS.has(get('weekday'))) return false;
  const minutes = Number(get('hour')) * 60 + Number(get('minute'));
  return minutes >= LOCK_FROM_MINUTES && minutes < LOCK_UNTIL_MINUTES;
}

/** Why the account's strategy dropdown is locked, or null when it can be changed. */
export function strategyLockReason(account: BrokerAccount, now: Date = new Date()): string | null {
  if (!account.engine) return 'Not set up on an engine VM';
  if (isStrategyLockHours(now)) return MARKET_LOCK_REASON;
  if (account.engine.status === 'disabled') return 'Its engine VM is disabled';
  const runs = account.engine.strategies;
  if (!runs) return 'Its engine VM has not reported which strategies it runs';
  if (runs.length < 2 && runs.includes(account.pending?.strategy ?? account.strategy ?? '')) {
    return `Its engine VM runs only ${runs[0].toUpperCase()}`;
  }
  return null;
}

/** Why a scheduled change cannot be cancelled now, or null when it can. */
export function cancelLockReason(now: Date = new Date()): string | null {
  return isStrategyLockHours(now) ? MARKET_LOCK_REASON : null;
}
