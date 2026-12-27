/**
 * The session's chart history is the largest response the app asks for (every stock at
 * every point), and two parts of the session page need it. They share one request,
 * reused for REUSE_MS. A failure is held for the same time, so a struggling gateway is
 * not asked again on every poll.
 */

const REUSE_MS = 25000;
const STEP_SECONDS = 30;

interface HistorySource<T> {
  getLivePnlHistory: (sessionId: string, date?: string, step?: number) => Promise<{ data: T }>;
}

// Only the latest session per source is kept: a day of history is several MB.
const latest = new WeakMap<object, { sessionId: string; at: number; request: Promise<unknown> }>();

export function loadLivePnlHistory<T>(source: HistorySource<T>, sessionId: string, now = Date.now()): Promise<T> {
  const held = latest.get(source);
  if (held && held.sessionId === sessionId && now - held.at < REUSE_MS) return held.request as Promise<T>;
  const request = source.getLivePnlHistory(sessionId, undefined, STEP_SECONDS).then((res) => res.data);
  latest.set(source, { sessionId, at: now, request });
  return request;
}
