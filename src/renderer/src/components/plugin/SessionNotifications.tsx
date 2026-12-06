import { Pagination } from '../ui/Pagination';
import { usePagination } from '../../hooks/usePagination';
import { useState } from 'react';
import { BellOff, ChevronDown, ChevronRight, Copy } from 'lucide-react';
import { SEVERITY_LABEL, SEVERITY_STYLE, eventActionFor, type SessionEvent } from '../../lib/sessionEvents';
import { getBrokerKey } from '../../lib/pluginApi';

interface Props {
  events: SessionEvent[];
  /** Admin view: show each event's raw broker / engine details */
  raw: boolean;
  /** The user window closed (48h after the session ended) */
  expired: boolean;
  expiresAt: string | null;
  loaded: boolean;
  /** Event ids the viewer has not opened yet, highlighted */
  unread: Set<string>;
}

function formatIst(value: string): string {
  const ms = Date.parse(value);
  if (!Number.isFinite(ms)) return value || '-';
  return new Date(ms).toLocaleString('en-IN', {
    timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
  });
}

function RawBlock({ event }: { event: SessionEvent }) {
  const [copied, setCopied] = useState(false);
  const payload = {
    event_id: event.event_id,
    code: event.code,
    category: event.category,
    broker: event.broker,
    account: event.account,
    vm: event.vm,
    user_visible: event.user_visible,
    raw: event.raw,
  };
  const text = JSON.stringify(payload, null, 2);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // ignore
    }
  };
  return (
    <div className="mt-2 rounded-lg border border-line bg-subtle">
      <div className="flex items-center justify-between border-b border-line px-3 py-1.5">
        <span className="font-mono text-[11px] uppercase tracking-wider text-muted">raw</span>
        <button type="button" onClick={copy} className="flex items-center gap-1 text-[11px] font-medium text-muted hover:text-ink">
          <Copy className="h-3 w-3" aria-hidden="true" /> {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="max-h-72 overflow-auto px-3 py-2 font-mono text-[11px] leading-relaxed whitespace-pre-wrap break-words text-muted">{text}</pre>
    </div>
  );
}

export default function SessionNotifications({ events, raw, expired, expiresAt, loaded, unread }: Props) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [severity, setSeverity] = useState('');
  const matchingEvents = events.filter(e => !severity || e.severity === severity);
  const pagination = usePagination(matchingEvents, 25, severity);

  if (expired) {
    return (
      <div className="rounded-xl border border-dashed border-line bg-surface px-6 py-10 text-center">
        <BellOff className="mx-auto h-5 w-5 text-muted" aria-hidden="true" />
        <p className="mt-2 text-sm font-medium text-secondary">Notifications for this session have expired</p>
        <p className="mt-1 text-xs text-muted">They are kept for 48 hours after a session ends.</p>
      </div>
    );
  }

  if (!loaded && events.length === 0) {
    return <p className="rounded-xl border border-line/80 bg-surface px-6 py-10 text-center text-sm text-muted">Loading notifications…</p>;
  }

  if (loaded && events.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-line bg-surface px-6 py-10 text-center">
        <p className="text-sm font-medium text-secondary">No notifications</p>
        <p className="mt-1 text-xs text-muted">
          Problems with your broker, orders or Mintzy's services during this session will show up here.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-line/80 bg-surface">
      {!raw && events.length > 1 && <div className="flex items-center justify-between gap-3 border-b border-line p-4"><p className="text-sm font-medium text-ink">Session notifications</p><select aria-label="Filter notification severity" value={severity} onChange={e => setSeverity(e.target.value)} className="rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink"><option value="">All severities</option><option value="critical">Critical</option><option value="error">Error</option><option value="warning">Warning</option><option value="info">Info</option></select></div>}
      {!raw && expiresAt && (
        <p className="border-b border-line bg-subtle px-4 py-2 text-[11px] text-muted">
          Kept until {formatIst(expiresAt)} IST (48 hours after the session ended).
        </p>
      )}
      <ul className="divide-y divide-line">
        {(raw ? events : pagination.rows).map((e) => {
          // The user view speaks the user's broker; the admin view keeps the engine's text.
          const action = raw ? e.action : eventActionFor(e, getBrokerKey());
          const style = SEVERITY_STYLE[e.severity];
          const isOpen = !!open[e.event_id];
          const isUnread = unread.has(e.event_id);
          return (
            <li key={e.event_id} className={`border-l-4 px-4 py-3 ${style.accent} ${isUnread ? 'bg-attention-soft' : ''}`}>
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wide ring-1 ${style.chip}`}>
                  {SEVERITY_LABEL[e.severity]}
                </span>
                <span className="text-[13px] font-semibold text-ink">{e.title}</span>
                {e.symbol && (
                  <span className="rounded bg-subtle px-1.5 py-0.5 font-mono text-[11px] font-semibold text-secondary">{e.symbol}</span>
                )}
                {e.count > 1 && (
                  <span className="text-[11px] font-medium text-muted" title="How many times this happened">×{e.count}</span>
                )}
                {raw && !e.user_visible && (
                  <span className="rounded bg-subtle px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-secondary">Admin only</span>
                )}
                <span className="ml-auto text-[11px] text-muted">
                  {e.count > 1 ? `${formatIst(e.first_at)} – ${formatIst(e.last_at)}` : formatIst(e.last_at)}
                </span>
              </div>
              {e.message && <p className="mt-1 break-words text-[13px] leading-relaxed text-secondary">{e.message}</p>}
              {action && <p className="mt-1 break-words text-[12px] leading-relaxed text-muted"><span className="font-semibold">What you can do:</span> {action}</p>}
              <div className="mt-1.5 flex items-center gap-3 text-[11px] text-muted">
                <span className="font-mono">Ref {e.event_id}</span>
                {raw && (
                  <span className="font-mono">{e.code}</span>
                )}
                {raw && (
                  <button
                    type="button"
                    onClick={() => setOpen((prev) => ({ ...prev, [e.event_id]: !isOpen }))}
                    className="flex items-center gap-0.5 font-semibold text-secondary hover:text-ink"
                    aria-expanded={isOpen}
                  >
                    {isOpen ? <ChevronDown className="h-3 w-3" aria-hidden="true" /> : <ChevronRight className="h-3 w-3" aria-hidden="true" />}
                    Raw details
                  </button>
                )}
              </div>
              {raw && isOpen && <RawBlock event={e} />}
            </li>
          );
        })}
      </ul>
      {!raw && loaded && matchingEvents.length === 0 && <p className="p-8 text-center text-sm text-muted">No notifications match this severity.</p>}
      {!raw && events.length > 25 && <Pagination {...pagination} label="Notifications" />}
    </div>
  );
}
