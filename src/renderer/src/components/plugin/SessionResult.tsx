const tone = (n: number, unavailable?: boolean) => (unavailable ? 'text-muted' : n > 0 ? 'text-gain' : n < 0 ? 'text-loss' : 'text-ink');

/** The session's figures on one line. Receives finished figures; owns no trading calculations. */
export function SessionResult({ label, total, booked, open, freeCash, format, unavailable }: {
  label: string; total: number; booked: number; open: number; freeCash: string;
  format: (n: number) => string; unavailable?: boolean;
}) {
  const show = (n: number) => (unavailable ? '—' : format(n));
  return (
    <section aria-label="Session result" className="flex flex-wrap items-end gap-x-8 gap-y-2">
      <div>
        <p className="text-xs text-secondary">{label}</p>
        <p className={`whitespace-nowrap font-serif text-4xl leading-10 tracking-tight tabular-nums ${tone(total, unavailable)}`}>{show(total)}</p>
      </div>
      <dl className="flex flex-wrap gap-x-7 pb-1 text-sm">
        <div><dt className="text-xs text-secondary">Booked</dt><dd className={`font-semibold tabular-nums ${tone(booked, unavailable)}`}>{show(booked)}</dd></div>
        <div><dt className="text-xs text-secondary">Open</dt><dd className={`font-semibold tabular-nums ${tone(open, unavailable)}`}>{show(open)}</dd></div>
        <div><dt className="text-xs text-secondary">Free cash</dt><dd className="font-semibold tabular-nums text-ink">{freeCash}</dd></div>
      </dl>
    </section>
  );
}
