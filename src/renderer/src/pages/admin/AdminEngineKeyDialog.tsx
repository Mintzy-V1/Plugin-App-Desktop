import { useRef, useState } from 'react';
import { KeyRound } from 'lucide-react';
import { useDialogFocus } from '../../components/ui/useDialogFocus';
import { inputClass } from './adminFormat';

/**
 * Asks for the account owner's Mintzy API key before an admin runs an engine
 * action (cancel order, pause, adopt, ...). The key stays in this dialog's state
 * and is sent once; the gateway checks it against the session's owner.
 */
export default function AdminEngineKeyDialog({ title, account, busy, error, onSubmit, onCancel }: {
  title: string;
  account: string;
  busy: boolean;
  error: string;
  onSubmit: (apiKey: string) => void;
  onCancel: () => void;
}) {
  const [key, setKey] = useState('');
  const formRef = useRef<HTMLFormElement>(null);
  const keyRef = useRef<HTMLInputElement>(null);
  useDialogFocus(true, formRef, keyRef, onCancel, !busy);

  return (
    <div className="animate-fade-in fixed inset-0 z-50 flex items-center justify-center bg-overlay p-4 backdrop-blur-sm"
      onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onCancel(); }}>
      <form ref={formRef} role="dialog" aria-modal="true" aria-labelledby="admin-engine-title"
        onSubmit={(e) => { e.preventDefault(); if (key.trim()) onSubmit(key.trim()); }}
        className="animate-scale-in w-full max-w-sm rounded-xl border border-line bg-surface p-5 shadow-xl">
        <h3 id="admin-engine-title" className="text-[15px] font-semibold text-ink">{title}</h3>
        <label htmlFor="admin-engine-key" className="mt-4 flex items-center gap-1.5 text-[11px] font-medium text-muted">
          <KeyRound className="h-3 w-3" aria-hidden="true" /> Mintzy API key for {account}
        </label>
        <input ref={keyRef} id="admin-engine-key" type="password" value={key} disabled={busy}
          onChange={(e) => setKey(e.target.value)} autoComplete="off" spellCheck={false}
          placeholder="Paste the account’s API key" className={`${inputClass} mt-1 w-full font-mono`} />
        {error && <p role="alert" className="mt-2 text-[12px] text-loss">{error}</p>}
        <div className="mt-4 flex gap-2.5">
          <button type="button" onClick={onCancel} disabled={busy}
            className="flex-1 rounded-lg border border-line px-3 py-2 text-sm font-semibold text-secondary hover:bg-subtle">Cancel</button>
          <button type="submit" disabled={busy || !key.trim()}
            className="flex-1 rounded-lg bg-loss-action px-3 py-2 text-sm font-semibold text-on-primary disabled:opacity-50">
            {busy ? 'Sending…' : 'Run'}
          </button>
        </div>
      </form>
    </div>
  );
}
