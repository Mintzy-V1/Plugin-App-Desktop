import { useState } from 'react';
import { Loader2, Wallet, XCircle } from 'lucide-react';
import { pluginApi } from '../../lib/pluginApi';
import { pluginErrorMessage } from '../../lib/pluginErrors';
import { Button } from '../ui/Button';

interface Props {
  sessionId: string;
  onAbandon: () => void;
}

/** Shown instead of Configure Session when the broker account has no cash. */
export default function NoBalanceScreen({ sessionId, onAbandon }: Props) {
  const [abandoning, setAbandoning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAbandon = async () => {
    setAbandoning(true);
    setError(null);
    try {
      await pluginApi.abandonSession(sessionId);
      onAbandon();
    } catch (err: any) {
      setError(pluginErrorMessage(err, 'Could not close this session. Please try again.'));
      setAbandoning(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-md">
      <div className="form-card text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-attention-soft text-attention">
          <Wallet className="h-6 w-6" aria-hidden="true" />
        </div>
        <h2 className="text-balance font-serif text-3xl text-ink">Insufficient balance to start the session</h2>
        <p className="mt-3 text-sm text-secondary">Please add funds.</p>
        <p className="mt-1 text-sm text-secondary">Then abandon this session and start a new one.</p>
        {error && (
          <div role="alert" className="mt-4 rounded-xl border border-loss/25 bg-loss-soft px-4 py-3 text-sm font-medium text-loss">{error}</div>
        )}
        <Button variant="danger" className="mt-6 w-full" onClick={handleAbandon} disabled={abandoning}>
          {abandoning
            ? <><Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Abandoning…</>
            : <><XCircle className="h-4 w-4" aria-hidden="true" /> Abandon session</>}
        </Button>
      </div>
    </div>
  );
}
