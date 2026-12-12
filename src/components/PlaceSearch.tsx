'use client';
import { useEffect, useRef, useState } from 'react';
import { api } from './api';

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
    <div className="field">
      <input className="inp" value={q} placeholder={placeholder || 'Search a city, station or place'} onChange={e => setQ(e.target.value)} onFocus={() => res.length && setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 200)} />
      {open && res.length > 0 && <div className="ac">{res.map(r => <button type="button" key={r.kind + r.id} onClick={() => { onPick(r); setQ(r.name); setOpen(false); }}><span className="chip ghost" style={{ fontSize: 11 }}>{r.kind === 'osm' ? 'map' : r.kind}</span>{r.name}</button>)}</div>}
    </div>
  );
}
