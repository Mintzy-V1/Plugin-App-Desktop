import type { ReactNode } from 'react';
import { Card } from './Card';
export function StatTile({ label, value, delta }: { label: string; value: ReactNode; delta?: ReactNode }) {
  return <Card className="px-6 py-5"><p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">{label}</p>
    <div className={`mt-3 min-w-0 break-words font-serif tabular-nums text-ink ${typeof value === 'string' && value.length > 12 ? 'text-2xl' : 'text-3xl'}`}>{value}</div>
    {delta && <div className="mt-2 text-xs text-secondary">{delta}</div>}
  </Card>;
}
