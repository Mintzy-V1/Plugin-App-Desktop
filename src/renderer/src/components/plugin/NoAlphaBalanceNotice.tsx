import { Wallet } from 'lucide-react';

/** Shown where saved strategies are picked. Unknown cash (null) is not treated as empty. */
export default function NoAlphaBalanceNotice({ cash, className = '' }: { cash: number | null; className?: string }) {
  if (cash == null || cash > 0) return null;
  return (
    <div role="status" className={`flex items-start gap-3 rounded-xl border border-attention/25 bg-attention-soft px-4 py-3 text-sm text-attention ${className}`}>
      <Wallet className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div>
        <p className="font-semibold">Insufficient balance for alphas</p>
        <p className="mt-0.5">Your broker account has no available cash. Add funds with your broker to receive alphas for your saved strategies.</p>
      </div>
    </div>
  );
}
