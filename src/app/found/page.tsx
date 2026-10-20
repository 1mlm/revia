'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import LazyMap from '@/components/LazyMap';
import { api, ApiError, mad } from '@/components/api';
import { useApp } from '@/components/Shell';
import { useReference } from '@/components/useReference';
import { resizeImage } from '@/components/resizeImage';

type Result = { item: { id: string; code: string; status: string; categoryLabel: string; colour: string | null; brand: string | null; visibleMarks: string[]; description: string; isDocument: boolean; feeMad: number; confidence: number; model: string }; sealedLocked: number; point: { name: string; hours: string } };
const km = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => { const r = (x: number) => x * Math.PI / 180, d = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lon - a.lon) / 2) ** 2; return 2 * 6371 * Math.asin(Math.sqrt(d)); };

/** Workflow 1 · Snap & Seal */
export default function Found() {
  const { me, ai, toast } = useApp(); const ref = useReference();
  const [file, setFile] = useState<File | null>(null), [preview, setPreview] = useState<string | null>(null);
  const [pointId, setPointId] = useState(''), [here, setHere] = useState<{ lat: number; lon: number } | null>(null);
  const [foundAt, setFoundAt] = useState(() => new Date(Date.now() - new Date().getTimezoneOffset() * 60e3).toISOString().slice(0, 16));
  const [busy, setBusy] = useState(false), [res, setRes] = useState<Result | null>(null), [err, setErr] = useState('');
  const [manual, setManual] = useState(false), [m, setM] = useState({ category: 'other', colour: '', brand: '', description: '', sealed1: '', sealed2: '' });
  const cam = useRef<HTMLInputElement>(null), up = useRef<HTMLInputElement>(null);
  const staff = me?.role === 'STAFF';
  useEffect(() => { if (staff && me?.pointId) setPointId(me.pointId); }, [staff, me]);
  useEffect(() => { navigator.geolocation?.getCurrentPosition(p => setHere({ lat: p.coords.latitude, lon: p.coords.longitude }), () => {}, { timeout: 8000 }); }, []);
  const origin = here || (me?.homeCityId ? ref?.cities.find(c => c.id === me.homeCityId) : undefined);
  const pts = useMemo(() => (ref?.points || []).map(p => ({ ...p, d: origin ? km(origin, p) : null })).sort((a, b) => (Number(b.openNow) - Number(a.openNow)) || ((a.d ?? 0) - (b.d ?? 0))), [ref, origin]);
  useEffect(() => { if (!pointId && pts.length && !staff) setPointId(pts[0].id); }, [pts, pointId, staff]);
  useEffect(() => { if (!ai.configured) setManual(true); }, [ai.configured]);

  const pick = (f?: File | null) => { if (!f) return; setFile(f); setRes(null); setErr(''); if (preview) URL.revokeObjectURL(preview); setPreview(URL.createObjectURL(f)); };
  const submit = async () => {
    if (!file) return setErr('Add a photo first.');
    setBusy(true); setErr('');
    const fd = new FormData(); fd.append('photo', await resizeImage(file)); fd.append('pointId', pointId); fd.append('foundAt', String(new Date(foundAt).getTime()));
    if (manual) { fd.append('manual', '1'); Object.entries(m).forEach(([k, v]) => fd.append(k, v)); }
    try { const r = await api<Result>('/api/items', { body: fd }); setRes(r); toast('Item sealed', `${r.item.code} · ${r.sealedLocked} sealed details locked`); }
    catch (e) { const x = e as ApiError; if (['AI_NOT_CONFIGURED', 'AI_BUSY', 'AI_LIMIT'].includes(x.code || '')) setManual(true); setErr(x.message); }
    finally { setBusy(false); }
  };
  if (!me) return null;
  const sel = pts.find(p => p.id === pointId);

  if (res) return (
    <div className="grid g2" style={{ alignItems: 'start' }}>
      <div className="card col" style={{ gap: 14 }}>
        <div className="row"><div className="ct">Public fields</div><span className="chip right">{res.item.code}</span></div>
        {preview && <div className="drop" style={{ minHeight: 0 }}><img src={preview} alt="Found item" /></div>}
        <div className="kv small"><div className="k">Category</div><div className="v">{res.item.categoryLabel}</div><div className="k">Colour</div><div className="v">{res.item.colour || '—'}</div><div className="k">Brand</div><div className="v">{res.item.brand || '—'}</div><div className="k">Visible marks</div><div className="v">{res.item.visibleMarks.join(', ') || '—'}</div><div className="k">Description</div><div className="v">{res.item.description || '—'}</div><div className="k">Owner fee</div><div className="v">{res.item.isDocument ? 'Free (document)' : mad(res.item.feeMad)}</div><div className="k">Analysed by</div><div className="v">{res.item.model}{res.item.model !== 'manual-entry' ? ` · ${Math.round(res.item.confidence * 100)}% sure` : ''}</div></div>
      </div>
      <div className="card col" style={{ gap: 12 }}>
        {res.item.isDocument ? <div className="notice blue"><div><div className="h">Documents lane</div>This is an identity or bank document. It is never shown to anyone, costs nothing and is routed to the authorities. Please hand it to {res.point.name} today.</div></div>
          : <><div className="ct">Sealed for the owner</div>{Array.from({ length: res.sealedLocked }).map((_, i) => <div key={i} className="seal"><span>🔒</span><span className="b">Sealed detail {i + 1}</span><span className="dots">••••••••</span></div>)}<div className="small mut">Only intake staff at the point can read these. The owner must describe both to claim the item.</div></>}
        {res.item.status === 'AWAITING_DROPOFF' && <div className="notice sand"><div><div className="h">Next: drop it at {res.point.name}</div>{res.point.hours}. Show the code <b>{res.item.code}</b> at the desk. Until then, keep it safe: if the owner is found first, you can meet at a Safe Spot instead.</div></div>}
        {res.item.status === 'CUSTODY' && <div className="notice teal"><div><div className="h">In custody at {res.point.name}</div>The matching agent is already checking open reports.</div></div>}
        <div className="row"><button className="btn ghost" onClick={() => { setRes(null); setFile(null); setPreview(null); }}>Log another item</button><Link className="btn" href="/items">My found items</Link></div>
      </div>
    </div>
  );

  return (
    <div className="grid g12" style={{ alignItems: 'start' }}>
      <div className="card col" style={{ gap: 14 }}>
        <div className="steps"><span className={file ? 'done' : 'on'}>1 · Photo</span><span className={pointId ? 'done' : ''}>2 · REVIA Point</span><span>3 · Seal</span></div>
        <div className="drop" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); pick(e.dataTransfer.files?.[0]); }}>
          {preview ? <img src={preview} alt="Selected item" /> : <><div style={{ fontSize: 34 }}>📷</div><div>Take a clear photo of the item, showing any marks, stickers or engravings.</div></>}
          {busy && <div className="scanline" />}
        </div>
        <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={e => pick(e.target.files?.[0])} />
        <input ref={up} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => pick(e.target.files?.[0])} />
        <div className="row"><button className="btn" type="button" onClick={() => cam.current?.click()}>Use camera</button><button className="btn ghost" type="button" onClick={() => up.current?.click()}>Upload a photo</button></div>
        <div className="field"><label>When did you find it?</label><input className="inp" type="datetime-local" value={foundAt} onChange={e => setFoundAt(e.target.value)} /></div>
        {manual && <div className="col" style={{ gap: 10, borderTop: '1px solid var(--line)', paddingTop: 12 }}>
          <div className="notice sand small">{ai.configured ? 'Fill these fields yourself.' : 'AI vision is not configured on this server, so describe the item yourself.'} Sealed details must be specific things only the owner would know (an engraving, a sticker and where it is, contents).</div>
          <div className="grid g2"><div className="field"><label>Category</label><select className="inp" value={m.category} onChange={e => setM({ ...m, category: e.target.value })}>{ref?.categories.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}</select></div><div className="field"><label>Colour</label><input className="inp" value={m.colour} onChange={e => setM({ ...m, colour: e.target.value })} /></div></div>
          <div className="grid g2"><div className="field"><label>Brand</label><input className="inp" value={m.brand} onChange={e => setM({ ...m, brand: e.target.value })} /></div><div className="field"><label>Short description</label><input className="inp" value={m.description} onChange={e => setM({ ...m, description: e.target.value })} /></div></div>
          <div className="field"><label>Sealed detail 1</label><input className="inp" value={m.sealed1} onChange={e => setM({ ...m, sealed1: e.target.value })} /></div>
          <div className="field"><label>Sealed detail 2</label><input className="inp" value={m.sealed2} onChange={e => setM({ ...m, sealed2: e.target.value })} /></div>
        </div>}
        {ai.configured && <label className="switch small"><input type="checkbox" checked={manual} onChange={e => setManual(e.target.checked)} />Enter the details manually instead of AI vision</label>}
        {err && <div className="notice red small">{err}</div>}
        <button className="btn block" onClick={submit} disabled={busy || !file || !pointId}>{busy ? <><span className="spin" /> {manual ? 'Saving…' : 'Analysing the photo…'}</> : 'Seal and log this item'}</button>
      </div>
      <div className="card col" style={{ gap: 12 }}>
        <div className="ct">{staff ? 'Your point' : 'Where will you drop it?'}</div>
        {ref && <LazyMap tileUrl={ref.tileUrl} height={300} points={[...pts.map(p => ({ id: p.id, lat: p.lat, lon: p.lon, color: p.id === pointId ? '#0A4F4A' : p.openNow ? '#14B8A6' : '#9AA6A4', radius: p.id === pointId ? 12 : 8, label: p.name, onClick: staff ? undefined : () => setPointId(p.id) })), ...(here ? [{ id: 'me', lat: here.lat, lon: here.lon, color: '#2F6FEB', radius: 7, label: 'You' }] : [])]} fit={sel && origin ? [[origin.lat, origin.lon], [sel.lat, sel.lon]] : sel ? [[sel.lat, sel.lon]] : undefined} />}
        <div className="col" style={{ gap: 0 }}>{(staff ? pts.filter(p => p.id === pointId) : pts.slice(0, 6)).map(p => <button key={p.id} disabled={staff} className="ln" style={{ textAlign: 'left' }} onClick={() => setPointId(p.id)}><input type="radio" readOnly checked={p.id === pointId} style={{ accentColor: 'var(--teal)' }} /><div className="grow"><div className="b small">{p.name}</div><div className="tiny mut">{p.hours} · {p.openNow ? 'open now' : 'closed now'}</div></div><div className="tiny b">{p.d != null ? `${p.d < 10 ? p.d.toFixed(1) : Math.round(p.d)} km` : ''}</div></button>)}</div>
        {!origin && <div className="tiny mut">Allow location or set your home city to see the nearest open points first.</div>}
      </div>
    </div>
  );
}
