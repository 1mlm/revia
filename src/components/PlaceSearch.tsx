'use client';
import { useEffect, useRef, useState } from 'react';
import { api } from './api';
import { CONTROL_CLASS, Pill } from './ui';

export type Place = { kind: string; id: string; name: string; lat: number; lon: number; cityId?: string };
/** Autocomplete over seeded Moroccan places, then OpenStreetMap (server-side proxy). */
export default function PlaceSearch({ placeholder, onPick, kinds }: { placeholder?: string; onPick: (p: Place) => void; kinds?: string[] }) {
  const [q, setQ] = useState(''), [res, setRes] = useState<Place[]>([]), [open, setOpen] = useState(false);
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (t.current) clearTimeout(t.current);
    if (q.trim().length < 2) { setRes([]); return; }
    t.current = setTimeout(async () => { try { const r = await api(`/api/geo/search?q=${encodeURIComponent(q)}`); setRes(r.results.filter((x: Place) => !kinds || kinds.includes(x.kind))); setOpen(true); } catch { setRes([]); } }, 300);
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="relative">
      <input className={CONTROL_CLASS} value={q} placeholder={placeholder || 'Search a city, station or place'} onChange={e => setQ(e.target.value)} onFocus={() => res.length && setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 200)} />
      {open && res.length > 0 && <div className="absolute inset-x-0 top-full z-20 mt-1 overflow-hidden rounded-2xl border bg-popover shadow-lg">{res.map(r => <button type="button" key={r.kind + r.id} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-muted" onClick={() => { onPick(r); setQ(r.name); setOpen(false); }}><Pill tone="gray">{r.kind === 'osm' ? 'map' : r.kind}</Pill>{r.name}</button>)}</div>}
    </div>
  );
}
