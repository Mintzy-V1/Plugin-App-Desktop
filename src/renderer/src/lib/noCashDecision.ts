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
