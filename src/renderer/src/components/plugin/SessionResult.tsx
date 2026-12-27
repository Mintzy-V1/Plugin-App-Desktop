import type { ReactNode } from 'react';

const tone = (n: number, unavailable?: boolean) => (unavailable ? 'text-muted' : n > 0 ? 'text-gain' : n < 0 ? 'text-loss' : 'text-ink');

/** Receives finished figures; owns no trading calculations. */
export function SessionResult({ total, booked, open, freeCash, format, unavailable, children }: {
  total: number; booked: number; open: number; freeCash: string;
  format: (n: number) => string; unavailable?: boolean; children?: ReactNode;
}) {
  const show = (n: number) => (unavailable ? '—' : format(n));
  return (
    <section aria-label="Session result" className="grid gap-x-12 gap-y-6 @min-[900px]:grid-cols-[auto_minmax(0,1fr)] @min-[900px]:items-end">
      <div>
        <p className="text-[13px] text-secondary">Session P&amp;L</p>
        <p className={`mt-1 whitespace-nowrap font-serif text-5xl leading-none tracking-tight tabular-nums ${tone(total, unavailable)}`}>{show(total)}</p>
        <dl className="mt-5 flex flex-wrap gap-x-8 gap-y-3 text-[13px]">
          <div><dt className="text-secondary">Booked</dt><dd className={`mt-0.5 font-semibold tabular-nums ${tone(booked, unavailable)}`}>{show(booked)}</dd></div>
          <div><dt className="text-secondary">Open</dt><dd className={`mt-0.5 font-semibold tabular-nums ${tone(open, unavailable)}`}>{show(open)}</dd></div>
          <div><dt className="text-secondary">Free cash</dt><dd className="mt-0.5 font-semibold tabular-nums text-ink">{freeCash}</dd></div>
        </dl>
      </div>
      {children}
    </section>
  );
}
