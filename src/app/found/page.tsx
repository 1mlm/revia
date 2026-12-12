'use client';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import LazyMap from '@/components/LazyMap';
import { api, ApiError, mad } from '@/components/api';
import { useApp } from '@/components/Shell';
import { useReference } from '@/components/useReference';
import { resizeImage } from '@/components/resizeImage';
import { getDistanceKm } from '@/components/distance';
import { Check, Choice, CONTROL_CLASS, Emoji, Facts, Field, Notice, Panel, Pill, Select, Spinner } from '@/components/ui';
import { Button } from '@/shadcn/ui/button';

type Result = { item: { id: string; code: string; status: string; categoryLabel: string; colour: string | null; brand: string | null; visibleMarks: string[]; description: string; isDocument: boolean; feeMad: number; confidence: number; model: string }; sealedLocked: number; point: { name: string; hours: string } };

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
  const pts = useMemo(() => (ref?.points || []).map(p => ({ ...p, d: origin ? getDistanceKm(origin, p) : null })).sort((a, b) => (Number(b.openNow) - Number(a.openNow)) || ((a.d ?? 0) - (b.d ?? 0))), [ref, origin]);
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
  const logAnother = () => { setRes(null); setFile(null); setPreview(null); };

  if (res) return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title="Public fields" emoji="box" action={<Pill>{res.item.code}</Pill>}>
        {preview && <img src={preview} alt="Found item" className="max-h-64 rounded-2xl bg-muted object-contain" />}
        <Facts rows={[['Category', res.item.categoryLabel], ['Colour', res.item.colour || '—'], ['Brand', res.item.brand || '—'], ['Visible marks', res.item.visibleMarks.join(', ') || '—'], ['Description', res.item.description || '—'], ['Owner fee', res.item.isDocument ? 'Free (document)' : mad(res.item.feeMad)], ['Analysed by', `${res.item.model}${res.item.model !== 'manual-entry' ? ` · ${Math.round(res.item.confidence * 100)}% sure` : ''}`]]} />
      </Panel>
      <Panel title={res.item.isDocument ? 'Documents lane' : 'Sealed for the owner'} emoji={res.item.isDocument ? 'card' : 'lock'}>
        {res.item.isDocument ? <Notice tone="sky">This is an identity or bank document. It is never shown to anyone, costs nothing and is routed to the authorities. Please hand it to {res.point.name} today.</Notice>
          : <>{Array.from({ length: res.sealedLocked }).map((_, i) => <div key={i} className="flex items-center gap-3 rounded-2xl bg-secondary p-3"><Emoji name="lock" /><span className="font-semibold">Sealed detail {i + 1}</span><span className="ml-auto tracking-widest text-muted-foreground">••••••••</span></div>)}<p className="text-sm text-muted-foreground">Only intake staff at the point can read these. The owner must describe both to claim the item.</p></>}
        {res.item.status === 'AWAITING_DROPOFF' && <Notice tone="sun" title={`Next: drop it at ${res.point.name}`}>{res.point.hours}. Show the code <b>{res.item.code}</b> at the desk. Until then, keep it safe: if the owner is found first, you can meet at a Safe Spot instead.</Notice>}
        {res.item.status === 'CUSTODY' && <Notice title={`In custody at ${res.point.name}`}>The matching agent is already checking open reports.</Notice>}
        <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={logAnother}>Log another item</Button><Button asChild><Link href="/items">My found items</Link></Button></div>
      </Panel>
    </div>
  );

  const listedPoints = staff ? pts.filter(p => p.id === pointId) : pts.slice(0, 6);
  const mapPoints = pts.map(p => ({ id: p.id, lat: p.lat, lon: p.lon, color: p.id === pointId ? '#0A4F4A' : p.openNow ? '#14B8A6' : '#9AA6A4', radius: p.id === pointId ? 12 : 8, label: p.name, onClick: staff ? undefined : () => setPointId(p.id) }));
  const myPoint = here ? [{ id: 'me', lat: here.lat, lon: here.lon, color: '#2F6FEB', radius: 7, label: 'You' }] : [];

  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Panel title="Snap it" emoji="camera" action={<><Pill tone={file ? 'teal' : 'sun'}>1 · Photo</Pill><Pill tone={pointId ? 'teal' : 'gray'}>2 · Point</Pill><Pill tone="gray">3 · Seal</Pill></>}>
        <div className="relative flex min-h-56 flex-col items-center justify-center gap-2 overflow-hidden rounded-3xl border-2 border-dashed border-primary/40 bg-primary/5 p-4 text-center text-muted-foreground" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); pick(e.dataTransfer.files?.[0]); }}>
          {preview ? <img src={preview} alt="Selected item" className="max-h-64 rounded-2xl" /> : <><Emoji name="camera" size={72} /><span>Take a clear photo of the item, showing any marks, stickers or engravings.</span></>}
          {busy && <div className="absolute inset-0 animate-pulse bg-primary/20" />}
        </div>
        <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={e => pick(e.target.files?.[0])} />
        <input ref={up} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={e => pick(e.target.files?.[0])} />
        <div className="grid grid-cols-2 gap-2"><Button className="h-10" onClick={() => cam.current?.click()}>Use camera</Button><Button variant="outline" className="h-10" onClick={() => up.current?.click()}>Upload a photo</Button></div>
        <Field label="When did you find it?"><input className={CONTROL_CLASS} type="datetime-local" value={foundAt} onChange={e => setFoundAt(e.target.value)} /></Field>
        {manual && <div className="flex flex-col gap-3 border-t pt-3">
          <Notice tone="sun">{ai.configured ? 'Fill these fields yourself.' : 'AI vision is not configured on this server, so describe the item yourself.'} Sealed details must be specific things only the owner would know (an engraving, a sticker and where it is, contents).</Notice>
          <div className="grid gap-3 sm:grid-cols-2"><Field label="Category"><Select value={m.category} onChange={e => setM({ ...m, category: e.target.value })}>{ref?.categories.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}</Select></Field><Field label="Colour"><input className={CONTROL_CLASS} value={m.colour} onChange={e => setM({ ...m, colour: e.target.value })} /></Field></div>
          <div className="grid gap-3 sm:grid-cols-2"><Field label="Brand"><input className={CONTROL_CLASS} value={m.brand} onChange={e => setM({ ...m, brand: e.target.value })} /></Field><Field label="Short description"><input className={CONTROL_CLASS} value={m.description} onChange={e => setM({ ...m, description: e.target.value })} /></Field></div>
          <Field label="Sealed detail 1"><input className={CONTROL_CLASS} value={m.sealed1} onChange={e => setM({ ...m, sealed1: e.target.value })} /></Field>
          <Field label="Sealed detail 2"><input className={CONTROL_CLASS} value={m.sealed2} onChange={e => setM({ ...m, sealed2: e.target.value })} /></Field>
        </div>}
        {ai.configured && <Check checked={manual} onChange={e => setManual(e.target.checked)}>Enter the details manually instead of AI vision</Check>}
        {err && <Notice tone="red">{err}</Notice>}
        <Button className="h-12 rounded-full text-base" onClick={submit} disabled={busy || !file || !pointId}>{busy ? <><Spinner /> {manual ? 'Saving…' : 'Analysing the photo…'}</> : 'Seal and log this item'}</Button>
      </Panel>
      <Panel title={staff ? 'Your point' : 'Where will you drop it?'} emoji="pin">
        {ref && <LazyMap tileUrl={ref.tileUrl} height={300} points={[...mapPoints, ...myPoint]} fit={sel && origin ? [[origin.lat, origin.lon], [sel.lat, sel.lon]] : sel ? [[sel.lat, sel.lon]] : undefined} />}
        {listedPoints.map(p => <Choice key={p.id} selected={p.id === pointId} disabled={staff} title={p.name} detail={`${p.hours} · ${p.openNow ? 'open now' : 'closed now'}`} right={<span className="text-xs font-semibold">{p.d != null ? `${p.d < 10 ? p.d.toFixed(1) : Math.round(p.d)} km` : ''}</span>} onClick={() => setPointId(p.id)} />)}
        {!origin && <p className="text-xs text-muted-foreground">Allow location or set your home city to see the nearest open points first.</p>}
      </Panel>
    </div>
  );
}
