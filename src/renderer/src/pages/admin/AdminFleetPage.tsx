import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, History, Pencil, RefreshCw, Server } from 'lucide-react';
import { DataTable } from '../../components/ui/DataTable';
import { StatusPill } from '../../components/ui/StatusPill';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import { useToast } from '../../components/ui/Toast';
import AssignmentDialog from '../../components/admin/AssignmentDialog';
import { AccountHistoryDrawer, CancelPendingDialog, RenameAccountDialog } from '../../components/admin/FleetDialogs';
import {
  EmptyState, LoadError, Spinner, brokerLabel, formatDateTime, inputClass, secondaryButtonClass,
} from '../../components/admin/adminFormat';
import {
  AccountName, ENGINE_STATUS_LABELS, EngineStatusBadge, HealthBadge, accountText, VerificationBadge, fleetErrorMessage, formatIstDay, shortSha,
} from '../../components/admin/fleetFormat';
import { adminApi, type BrokerAccount, type Engine, type EngineStatus } from '../../lib/adminApi';
import { sessionStatusLabel } from '../../lib/sessionStatus';

const STATUS_HELP: Record<EngineStatus, string> = {
  active: 'It can take an account again.',
  draining: 'It takes no new account. The account on it keeps running until you move it.',
  disabled: 'It takes no account. Move the account on it first, or it cannot be routed anywhere.',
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

/** Master only: which engine VM (and so which strategy) each broker account trades on. */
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
  /** Key of the account whose engine is being changed. */
  const [assigning, setAssigning] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState<string | null>(null);
  const [historyFor, setHistoryFor] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);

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

  /** Both lists: occupancy and pending moves span them. Rejects when either fails. */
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
    } catch (err) {
      toast.error(fleetErrorMessage(err, 'Could not change the engine status.').message);
    }
    setStatusBusy(false);
  };

  const engineByKey = (key: string | null | undefined) => (key ? engines?.find(e => e.key === key) : undefined);
  const accountFor = (key: string | null) => (key ? accounts?.find(a => a.account_key === key) ?? null : null);
  const q = query.trim().toLowerCase();
  const visibleAccounts = (accounts ?? []).filter(a => !q || [a.account_key, a.label, a.engine?.name, a.engine?.key, a.engine?.strategy]
    .some(v => v?.toLowerCase().includes(q)));
  const assigningAccount = accountFor(assigning);
  const cancellingAccount = accountFor(cancelling);
  const historyAccount = accountFor(historyFor);
  const renamingAccount = accountFor(renaming);

  return (
    <div className="page-stack">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 flex-1 text-[12px] text-muted">
          A change takes effect at the account’s next broker login; a running session never moves. Every change is kept in the account’s history and the audit log.
        </p>
        <button type="button" onClick={refresh} disabled={refreshing} className={secondaryButtonClass}>
          {refreshing ? <Spinner className="h-3.5 w-3.5" /> : <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />} Refresh
        </button>
      </div>

      {/* Engines -------------------------------------------------------------- */}
      <SectionHeader
        title="Engines"
        subtitle="Engine VMs, the strategy each one reports, and the account on it"
      />
      {!engines && !enginesFailed && <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted"><Spinner /> Loading engines…</div>}
      {!engines && enginesFailed && <LoadError title="Could not load engines" onRetry={refresh} />}
      {engines && enginesFailed && <LoadError title="Engines could not refresh. What is shown may be out of date." onRetry={refresh} />}
      {engines && engines.length === 0 && <EmptyState title="No engines yet" body="Engines are loaded by the gateway's import script (scripts/import-engine-routing.mjs)." />}
      {engines && engines.length > 0 && (
        <DataTable caption="Engines" rows={engines} rowKey={e => e.key} minWidth={1180}
          isProblem={e => e.status === 'active' && (!e.healthy || (!!e.probe?.strategy && e.probe.strategy !== e.strategy))}
          columns={[
            { id: 'engine', header: 'Engine', cell: e => (
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 font-semibold text-ink"><Server className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />{e.name}</p>
                <p className="mt-1 font-mono text-xs text-muted" title={e.base_url}>{e.key}</p>
              </div>
            ) },
            { id: 'broker', header: 'Broker', cell: e => brokerLabel(e.broker) },
            { id: 'strategy', header: 'Strategy', cell: e => (
              <div className="min-w-0">
                <p className="font-mono text-xs text-ink">{e.strategy}</p>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <VerificationBadge engine={e} />
                  {e.probe?.strategy && e.probe.strategy !== e.strategy && <span className="font-mono text-xs text-loss">reports {e.probe.strategy}</span>}
                </div>
              </div>
            ) },
            { id: 'health', header: 'Health', cell: e => <HealthBadge engine={e} /> },
            { id: 'release', header: 'Release', cell: e => (
              <div>
                <span className="font-mono text-xs" title={e.probe?.release ?? undefined}>{shortSha(e.probe?.release)}</span>
                {e.probe?.active_sessions != null && <p className="mt-1 whitespace-nowrap text-xs text-muted">{e.probe.active_sessions} session{e.probe.active_sessions === 1 ? '' : 's'}</p>}
              </div>
            ) },
            { id: 'account', header: 'Account', cell: e => (
              <div className="min-w-0">
                {e.occupant
                  ? <AccountName accountKey={e.occupant.account_key} label={e.occupant.label} />
                  : <span className="text-xs text-muted">Free</span>}
                {e.incoming && (
                  <p className="mt-1 flex items-center gap-1 text-xs text-attention" title={e.incoming.account_key}>
                    <ArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span className={e.incoming.label || accountFor(e.incoming.account_key)?.label ? '' : 'font-mono'}>
                      {e.incoming.label || accountFor(e.incoming.account_key)?.label || e.incoming.account_key}
                    </span>
                    <span className="whitespace-nowrap">from {formatIstDay(e.incoming.effective_from)}</span>
                  </p>
                )}
              </div>
            ) },
            { id: 'status', header: 'Status', cell: e => <EngineStatusBadge status={e.status} /> },
            { id: 'actions', header: 'Actions', align: 'right', cell: e => (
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

      {/* Broker accounts ------------------------------------------------------ */}
      <div className="pt-2">
        <SectionHeader
          title="Broker accounts"
          subtitle="Which engine each account logs in to, today and from the next day"
        />
      </div>
      {!accounts && !accountsFailed && <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted"><Spinner /> Loading accounts…</div>}
      {!accounts && accountsFailed && <LoadError title="Could not load broker accounts" onRetry={refresh} />}
      {accounts && accountsFailed && <LoadError title="Accounts could not refresh. What is shown may be out of date." onRetry={refresh} />}
      {accounts && accounts.length === 0 && <EmptyState title="No broker accounts yet" body="Accounts are loaded by the gateway's import script (scripts/import-engine-routing.mjs)." />}
      {accounts && accounts.length > 0 && <>
        <input type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Search name, account, engine or strategy…"
          aria-label="Search broker accounts" className={`${inputClass} w-full`} />
        <DataTable caption="Broker accounts" rows={visibleAccounts} rowKey={a => a.account_key} minWidth={1040} emptyTitle="No accounts match this search"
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
            { id: 'engine', header: 'Engine today', cell: a => a.engine
              ? <div><p className="text-ink">{a.engine.name}</p><p className="mt-1 font-mono text-xs text-muted">{a.engine.strategy}</p></div>
              : <span className="text-xs text-muted">Unassigned</span> },
            { id: 'pending', header: 'Scheduled', cell: a => {
              if (!a.pending) return <span className="text-xs text-muted">—</span>;
              const target = a.pending.engine_key ? engineByKey(a.pending.engine_key) : undefined;
              return (
                <div className="min-w-0">
                  <p className="flex items-center gap-1 text-attention">
                    <ArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                    {a.pending.engine_key ? (target?.name ?? a.pending.engine_key) : 'Unassign'}
                  </p>
                  {target && <p className="mt-0.5 font-mono text-xs text-muted">{target.strategy}</p>}
                  <p className="mt-0.5 text-xs text-muted" title={a.pending.reason}>
                    from {formatIstDay(a.pending.effective_from)}{a.pending.requested_by ? ` · by ${a.pending.requested_by}` : ''}
                  </p>
                  <button type="button" onClick={() => setCancelling(a.account_key)}
                    className="mt-1 text-xs font-semibold text-loss hover:underline">Cancel</button>
                </div>
              );
            } },
            { id: 'session', header: 'Session', cell: a => a.active_session
              ? <div><StatusPill tone="ok">Open</StatusPill><p className="mt-1 whitespace-nowrap text-xs text-muted">{sessionStatusLabel(a.active_session.status)} · {formatDateTime(a.active_session.created_at)}</p></div>
              : <span className="text-xs text-muted">—</span> },
            { id: 'actions', header: 'Actions', align: 'right', cell: a => (
              <div className="flex items-center justify-end gap-2">
                <button type="button" onClick={() => setAssigning(a.account_key)} disabled={!engines} className={secondaryButtonClass}>Change engine</button>
                <button type="button" onClick={() => setHistoryFor(a.account_key)} aria-label={`History of ${accountText(a.account_key, a.label)}`} title="History" className={secondaryButtonClass}>
                  <History className="h-3.5 w-3.5" aria-hidden="true" /> History
                </button>
              </div>
            ) },
          ]} />
      </>}

      <ConfirmDialog
        open={!!statusChange}
        title={statusChange ? `Set ${statusChange.engine.name} to ${ENGINE_STATUS_LABELS[statusChange.status].toLowerCase()}?` : ''}
        description={statusChange ? <>{STATUS_HELP[statusChange.status]}{statusChange.engine.occupant && statusChange.status !== 'active' ? <> It currently runs {accountText(statusChange.engine.occupant.account_key, statusChange.engine.occupant.label)}.</> : null}</> : null}
        confirmLabel={statusChange ? `Set ${ENGINE_STATUS_LABELS[statusChange.status].toLowerCase()}` : 'Confirm'}
        tone={statusChange?.status === 'active' ? 'warning' : 'danger'}
        busy={statusBusy}
        onConfirm={applyStatus}
        onCancel={() => { if (!statusBusy) setStatusChange(null); }}
      />

      {assigningAccount && engines && accounts && (
        <AssignmentDialog account={assigningAccount} accounts={accounts} engines={engines}
          onCancel={() => setAssigning(null)}
          onReload={loadAll}
          onDone={(message) => { setAssigning(null); toast.success(message); refresh(); }} />
      )}

      {cancellingAccount && engines && (
        <CancelPendingDialog account={cancellingAccount} engines={engines}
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
        <AccountHistoryDrawer account={historyAccount} engines={engines ?? []} onClose={() => setHistoryFor(null)} />
      )}
    </div>
  );
}
