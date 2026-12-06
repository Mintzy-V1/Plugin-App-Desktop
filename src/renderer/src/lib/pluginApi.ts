import api from './api';
import { decodeJwtPayload, getToken } from './authToken';

import { brokerFromName, brokerInfo } from './brokers';
import type { BrokerOrUnsupported } from './brokers';

export type BrokerKey = BrokerOrUnsupported;

/** Shown when the account's broker is newer than this build of the app. */
export const UNSUPPORTED_BROKER_MESSAGE =
  'Your Mintzy account uses a broker this version of Mintzy does not support. Update Mintzy from mintzy.in to continue.';

/** The broker from the JWT onboard claim (see lib/brokers.ts brokerFromName). */
export const getBrokerKey = (): BrokerKey => {
  const payload = decodeJwtPayload(getToken());
  if (payload) return brokerFromName(typeof payload.broker === 'string' ? payload.broker : null);
  // No token yet (signed out) or an unreadable one: the gateway answers 401 either way.
  return 'angle_one';
};

/** All supported brokers expose the saved-configuration leverage endpoint. */
export const supportsLeverageMultiplier = () => true;

/** Brokers that run the sim → live pyramid flow expose pyramid P&L (lib/brokers.ts). */
export function supportsPyramidPnl(): boolean {
  const key = getBrokerKey();
  return key !== 'unsupported' && brokerInfo(key).pyramid;
}

/** RMS / risk-exited symbols that never appear in the engine trade log. */
export function supportsExitedSymbols(): boolean {
  return supportsPyramidPnl();
}

/** Ids and symbols go into URL paths; encode them so they can't change the route. */
const enc = encodeURIComponent;

const getBase = () => {
  const key = getBrokerKey();
  if (key === 'unsupported') throw new Error(UNSUPPORTED_BROKER_MESSAGE);
  return brokerInfo(key).apiPrefix;
};

/** Angel-style brokers simulate first (/start-simulation); TradeX keeps /start. */
const getStartPath = () => {
  const key = getBrokerKey();
  if (key === 'unsupported') throw new Error(UNSUPPORTED_BROKER_MESSAGE);
  return `${brokerInfo(key).apiPrefix}/${brokerInfo(key).startRoute}`;
};

export type AngelCredentialsPayload = {
  api_key: string;
  client_code: string;
  password: string;
};

export type TradeXCredentialsPayload = {
  userId: string;
  access_key: string;
  access_secret: string;
  base_url?: string;
  token?: string;
};

export type BearStreetCredentialsPayload = {
  api_key: string;
  userId: string;
  client_code: string;
  password: string;
  second_auth: string;
  source?: string;
  base_url?: string;
};

export type FirstockCredentialsPayload = {
  userId: string;
  api_key: string;
  client_code: string;
  password: string;
  vendor_code: string;
  base_url?: string;
};

/** 5paisa: the Xstream app's three keys and the client code. The PIN goes with the TOTP (submitTotp). */
export type FivePaisaCredentialsPayload = {
  user_key: string;
  encryption_key: string;
  app_user_id: string;
  client_code: string;
};

export type CredentialsPayload =
  | AngelCredentialsPayload
  | TradeXCredentialsPayload
  | BearStreetCredentialsPayload
  | FirstockCredentialsPayload
  | FivePaisaCredentialsPayload;

export interface CredentialsResponse {
  success: boolean;
  session_id: string;
  status: string;
  requires_totp: boolean;
  node_session_id: string;
}

export interface StartPayload {
  session_id: string;
  saved_configuration_id?: string;
  strategy?: string;
  candle?: string;
  symbols?: { symbol: string; capital: number; stop_loss: number }[];
}

export interface LivePnlSymbol {
  unrealized_pnl: number;
  realized_pnl?: number;
  total_pnl?: number;
  qty?: number;
  ltp?: number;
  entry?: number;
  side?: string;
}

export interface LivePnlData {
  total_pnl: number;
  realized_pnl: number;
  live_unrealized_pnl: number;
  symbols: Record<string, LivePnlSymbol>;
  ts: number;
}

export interface LivePnlResponse {
  success: boolean;
  ready: boolean;
  data: LivePnlData | null;
  stopped: boolean;
  status: string | null;
}

export interface PnlSnapshot {
  sampled_at: string;
  source_ts?: number;
  market_date?: string;
  data: {
    total_pnl: number;
    realized_pnl: number;
    live_unrealized_pnl: number;
    symbols: Record<string, unknown>;
    ts?: number;
  };
}

export interface DashboardData {
  success: boolean;
  session_id: string;
  status: Record<string, unknown> | null;
  snapshot: Record<string, unknown> | null;
  logs: Record<string, unknown>[];
}

export interface SavedConfig {
  _id: string;
  name: string;
  description?: string;
  configuration: Record<string, unknown>;
  /** 1–5× position scale on this saved strategy. */
  leverage_multiplier?: number;
  created_at: string;
  updated_at?: string;
}

export interface TradingSession {
  _id: string;
  python_session_id: string;
  status: string;
  created_at: string;
  ended_at?: string;
  /** Present when the session ran a pre-live simulation (Angel One pyramid flow). */
  simulation_status?: string | null;
  simulation_started_at?: string | null;
  simulation_completed_at?: string | null;
  /** Cutoff: trades before this are simulation; at/after are live. */
  simulation_live_started_at?: string | null;
  simulation_live_switch_triggered?: boolean;
  simulation_trade_date?: string | null;
  configuration_name?: string | null;
}

export interface NamedAmount {
  label: string;
  value: number;
}

export interface MonthReturn {
  year: number;
  month: number;
  key: string;
  label: string;
  pnl: number | null;
  /** v2 stats onward. */
  returnPct?: number | null;
  tradingDays?: number;
  winDays?: number;
}

export interface DailyPerformance {
  date: string;
  pnl: number;
  cumulative: number;
  /** ≤ 0: distance below the running peak of cumulative P&L. */
  drawdown: number;
  drawdownPct: number | null;
  returnPct: number | null;
  symbols: number;
}

export interface WeekdayPerformance {
  label: string;
  pnl: number;
  avgPnl: number | null;
  days: number;
  winRate: number | null;
}

export interface SymbolPerformance {
  symbol: string;
  pnl: number;
  days: number;
  winRate: number | null;
}

/**
 * Account performance computed by the gateway from the same daily P&L as the
 * monthly result. Fields marked optional arrive with stats version 2.
 */
export interface PerformanceStats {
  version?: number;
  maxProfitScript: NamedAmount | null;
  maxLosingScript: NamedAmount | null;
  maxProfitDay: NamedAmount | null;
  maxLosingDay: NamedAmount | null;
  bestMonth?: NamedAmount | null;
  worstMonth?: NamedAmount | null;
  avgWinRate: number | null;
  symbolWinRate?: number | null;
  maxDrawdownPct: number | null;
  maxDrawdownAmount?: number | null;
  maxDrawdownDate?: string | null;
  currentDrawdownAmount?: number | null;
  avgRiskReward: number | null;
  overallReturnPct: number | null;
  totalPnl: number;
  startCapital: number | null;
  latestEquity?: number | null;
  grossProfit?: number | null;
  grossLoss?: number | null;
  profitFactor?: number | null;
  avgWinDay?: number | null;
  avgLossDay?: number | null;
  expectancy?: number | null;
  recoveryFactor?: number | null;
  sharpeRatio?: number | null;
  sortinoRatio?: number | null;
  maxWinStreak: number;
  maxLoseStreak: number;
  currentStreak?: { type: 'win' | 'loss'; length: number } | null;
  winningDays?: number;
  losingDays?: number;
  sessions?: number;
  symbolsTraded?: number;
  months: MonthReturn[];
  weekdays?: WeekdayPerformance[];
  symbols?: SymbolPerformance[];
  daily?: DailyPerformance[];
  tradingDays: number;
  asOfDate: string;
}

export const pluginApi = {
  submitCredentials(payload: CredentialsPayload) {
    return api.post<CredentialsResponse>(`${getBase()}/credentials`, payload);
  },

  /** `pin`: 5paisa only. It goes with the TOTP, never with the credentials. */
  submitTotp(session_id: string, totp: string, pin?: string) {
    return api.post<{
      success: boolean;
      session_id: string;
      message?: string;
      free_cash?: number;
      account_info?: {
        user?: string;
        free_cash?: number;
        balance_details?: Record<string, unknown>;
      };
    }>(`${getBase()}/totp`, pin ? { session_id, totp, pin } : { session_id, totp });
  },

  startTrading(payload: StartPayload) {
    return api.post(getStartPath(), payload);
  },

  stopTrading(sessionId: string) {
    // Stop squares off first; the gateway allows 150s for it
    return api.post(`${getBase()}/stop/${enc(sessionId)}`, undefined, { timeout: 160000 });
  },

  stopSession(sessionId: string) {
    return api.post(`${getBase()}/sessions/${enc(sessionId)}/stop`);
  },

  /** Close a session that has not started trading (e.g. from the config form). */
  abandonSession(sessionId: string) {
    return api.post(`${getBase()}/trading/${enc(sessionId)}/abandon`);
  },

  exitSymbol(sessionId: string, symbol: string) {
    return api.post(`${getBase()}/${enc(sessionId)}/exit-symbol/${enc(symbol)}`);
  },

  /** The engine's health and working orders (lib/engineState). */
  getEngineState(sessionId: string) {
    return api.get<Record<string, unknown>>(`${getBase()}/${enc(sessionId)}/engine-state`, { timeout: 12000 });
  },

  /** One-click control on the running engine: cancel_order, pause, resume, exit_urgent, adopt, mark_closed, preflight. */
  engineControl(sessionId: string, action: string, body: Record<string, unknown> = {}) {
    return api.post<{ success: boolean; message?: string; queued?: boolean }>(
      `${getBase()}/${enc(sessionId)}/control/${enc(action)}`, body, { timeout: 20000 },
    );
  },

  getActiveSession() {
    return api.get<{ success: boolean; session: TradingSession | null }>(`${getBase()}/trading/active-session`);
  },

  getSessions() {
    return api.get<{ success: boolean; sessions: TradingSession[] }>(`${getBase()}/trading/sessions`);
  },

  getSessionById(id: string) {
    return api.get(`${getBase()}/trading/sessions/${enc(id)}`);
  },

  deleteSession(id: string) {
    return api.delete(`${getBase()}/tradingsession/${enc(id)}`);
  },

  getPnlAggregate(year?: number, month?: number) {
    return api.get<Record<string, unknown>>(`${getBase()}/dashboard/pnl/aggregate`, { params: { year, month } });
  },

  /** Cached backend performance metrics (dashboard + month-over-month). */
  getPerformanceStats() {
    return api.get<{ success: boolean; stats: PerformanceStats }>(`${getBase()}/dashboard/performance-stats`);
  },

  getPnlSummary(sessionId: string, year?: number, month?: number) {
    return api.get(`${getBase()}/dashboard/pnl`, { params: { session_id: sessionId, year, month } });
  },

  getDashboard(sessionId?: string) {
    return api.get<DashboardData>(`${getBase()}/dashboard`, { params: { session_id: sessionId } });
  },

  /** Plugin DB session status document (object with nested `status`, optional `free_cash`). */
  getSessionStatus(sessionId: string) {
    return api.get<Record<string, unknown>>(`${getBase()}/sessions/${enc(sessionId)}/status`);
  },

  /** Live trade rows from the plugin engine (preferred for the Trade Logs tab). */
  getSessionTrades(sessionId: string) {
    return api.get<Record<string, unknown>[] | { logs?: Record<string, unknown>[]; rows?: Record<string, unknown>[] }>(
      `${getBase()}/sessions/${enc(sessionId)}/trades`
    );
  },

  /**
   * Plain-language error events for the user's own session (gateway keeps them until
   * 48h after the session ends). `since` returns only events changed after it.
   */
  getSessionEvents(sessionId: string, since?: string | null) {
    return api.get<unknown>(`${getBase()}/sessions/${enc(sessionId)}/events`, { params: { since: since || undefined } });
  },

  /**
   * Full live session state from the plugin VM (status, snapshot, execution trades).
   * Uses the user's latest session on the gateway — caller should verify python_session_id.
   */
  getFullSessionState() {
    return api.get<{
      success?: boolean;
      python_session_id?: string;
      status?: Record<string, unknown> | null;
      snapshot?: Record<string, unknown> | null;
      logs?: Record<string, unknown>[];
    }>(`${getBase()}/session`);
  },

  /** Current live P&L, including per-symbol `data.symbols`. */
  getLivePnl(sessionId: string) {
    return api.get<LivePnlResponse>(`${getBase()}/trading/live-pnl/${enc(sessionId)}`);
  },

  /**
   * Live-only from the ~13:00 handoff. Simulation snapshots are not included;
   * simulation P&L is `GET /trading/pyramid-pnl/:id`.
   * `step` = decimation bucket in seconds (last snapshot per bucket); omit for
   * the server default (~480 points). Each snapshot already includes
   * `data.symbols` (per-ticker P&L) — the chart filters/combines tickers on the
   * client; there is no separate ticker endpoint.
   */
  getLivePnlHistory(sessionId: string, date?: string, step?: number) {
    return api.get<{ success: boolean; snapshots: PnlSnapshot[] }>(
      `${getBase()}/trading/live-pnl/${enc(sessionId)}/history`,
      { params: { date, step } }
    );
  },

  /** Simulation P&L at the pyramid snapshot. Live P&L does not include this. */
  getPyramidPnl(sessionId: string) {
    return api.get<Record<string, unknown>>(`${getBase()}/trading/pyramid-pnl/${enc(sessionId)}`);
  },

  /** Symbols the engine exited for RMS / risk — often missing from the trade log. */
  getExitedSymbols(sessionId: string) {
    return api.get<{
      success: boolean;
      session_id?: string;
      count?: number;
      symbols?: Record<string, unknown>[];
      message?: string;
    }>(`${getBase()}/trading/exited-symbols/${enc(sessionId)}`);
  },

  downloadTradebook(sessionId: string) {
    return api.get<Blob>(`${getBase()}/trading/${enc(sessionId)}/final-tradebook`, { responseType: 'blob' });
  },

  /** Stored trading-logs CSV from the plugin DB (works for ended sessions). */
  downloadSessionLogs(sessionId: string) {
    return api.get<Blob>(`${getBase()}/sessions/${enc(sessionId)}/download`, { responseType: 'blob' });
  },

  getSavedConfigs() {
    return api.get<{ success: boolean; configurations: SavedConfig[] }>(`${getBase()}/saved-configurations`);
  },

  createSavedConfig(name: string, configuration: Record<string, unknown>, description?: string) {
    return api.post(`${getBase()}/saved-configurations`, { name, description, configuration });
  },

  updateSavedConfig(id: string, data: {
    name?: string;
    description?: string;
    configuration?: Record<string, unknown>;
  }) {
    return api.put(`${getBase()}/saved-configurations/${enc(id)}`, data);
  },

  deleteSavedConfig(id: string) {
    return api.delete(`${getBase()}/saved-configurations/${enc(id)}`);
  },

  /** Set leverage multiplier (1–5) on a saved configuration for the active broker. */
  setSavedConfigLeverage(configuration_id: string, leverage_multiplier: number) {
    return api.patch<{
      success: boolean;
      message?: string;
      configuration?: SavedConfig;
    }>(`${getBase()}/saved-configurations/leverage`, {
      configuration_id,
      leverage_multiplier,
    });
  },
};
