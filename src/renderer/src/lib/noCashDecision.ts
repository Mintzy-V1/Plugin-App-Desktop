// Whether a session's broker cash rules out starting. No imports, so it runs
// under Node's test runner (test/noCashDecision.test.mjs).

/**
 * `loginCash` is the figure from this session's own TOTP login response, or null.
 * `storedCash` is the session's stored `free_cash`, or null when unknown.
 *
 * This login's figure wins: it is the freshest, and it is the one the engine
 * shows for the account (an engine can show a configured simulation figure
 * there while storing the real one). The stored figure is only for a session
 * reopened later. An unknown figure never blocks.
 */
export function isBlockedForNoCash(loginCash: number | null, storedCash: number | null): boolean {
  if (loginCash != null && Number.isFinite(loginCash)) return loginCash <= 0;
  return storedCash != null && Number.isFinite(storedCash) && storedCash <= 0;
}

/** The free cash in a TOTP login reply, or null when the engine did not get one. */
export function extractLoginFreeCash(data: Record<string, any> | undefined | null): number | null {
  if (!data) return null;
  // The engine counts a balance the broker did not send as 0 in its details, and flags it.
  if (data.account_info?.balance_details?.free_cash_known === false) return null;
  const candidates = [
    data.free_cash,
    data.account_info?.free_cash,
    data.account_info?.balance_details?.free_cash,
    data.account_info?.balance_details?.data?.availablecash,
    data.account_info?.balance_details?.raw?.data?.availablecash,
  ];
  for (const c of candidates) {
    if (c == null || c === '') continue;
    const n = Number(c);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

/**
 * Each session's login figure, kept across a page change or an app restart: the
 * stored figure can differ from it (a simulation figure shown at login), so a
 * reopened session must still go by what its login said.
 */
export interface LoginCashRecord { sessionId: string; userId: string; cash: number; at: number }

const LOGIN_CASH_MAX_AGE_MS = 2 * 24 * 60 * 60 * 1000;
const LOGIN_CASH_MAX_RECORDS = 20;

function liveRecords(records: unknown, now: number): LoginCashRecord[] {
  if (!Array.isArray(records)) return [];
  return records.filter((r): r is LoginCashRecord =>
    !!r && typeof r.sessionId === 'string' && typeof r.userId === 'string'
    && typeof r.cash === 'number' && Number.isFinite(r.cash)
    && typeof r.at === 'number' && now - r.at < LOGIN_CASH_MAX_AGE_MS);
}

/** `records` with this login's figure for the session, replacing an older one. */
export function addLoginCash(records: unknown, record: LoginCashRecord): LoginCashRecord[] {
  const kept = liveRecords(records, record.at).filter(r => r.sessionId !== record.sessionId);
  return [...kept, record].slice(-LOGIN_CASH_MAX_RECORDS);
}

/** The session's login figure for this user, or null. */
export function findLoginCash(records: unknown, sessionId: string, userId: string | null, now: number): number | null {
  if (!userId) return null;
  const hit = liveRecords(records, now).find(r => r.sessionId === sessionId && r.userId === userId);
  return hit ? hit.cash : null;
}

/** Resolves to `fallback` when `promise` takes longer than `ms`, or fails. */
export function withTimeout<T>(promise: Promise<T>, ms: number, fallback: T): Promise<T> {
  return new Promise<T>((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      () => { clearTimeout(timer); resolve(fallback); },
    );
  });
}
