import { useRef, useState } from 'react';
import { AlertOctagon, AlertTriangle, Check, Copy } from 'lucide-react';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import { useAlarm } from '../../hooks/useAlarm';

export interface AlertAction {
  label: string;
  onClick: () => void;
  /** danger: the loss-limiting action (Exit, Cancel); default: neutral */
  tone?: 'danger' | 'default';
  disabled?: boolean;
}

interface Props {
  open: boolean;
  tone: 'critical' | 'error';
  title: string;
  message: string;
  /** "What you can do" */
  action?: string;
  /** Reference the user can quote to Mintzy support */
  reference?: string;
  /** Extra context line, e.g. the stock and how many times it happened */
  meta?: string;
  onClose: () => void;
  /** Optional second button, e.g. open the Notifications tab */
  secondaryLabel?: string;
  onSecondary?: () => void;
  /** One-click options for this situation (e.g. Exit this stock, Cancel order) */
  actions?: AlertAction[];
}

/**
 * A popup for something the user must know about.
 *
 * Critical (money at risk: an exit failed, a position Mintzy does not own, the
 * broker logged out) covers the whole window, beeps every 8 s and closes only on
 * an explicit acknowledgement, never on a click outside or Escape.
 */
export default function AlertDialog({
  open, tone, title, message, action, reference, meta, onClose, secondaryLabel, onSecondary, actions,
}: Props) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const okRef = useRef<HTMLButtonElement>(null);
  const [copied, setCopied] = useState(false);
  const critical = tone === 'critical';
  useDialogFocus(open, dialogRef, okRef, onClose, !critical);
  useAlarm(open && critical);

  if (!open) return null;

  const Icon = critical ? AlertOctagon : AlertTriangle;

  const copyReference = async () => {
    if (!reference) return;
    try {
      await navigator.clipboard.writeText(reference);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard blocked: the reference stays visible to read out
    }
  };

  return (
    <div
      className={`animate-fade-in fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-sm ${critical ? 'bg-loss/30' : 'bg-overlay'}`}
      onMouseDown={(e) => { if (!critical && e.target === e.currentTarget) onClose(); }}
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="alert-dialog-title"
        aria-describedby="alert-dialog-message"
        className={`animate-scale-in max-h-full w-full overflow-y-auto rounded-xl border bg-surface p-5 shadow-xl ${critical ? 'max-w-lg border-2 border-loss/60' : 'max-w-md border-attention/20'}`}
      >
        <div className="flex items-start gap-3">
          <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${critical ? 'bg-loss-soft text-loss' : 'bg-attention-soft text-attention'}`}>
            <Icon className="h-4.5 w-4.5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 id="alert-dialog-title" className="text-[15px] font-semibold text-ink">{title}</h3>
            {meta && <p className="mt-0.5 text-[11px] font-medium uppercase tracking-wide text-muted">{meta}</p>}
            <p id="alert-dialog-message" className="mt-2 break-words text-sm leading-relaxed text-secondary">{message}</p>
            {action && (
              <div className="mt-3 rounded-lg bg-subtle px-3 py-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">What you can do</p>
                <p className="mt-0.5 text-[13px] leading-relaxed text-secondary">{action}</p>
              </div>
            )}
            {reference && (
              <button
                type="button"
                onClick={copyReference}
                className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-line px-2 py-1 font-mono text-[11px] text-secondary transition-colors hover:bg-subtle focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
                title="Copy this reference for Mintzy support"
              >
                {copied ? <Check className="h-3 w-3 text-brand" aria-hidden="true" /> : <Copy className="h-3 w-3" aria-hidden="true" />}
                Ref {reference}
              </button>
            )}
          </div>
        </div>
        {actions && actions.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {actions.map((a) => (
              <button
                key={a.label}
                type="button"
                onClick={a.onClick}
                disabled={a.disabled}
                className={`rounded-lg px-3 py-2 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 disabled:opacity-50 ${a.tone === 'danger'
                  ? 'bg-loss-action text-on-primary hover:brightness-95 focus-visible:ring-loss/40'
                  : 'border border-line text-secondary hover:bg-subtle focus-visible:ring-brand'}`}
              >
                {a.label}
              </button>
            ))}
          </div>
        )}
        <div className="mt-5 flex gap-2.5">
          {secondaryLabel && onSecondary && (
            <button
              type="button"
              onClick={onSecondary}
              className="flex-1 rounded-lg border border-line px-3 py-2 text-sm font-semibold text-secondary transition-colors hover:bg-subtle focus:outline-none focus-visible:ring-2 focus-visible:ring-brand"
            >
              {secondaryLabel}
            </button>
          )}
          <button
            ref={okRef}
            type="button"
            onClick={onClose}
            className={`flex-1 rounded-lg px-3 py-2 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 ${critical ? 'bg-loss-soft text-loss hover:brightness-95 focus-visible:ring-loss' : 'bg-attention-soft text-attention hover:brightness-95 focus-visible:ring-attention'}`}
          >
            {critical ? "I've seen this" : 'OK, got it'}
          </button>
        </div>
      </div>
    </div>
  );
}
