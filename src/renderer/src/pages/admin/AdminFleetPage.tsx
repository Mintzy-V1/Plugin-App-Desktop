import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, History, Lock, Pencil, RefreshCw, Server } from 'lucide-react';
import { DataTable } from '../../components/ui/DataTable';
import { StatusPill } from '../../components/ui/StatusPill';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import StrategyDialog from '../../components/admin/StrategyDialog';
import { AccountHistoryDrawer, CancelPendingDialog, RenameAccountDialog } from '../../components/admin/FleetDialogs';
import {
  EmptyState, LoadError, Spinner, brokerLabel, formatDateTime, inputClass, secondaryButtonClass,
} from '../../components/admin/adminFormat';
import {
  AccountName, ENGINE_STATUS_LABELS, EngineStatusBadge, HealthBadge, StrategyChips, accountText, engineHealth,
  fleetErrorMessage, formatIstDay, shortSha, strategyLabel,
} from '../../components/admin/fleetFormat';
import { adminApi, type BrokerAccount, type Engine, type EngineStatus } from '../../lib/adminApi';
import { sessionStatusLabel } from '../../lib/sessionStatus';
import { MARKET_LOCK_REASON, MARKET_LOCK_TEXT, cancelLockReason, isStrategyLockHours, strategyLockReason } from '../../lib/strategyLock';

const STATUS_HELP: Record<EngineStatus, string> = {
  active: 'Its account can log in again.',
  disabled: 'Its account cannot log in until you set it back to active (once the gateway routes from the database).',
};

function SectionHeader({ title, subtitle, action }: { title: string; subtitle: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-2">
      <div className="min-w-0">
        <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
        <p className="text-[12px] text-muted">{subtitle}</p>
      </div>
      {action}
    </div>
  );
}

/** The strategies to offer: what the VM runs, plus the current one if the VM stopped listing it. */
function strategyOptions(account: BrokerAccount): string[] {
  const list = [...(account.engine?.strategies ?? [])];
  if (account.strategy && !list.includes(account.strategy)) list.unshift(account.strategy);
  return list;
}

/** Master only: the strategy each broker account runs on its engine VM. */
export default function AdminFleetPage() {
  const toast = useToast();
  const [engines, setEngines] = useState<Engine[] | null>(null);
  const [accounts, setAccounts] = useState<BrokerAccount[] | null>(null);
  const [enginesFailed, setEnginesFailed] = useState(false);
  const [accountsFailed, setAccountsFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState('');

  const [probing, setProbing] = useState<Set<string>>(() => new Set());
  const [statusChange, setStatusChange] = useState<{ engine: Engine; status: EngineStatus } | null>(null);
  const [statusBusy, setStatusBusy] = useState(false);
  /** The account and the strategy picked in its dropdown. */
  const [changing, setChanging] = useState<{ accountKey: string; strategy: string } | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [historyFor, setHistoryFor] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  /** Ticks so the market-hours lock opens and closes without a reload. */
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);
  const marketLocked = isStrategyLockHours(now);

  const loadEngines = useCallback(async () => {
    try {
      const res = await adminApi.listEngines();
      setEngines(res.data.engines);
      setEnginesFailed(false);
    } catch (err) {
      setEnginesFailed(true);
      throw err;
    }
  }, []);

  const loadAccounts = useCallback(async () => {
    try {
      const res = await adminApi.listBrokerAccounts();
      setAccounts(res.data.accounts);
      setAccountsFailed(false);
    } catch (err) {
      setAccountsFailed(true);
      throw err;
    }
  }, []);

  /** Both lists. Rejects when either fails. */
  const loadAll = useCallback(async () => {
    setRefreshing(true);
    const results = await Promise.allSettled([loadEngines(), loadAccounts()]);
    setRefreshing(false);
    const failed = results.find((r): r is PromiseRejectedResult => r.status === 'rejected');
    if (failed) throw failed.reason;
  }, [loadEngines, loadAccounts]);

  const refresh = useCallback(() => {
    loadAll().catch(() => toast.error('Could not load the fleet'));
  }, [loadAll, toast]);

  useEffect(() => { refresh(); }, [refresh]);

  const replaceEngine = (engine: Engine) => setEngines(list => list?.map(e => e.key === engine.key ? engine : e) ?? [engine]);

  const probe = async (engine: Engine) => {
    setProbing(s => new Set(s).add(engine.key));
    try {
      const res = await adminApi.probeEngine(engine.key);
      replaceEngine(res.data.engine);
      const p = res.data.engine.probe;
      if (p?.ok) toast.success(`${engine.name} answered`);
      else toast.error(`${engine.name} did not answer${p?.error ? `: ${p.error}` : ''}`);
      // The account rows show the VM's health and strategies too.
      loadAccounts().catch(() => {});
    } catch (err) {
      toast.error(fleetErrorMessage(err, `Could not probe ${engine.name}.`).message);
    }
    setProbing(s => { const next = new Set(s); next.delete(engine.key); return next; });
  };

  const applyStatus = async () => {
    if (!statusChange) return;
    setStatusBusy(true);
    try {
      const res = await adminApi.updateEngine(statusChange.engine.key, { status: statusChange.status });
      replaceEngine(res.data.engine);
      toast.success(`${statusChange.engine.name} is now ${ENGINE_STATUS_LABELS[statusChange.status].toLowerCase()}`);
      setStatusChange(null);
      loadAccounts().catch(() => {});
    } catch (err) {
      toast.error(fleetErrorMessage(err, 'Could not change the engine status.').message);
    }
    setStatusBusy(false);
  };

  const accountFor = (key: string | null | undefined) => (key ? accounts?.find(a => a.account_key === key) ?? null : null);
  const engineFor = (key: string | null | undefined) => (key ? engines?.find(e => e.key === key) ?? null : null);
  const q = query.trim().toLowerCase();
  const visibleAccounts = (accounts ?? []).filter(a => !q || [a.account_key, a.label, a.engine?.name, a.engine?.key, a.strategy, a.pending?.strategy]
    .some(v => v?.toLowerCase().includes(q)));
  const changingAccount = accountFor(changing?.accountKey);
  const cancellingAccount = accountFor(cancelling);
  const historyAccount = accountFor(historyFor);
  const renamingAccount = accountFor(renaming);

  return (
    <div className="page-stack">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 flex-1 text-[12px] text-muted">
          Each account stays on its own engine VM (its broker-registered static IP). Choose the strategy it runs there: a change takes effect at its next broker login, and a running session keeps its strategy. Nobody can change a strategy during market hours ({MARKET_LOCK_TEXT}). Every change is kept in the account’s history and the audit log.
        </p>
        <button type="button" onClick={refresh} disabled={refreshing} className={secondaryButtonClass}>
          {refreshing ? <Spinner className="h-3.5 w-3.5" /> : <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />} Refresh
        </button>
      </div>

      {/* Broker accounts ------------------------------------------------------ */}
      <SectionHeader
        title="Broker accounts"
        subtitle="The strategy each account runs, today and from the next day"
      />
      {marketLocked && (
        <div role="status" className="flex items-start gap-2 rounded-lg border border-attention/40 bg-attention/10 px-3 py-2 text-[12px] text-ink">
          <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-attention" aria-hidden="true" />
          <p>Strategy changes are locked during market hours ({MARKET_LOCK_TEXT}), for everyone including the master. Changes already scheduled still take effect. They open again at 3:30 PM IST.</p>
        </div>
      )}
      {!accounts && !accountsFailed && <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted"><Spinner /> Loading accounts…</div>}
      {!accounts && accountsFailed && <LoadError title="Could not load broker accounts" onRetry={refresh} />}
      {accounts && accountsFailed && <LoadError title="Accounts could not refresh. What is shown may be out of date." onRetry={refresh} />}
      {accounts && accounts.length === 0 && <EmptyState title="No broker accounts yet" body="Accounts are set up by the gateway's import script (scripts/import-engine-routing.mjs)." />}
      {accounts && accounts.length > 0 && <>
        <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search name, account, engine or strategy…"
          aria-label="Search broker accounts" className={`${inputClass} w-full`} />
        <DataTable caption="Broker accounts" rows={visibleAccounts} rowKey={a => a.account_key} minWidth={1040} emptyTitle="No accounts match this search"
          isProblem={a => !!a.engine && a.engine.status === 'active' && !a.engine.healthy}
          columns={[
            { id: 'account', header: 'Account', cell: a => (
              <div className="flex min-w-0 items-start gap-1.5">
                <AccountName accountKey={a.account_key} label={a.label} strong />
                <button type="button" onClick={() => setRenaming(a.account_key)} aria-label={`Rename ${accountText(a.account_key, a.label)}`}
                  title={a.label ? 'Rename' : 'Add the account holder’s name'}
                  className="shrink-0 rounded p-1 text-muted hover:bg-subtle hover:text-ink">
                  <Pencil className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            ) },
            { id: 'broker', header: 'Broker', cell: a => brokerLabel(a.broker) },
            { id: 'engine', header: 'Engine VM', cell: a => {
              if (!a.engine) return <span className="text-xs text-muted">Not set up</span>;
              const engine = engineFor(a.engine.key);
              return (
                <div className="min-w-0">
                  <p className="text-ink">{a.engine.name}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-xs text-muted">{a.engine.key}</span>
                    {engine && engineHealth(engine) !== 'ok' && <HealthBadge engine={engine} detail={false} />}
                    {a.engine.status === 'disabled' && <EngineStatusBadge status="disabled" />}
                  </div>
                </div>
              );
            } },
            { id: 'strategy', header: 'Strategy', cell: a => {
              const lock = strategyLockReason(a, now);
              const options = strategyOptions(a);
              const value = a.strategy ?? '';
              return (
                <div className="min-w-0">
                  <select aria-label={`Strategy of ${accountText(a.account_key, a.label)}`} value={value} disabled={!!lock}
                    title={lock ?? 'Change the strategy this account runs'}
                    onChange={(ev) => { if (ev.target.value && ev.target.value !== value) setChanging({ accountKey: a.account_key, strategy: ev.target.value }); }}
                    className={`${inputClass} py-1.5 font-mono text-[12px] font-semibold disabled:cursor-not-allowed disabled:opacity-70`}>
                    {!value && <option value="">—</option>}
                    {options.map(s => <option key={s} value={s}>{strategyLabel(s)}</option>)}
                  </select>
                  {lock && lock !== MARKET_LOCK_REASON && <p className="mt-1 max-w-56 text-[11px] text-muted">{lock}</p>}
                </div>
              );
            } },
            { id: 'pending', header: 'Scheduled', cell: a => {
              if (!a.pending) return <span className="text-xs text-muted">—</span>;
              return (
                <div className="min-w-0">
                  <p className="flex items-center gap-1 font-mono text-[12px] font-semibold text-attention">
                    <ArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                    {strategyLabel(a.pending.strategy)}
                  </p>
                  <p className="mt-0.5 text-xs text-muted" title={a.pending.reason}>
                    from {formatIstDay(a.pending.effective_from)}{a.pending.requested_by ? ` · by ${a.pending.requested_by}` : ''}
                  </p>
                  <button type="button" onClick={() => setCancelling(a.account_key)} disabled={!!cancelLockReason(now)}
                    title={cancelLockReason(now) ?? 'Cancel the scheduled change'}
                    className="mt-1 text-xs font-semibold text-loss hover:underline disabled:cursor-not-allowed disabled:text-muted disabled:no-underline">Cancel</button>
                </div>
              );
            } },
            { id: 'session', header: 'Session', cell: a => a.active_session
              ? (
                <div>
                  <StatusPill tone="ok">Open</StatusPill>
                  <p className="mt-1 whitespace-nowrap text-xs text-muted">
                    {sessionStatusLabel(a.active_session.status)}{a.active_session.strategy ? ` · ${strategyLabel(a.active_session.strategy)}` : ''} · {formatDateTime(a.active_session.created_at)}
                  </p>
                </div>
              )
              : <span className="text-xs text-muted">—</span> },
            { id: 'actions', header: 'Actions', align: 'right', cell: a => (
              <div className="flex items-center justify-end gap-2">
                <button type="button" onClick={() => setHistoryFor(a.account_key)} aria-label={`History of ${accountText(a.account_key, a.label)}`} title="History" className={secondaryButtonClass}>
                  <History className="h-3.5 w-3.5" aria-hidden="true" /> History
                </button>
              </div>
            ) },
          ]} />
      </>}

      {/* Engines -------------------------------------------------------------- */}
      <div className="pt-2">
        <SectionHeader
          title="Engine VMs"
          subtitle="Each VM, its account, and the strategies it reports it can run"
        />
      </div>
      {!engines && !enginesFailed && <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted"><Spinner /> Loading engines…</div>}
      {!engines && enginesFailed && <LoadError title="Could not load engines" onRetry={refresh} />}
      {engines && enginesFailed && <LoadError title="Engines could not refresh. What is shown may be out of date." onRetry={refresh} />}
      {engines && engines.length === 0 && <EmptyState title="No engines yet" body="Engine VMs are set up by the gateway's import script (scripts/import-engine-routing.mjs)." />}
      {engines && engines.length > 0 && (
        <DataTable caption="Engine VMs" rows={engines} rowKey={e => e.key} minWidth={1040}
          isProblem={e => e.status === 'active' && !e.healthy}
          columns={[
            { id: 'engine', header: 'Engine VM', cell: e => (
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 font-semibold text-ink"><Server className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />{e.name}</p>
                <p className="mt-1 font-mono text-xs text-muted" title={e.base_url}>{e.key}</p>
              </div>
            ) },
            { id: 'broker', header: 'Broker', cell: e => brokerLabel(e.broker) },
            { id: 'account', header: 'Account', cell: e => e.account
              ? <AccountName accountKey={e.account.account_key} label={e.account.label} />
              : <span className="text-xs text-muted">None</span> },
            { id: 'strategies', header: 'Can run', cell: e => <StrategyChips strategies={e.strategies} /> },
            { id: 'health', header: 'Health', cell: e => <HealthBadge engine={e} /> },
            { id: 'release', header: 'Code', cell: e => (
              <div>
                <p className="whitespace-nowrap font-mono text-xs text-ink">{e.info?.engine ?? '—'}</p>
                <p className="mt-1 font-mono text-xs text-muted" title={e.info?.release ?? undefined}>{shortSha(e.info?.release)}</p>
                {e.probe?.active_sessions != null && <p className="mt-1 whitespace-nowrap text-xs text-muted">{e.probe.active_sessions} session{e.probe.active_sessions === 1 ? '' : 's'}</p>}
              </div>
            ) },
            { id: 'actions', header: 'Status', align: 'right', cell: e => (
              <div className="flex items-center justify-end gap-2">
                <button type="button" onClick={() => probe(e)} disabled={probing.has(e.key)} className={secondaryButtonClass}>
                  {probing.has(e.key) ? <Spinner className="h-3.5 w-3.5" /> : <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />} Probe now
                </button>
                <select aria-label={`Change status of ${e.name}`} value={e.status}
                  onChange={(ev) => { const status = ev.target.value as EngineStatus; if (status !== e.status) setStatusChange({ engine: e, status }); }}
                  className={`${inputClass} py-1.5 text-[12px]`}>
                  {(Object.keys(ENGINE_STATUS_LABELS) as EngineStatus[]).map(s => <option key={s} value={s}>{ENGINE_STATUS_LABELS[s]}</option>)}
                </select>
              </div>
            ) },
          ]} />
      )}

      <ConfirmDialog
        open={!!statusChange}
        title={statusChange ? `Set ${statusChange.engine.name} to ${ENGINE_STATUS_LABELS[statusChange.status].toLowerCase()}?` : ''}
        description={statusChange ? <>{STATUS_HELP[statusChange.status]}{statusChange.engine.account ? <> Its account is {accountText(statusChange.engine.account.account_key, statusChange.engine.account.label)}.</> : null}</> : null}
        confirmLabel={statusChange ? `Set ${ENGINE_STATUS_LABELS[statusChange.status].toLowerCase()}` : 'Confirm'}
        tone={statusChange?.status === 'active' ? 'warning' : 'danger'}
        busy={statusBusy}
        onConfirm={applyStatus}
        onCancel={() => { if (!statusBusy) setStatusChange(null); }}
      />

      {changingAccount && changing && (
        <StrategyDialog account={changingAccount} strategy={changing.strategy}
          onCancel={() => setChanging(null)}
          onReload={loadAll}
          onDone={(message) => { setChanging(null); toast.success(message); refresh(); }} />
      )}

      {cancellingAccount && (
        <CancelPendingDialog account={cancellingAccount}
          onCancel={() => setCancelling(null)}
          onReload={loadAll}
          onDone={() => { setCancelling(null); toast.success('Scheduled change cancelled'); refresh(); }} />
      )}

      {renamingAccount && (
        <RenameAccountDialog account={renamingAccount}
          onCancel={() => setRenaming(null)}
          onReload={loadAll}
          onDone={(account) => {
            setRenaming(null);
            setAccounts(list => list?.map(a => a.account_key === account.account_key ? account : a) ?? [account]);
            toast.success(account.label ? `Named ${account.label}` : 'Name removed');
            refresh();
          }} />
      )}

      {historyAccount && (
        <AccountHistoryDrawer account={historyAccount} onClose={() => setHistoryFor(null)} />
      )}
    </div>
  );
}
