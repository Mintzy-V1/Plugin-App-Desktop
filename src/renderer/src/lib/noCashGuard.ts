import { currentUserId, pickCash } from './brokerCash';
import { addLoginCash, findLoginCash, isBlockedForNoCash, withTimeout } from './noCashDecision';
import { pluginApi } from './pluginApi';

export const NO_CASH_START_MESSAGE =
  'Your broker account had no available cash when you connected, so trading cannot start. Add funds with your broker, then start a new session.';

// A slow gateway must not hold the page: past this, the stored figure counts as unknown.
const STORED_CASH_TIMEOUT_MS = 8000;

const LOGIN_CASH_KEY = 'mintzy.login.cash';

function readLoginCashRecords(): unknown {
  try { return JSON.parse(localStorage.getItem(LOGIN_CASH_KEY) || '[]'); } catch { return []; }
}

/** Keeps a session's TOTP login figure for this user, so a reopened session still goes by it. */
export function rememberLoginCash(sessionId: string, cash: number): void {
  const userId = currentUserId();
  if (!userId || !Number.isFinite(cash)) return;
  try {
    const records = addLoginCash(readLoginCashRecords(), { sessionId, userId, cash, at: Date.now() });
    localStorage.setItem(LOGIN_CASH_KEY, JSON.stringify(records));
  } catch { /* ignore quota / private mode */ }
}

/** The figure this session's own login reported, or null. */
export function readLoginCash(sessionId: string): number | null {
  return findLoginCash(readLoginCashRecords(), sessionId, currentUserId(), Date.now());
}

/**
 * True when the session's broker balance is known to be zero or less.
 * `loginCash` is only the figure from this session's TOTP response (never one
 * picked from other fields). An unknown or unreadable balance does not block.
 */
export async function isStartBlockedForNoCash(sessionId: string, loginCash: number | null): Promise<boolean> {
  if (loginCash != null) return isBlockedForNoCash(loginCash, null);
  // Only free_cash: the other fields on a session are allocations and ledger figures.
  const stored = await withTimeout(
    pluginApi.getSessionStatus(sessionId).then(res => pickCash({ free_cash: res.data?.free_cash })),
    STORED_CASH_TIMEOUT_MS,
    null,
  );
  return isBlockedForNoCash(null, stored);
}
