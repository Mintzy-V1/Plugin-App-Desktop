import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

export interface NamedItem { name: string; detail?: string; title?: string }

/** A count that opens to its list of stocks, so a long list never pushes the page around. */
export default function NamesPopover({ label, items, note, className = '' }: {
  label: ReactNode; items: NamedItem[]; note?: string; className?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', key); };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)}
        className={`flex items-center gap-1.5 rounded-md py-1 text-[13px] font-medium hover:underline ${className}`}>
        {label}<ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      {open && (
        <div className="animate-scale-in absolute left-0 top-full z-30 mt-1 w-72 origin-top-left rounded-lg border border-line bg-surface p-3 shadow-xl">
          {note && <p className="mb-2 text-xs leading-relaxed text-secondary">{note}</p>}
          <ul className="max-h-64 overflow-y-auto text-[13px]">
            {items.map((x) => (
              <li key={x.name} title={x.title} className="flex justify-between gap-3 py-1">
                <span className="font-semibold text-ink">{x.name}</span>
                {x.detail && <span className="text-right text-secondary">{x.detail}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
