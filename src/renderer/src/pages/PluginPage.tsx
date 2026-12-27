import { useState, useEffect, useRef } from 'react';
import { Code2, Plus } from 'lucide-react';
import ConnectBrokerForm, { brokerFromProfile } from '../components/plugin/ConnectBrokerForm';
import { brokerInfo } from '../lib/brokers';
import MorningLoginBanner from '../components/plugin/MorningLoginBanner';
import { useAuth } from '../context/AuthContext';
import TwoFactorAuth from '../components/plugin/TwoFactorAuth';
import SessionConfigForm from '../components/plugin/SessionConfigForm';
import NoBalanceScreen from '../components/plugin/NoBalanceScreen';
import LiveSessionDashboard from '../components/plugin/LiveSessionDashboard';
import PluginSidebar from '../components/plugin/PluginSidebar';
import SavedStrategiesView from '../components/plugin/SavedStrategiesView';
import ConfirmDialog from '../components/ui/ConfirmDialog';
import { Spinner } from '../components/ui/Feedback';
import { useToast } from '../components/ui/Toast';
import { pluginApi } from '../lib/pluginApi';
import type { TradingSession } from '../lib/pluginApi';
import { isConfigurableSessionStatus, isTerminalSessionStatus } from '../lib/sessionStatus';
import { pluginErrorMessage } from '../lib/pluginErrors';
import { buildStartPayloadFromConfiguration } from '../lib/pluginTradingConfig';
import { clearRememberedBrokerCash, pickCash, rememberBrokerCash } from '../lib/brokerCash';
import { isStartBlockedForNoCash, NO_CASH_START_MESSAGE, readLoginCash, rememberLoginCash } from '../lib/noCashGuard';

type PluginView = 'empty' | 'broker' | '2fa' | 'config' | 'dashboard' | 'saved';

const PANEL_KEY = 'mintzy.plugin.sessionsOpen';

/** A session with a pending backend scheduled start (10:30 AM) — opens the dashboard, not config. */
function hasPendingScheduledStart(s: TradingSession | null | undefined): boolean {
  return (s as { scheduled_start?: { status?: string } } | null | undefined)?.scheduled_start?.status === 'pending';
}

export default function PluginPage({ initialSession = null }: { initialSession?: TradingSession | null }) {
  const toast = useToast();
  const { user } = useAuth();
  const broker = brokerFromProfile(user?.broker);
  const skipTotp = broker !== 'unsupported' && brokerInfo(broker).skipTotp;
  const [view, setView] = useState<PluginView>(() => {
    if (!initialSession?.python_session_id) return 'empty';
    if (isConfigurableSessionStatus(initialSession.status) && !hasPendingScheduledStart(initialSession)) return 'config';
    return 'dashboard';
  });
  const [sessionId, setSessionId] = useState<string | null>(initialSession?.python_session_id ?? null);
  const [sessionStatus, setSessionStatus] = useState<string | undefined>(initialSession?.status);
  const [freeCash, setFreeCash] = useState<number | null>(null);
  // The free cash from a session's own TOTP login response: what the no-cash check goes by.
  const [loginCash, setLoginCash] = useState<{ sessionId: string; cash: number } | null>(null);
  const [sessions, setSessions] = useState<TradingSession[]>([]);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [pendingDelete, setPendingDelete] = useState<TradingSession | null>(null);
  const [quickStarting, setQuickStarting] = useState(false);
  const [sessionsOpen, setSessionsOpen] = useState(() => {
    try { return localStorage.getItem(PANEL_KEY) === '1'; } catch { return false; }
  });

  const toggleSessions = () => {
    setSessionsOpen(prev => {
      const next = !prev;
      try { localStorage.setItem(PANEL_KEY, next ? '1' : '0'); } catch { /* ignore */ }
      return next;
    });
  };

  const fetchSessions = () => {
    pluginApi.getSessions().then(res => setSessions(res.data.sessions || [])).catch(() => {
      toast.error('Could not load your sessions');
    });
  };

  useEffect(() => { fetchSessions(); }, [user?.id]);

  // Auto-collapse session panel when entering live dashboard to free space for charts
  useEffect(() => {
    if (view === 'dashboard') setSessionsOpen(false);
  }, [view]);

  const selectedIdRef = useRef<string | null>(null);

  const handleBrokerSuccess = (sid: string, reqTotp: boolean) => {
    setSessionId(sid);
    setFreeCash(null);
    // The remembered balance predates this login; don't warn from it.
    clearRememberedBrokerCash();
    selectedIdRef.current = sid;
    setView(reqTotp ? '2fa' : 'config');
    // Without a TOTP step there is no login response with the balance, so read it from the session.
    if (!reqTotp) {
      pluginApi.getSessionStatus(sid).then(res => {
        const cash = pickCash(res.data);
        if (selectedIdRef.current !== sid || cash == null) return;
        setFreeCash(cash);
        rememberBrokerCash(cash);
      }).catch(() => {});
    }
  };

  const handleSelectSession = (s: TradingSession) => {
    if (!s.python_session_id) {
      toast.error('This session has no ID and cannot be opened.');
      return;
    }

    const id = s.python_session_id;
    selectedIdRef.current = id;
    setSessionId(id);
    setSessionStatus(s.status);
    setFreeCash(null);

    pluginApi.getSessionStatus(id).then(res => {
      // The user may have opened another session while this was loading.
      if (selectedIdRef.current !== id) return;
      const cash = pickCash(res.data);
      if (cash != null) {
        setFreeCash(cash);
        // An ended session's cash is stale; only a current session updates the remembered value.
        if (!isTerminalSessionStatus(s.status)) rememberBrokerCash(cash);
      }
    }).catch(() => {});

    if (isConfigurableSessionStatus(s.status) && !hasPendingScheduledStart(s)) {
      setView('config');
      return;
    }

    // Live and past sessions both open the session detail view.
    // Past sessions render read-only (logs, P&L history, tradebook download).
    setView('dashboard');
  };

  useEffect(() => {
    if (!initialSession?.python_session_id) return;
    handleSelectSession(initialSession);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- open once when arriving from Dashboard
  }, [initialSession?._id]);

  const confirmDeleteSession = async () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setDeletingId(target._id);
    try {
      await pluginApi.deleteSession(target._id);
      toast.success('Session deleted');
      fetchSessions();
    } catch {
      toast.error('Could not delete the session. Please try again.');
    }
    setDeletingId(null);
    setPendingDelete(null);
  };

  // A session with no broker cash gets its own page instead of Configure Session.
  const [cashCheck, setCashCheck] = useState<{ sessionId: string; blocked: boolean } | null>(null);
  const configuring = view === 'config' && !!sessionId;
  // Kept across a page change or restart: a reopened session goes by its own login too.
  const thisLoginCash = (loginCash && loginCash.sessionId === sessionId ? loginCash.cash : null)
    ?? (sessionId ? readLoginCash(sessionId) : null);
  // The session on screen now, for checks that finish after the user may have moved on.
  const currentSessionRef = useRef(sessionId);
  currentSessionRef.current = sessionId;

  useEffect(() => {
    if (!configuring || !sessionId) {
      setCashCheck(null);
      return;
    }
    let cancelled = false;
    const done = (blocked: boolean) => { if (!cancelled) setCashCheck({ sessionId, blocked }); };
    isStartBlockedForNoCash(sessionId, thisLoginCash).then(done, () => done(false));
    return () => { cancelled = true; };
  }, [configuring, sessionId, thisLoginCash]);

  const checkingCash = configuring && cashCheck?.sessionId !== sessionId;
  const noBalance = configuring && !checkingCash && !!cashCheck?.blocked;

  const handleAbandoned = () => {
    toast.success('Session abandoned');
    setSessionId(null);
    setSessionStatus(undefined);
    setFreeCash(null);
    setView('empty');
    fetchSessions();
  };

  const handleUseSavedConfig = (configId: string, configuration: Record<string, unknown>) => {
    if (!sessionId || quickStarting) return;
    const payload = buildStartPayloadFromConfiguration(configuration);
    if (payload.symbols.length === 0) {
      toast.error('This strategy has no symbols to start with.');
      return;
    }
    setQuickStarting(true);
    const startPayload = {
      session_id: sessionId,
      saved_configuration_id: configId,
      ...payload,
    };
    isStartBlockedForNoCash(sessionId, thisLoginCash)
      .then(async (blocked) => {
        // The user opened another session while the cash was being checked: start nothing.
        if (currentSessionRef.current !== startPayload.session_id) return;
        if (blocked) {
          toast.error(NO_CASH_START_MESSAGE);
          return;
        }
        const res = await pluginApi.startTrading(startPayload);
        const scheduled = !!(res.data as { scheduled?: boolean } | undefined)?.scheduled;
        toast.success(scheduled ? 'Trading will auto-start at 10:30 AM' : 'Trading started from saved strategy');
        if (currentSessionRef.current === startPayload.session_id) {
          setSessionStatus(scheduled ? 'authenticated' : 'trading_active');
          setView('dashboard');
        }
        fetchSessions();
      })
      .catch((err: any) => {
        toast.error(pluginErrorMessage(err, 'Could not start trading from this strategy. Please try again.'));
      })
      .finally(() => setQuickStarting(false));
  };

  return (
    <div className="flex h-full min-h-0">
      <PluginSidebar
        sessions={sessions}
        activeSessionId={sessionId}
        onNewSession={() => { setSessionId(null); setFreeCash(null); setSessionStatus(undefined); setView('broker'); setSessionsOpen(true); }}
        onSelectSession={handleSelectSession}
        onSavedStrategies={() => setView('saved')}
        onDeleteSession={id => {
          const s = sessions.find(x => x._id === id);
          if (s) setPendingDelete(s);
        }}
        deletingId={deletingId}
        collapsed={!sessionsOpen}
        onToggle={toggleSessions}
      />

      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto [scrollbar-gutter:stable]">
        <div key={view} className="page-pad animate-fade-in min-h-full">
          {view === 'dashboard' && sessionId && (
            <LiveSessionDashboard
              key={sessionId}
              sessionId={sessionId}
              initialStatus={sessionStatus}
              initialFreeCash={freeCash}
              readOnly={isTerminalSessionStatus(sessionStatus)}
              onStop={() => { setView('empty'); setSessionStatus(undefined); fetchSessions(); }}
              onConfigure={() => setView('config')}
            />
          )}
          {(['empty','broker','2fa','config'] as PluginView[]).includes(view) && <MorningLoginBanner broker={broker} />}
          {(['broker','2fa','config'] as PluginView[]).includes(view) && !noBalance && <ol aria-label="Session setup progress" className="mx-auto mb-7 flex w-full max-w-xl items-center justify-center gap-3 text-xs text-muted">
            {(skipTotp ? [{id:'broker',label:'Connect broker'},{id:'config',label:'Configure'}] : [{id:'broker',label:'Connect broker'},{id:'2fa',label:'Verify'},{id:'config',label:'Configure'}]).map((step, index) => <li key={step.id} aria-current={step.id === view ? 'step' : undefined} className={`flex items-center gap-2 ${step.id === view ? 'font-semibold text-ink' : ''}`}><span className={`flex h-6 w-6 items-center justify-center rounded-full border ${step.id === view ? 'border-brand bg-gain-soft text-gain' : 'border-line bg-surface'}`}>{index+1}</span>{step.label}</li>)}
          </ol>}
          {view === 'broker' && (
            <div className="flex min-h-[480px] items-center justify-center py-2">
              <ConnectBrokerForm onSuccess={handleBrokerSuccess} onBack={() => setView('empty')} />
            </div>
          )}
          {view === '2fa' && sessionId && (
            <div className="flex min-h-[480px] items-center justify-center py-2">
              <TwoFactorAuth
                sessionId={sessionId}
                onSuccess={(info) => {
                  if (info?.freeCash != null) {
                    setFreeCash(info.freeCash);
                    setLoginCash({ sessionId, cash: info.freeCash });
                    rememberLoginCash(sessionId, info.freeCash);
                    rememberBrokerCash(info.freeCash);
                  }
                  setSessionStatus('authenticated');
                  setView('config');
                }}
                onBack={() => setView('broker')}
              />
            </div>
          )}
          {checkingCash && <Spinner label="Checking your broker balance…" />}
          {noBalance && sessionId && (
            <div className="flex min-h-[480px] items-center justify-center py-2">
              <NoBalanceScreen sessionId={sessionId} onAbandon={handleAbandoned} />
            </div>
          )}
          {configuring && !checkingCash && !noBalance && sessionId && (
            <div className="flex min-h-[480px] items-center justify-center py-2">
              <SessionConfigForm
                sessionId={sessionId}
                freeCash={freeCash}
                loginCash={thisLoginCash}
                onSuccess={(result) => {
                  setSessionStatus(result?.scheduled ? 'authenticated' : 'trading_active');
                  setView('dashboard');
                  fetchSessions();
                }}
                onAbandon={handleAbandoned}
                onBack={() => setView(skipTotp ? 'broker' : '2fa')}
              />
            </div>
          )}
          {view === 'saved' && (
            <SavedStrategiesView
              sessionId={sessionId}
              onUseConfig={handleUseSavedConfig}
              quickStarting={quickStarting}
              onBack={() => setView(sessionId ? 'dashboard' : 'empty')}
            />
          )}
          {view === 'empty' && (
            <div className="flex min-h-[480px] flex-col items-center justify-center py-8">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gain-soft ring-1 ring-gain/25">
                <Code2 className="h-6 w-6 text-gain" aria-hidden="true" />
              </div>
              <h2 className="mt-4 text-lg font-semibold tracking-tight text-ink">Ready to trade</h2>
              <p className="mt-1.5 max-w-sm text-center text-sm leading-relaxed text-muted">
                Connect your broker and start a session. Live charts and trade logs will appear here.
              </p>
              <button
                type="button"
                onClick={() => setView('broker')}
                className="mt-6 flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary transition-colors hover:bg-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/30"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                New session
              </button>
            </div>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={!!pendingDelete}
        title="Delete session?"
        description={<>This will permanently remove this session and its history from the list. The tradebook CSV will no longer be downloadable from here.</>}
        confirmLabel="Delete"
        tone="danger"
        busy={!!deletingId}
        onConfirm={confirmDeleteSession}
        onCancel={() => { if (!deletingId) setPendingDelete(null); }}
      />
    </div>
  );
}
