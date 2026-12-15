import { pickCash } from './brokerCash';
import { pluginApi } from './pluginApi';

export const NO_CASH_START_MESSAGE =
  'Your broker account had no available cash when you connected, so trading cannot start. Add funds with your broker, then start a new session.';

/**
 * True when the session's broker balance is known to be zero or less.
 * An unknown or unreadable balance does not block the start.
 */
export async function isStartBlockedForNoCash(sessionId: string, loginCash: number | null): Promise<boolean> {
  // Only free_cash: the other fields on a session are allocations and ledger figures.
  const stored = await pluginApi.getSessionStatus(sessionId)
    .then(res => pickCash({ free_cash: res.data?.free_cash }), () => null);
  const cash = stored ?? loginCash;
  return cash != null && cash <= 0;
}
